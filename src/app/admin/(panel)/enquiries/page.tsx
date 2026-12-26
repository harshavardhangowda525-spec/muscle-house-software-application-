import Link from 'next/link';
import { pageAdmin } from '@/server/page-auth';
import { listEnquiries, ENQUIRY_STATUSES } from '@/server/services/enquiries';
import { prisma } from '@/server/db';
import { ENQUIRY_STATUS_LABEL } from '@/lib/labels';
import { formatDateTime, formatDate } from '@/lib/dates';
import { maskPhone } from '@/lib/phone';
import { Empty, PageHeader, Pagination, Pill, TableBox, Td, Th } from '@/components/admin/ui';

export default async function EnquiriesPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const searchParams = await props.searchParams;
  await pageAdmin();
  const [res, plans, followUps] = await Promise.all([
    listEnquiries(searchParams),
    prisma.membershipPlan.findMany({ orderBy: { displayOrder: 'asc' }, select: { id: true, name: true } }),
    prisma.enquiry.count({ where: { status: 'FOLLOW_UP', archivedAt: null } }),
  ]);
  const q = res.query;
  const qs = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { ...searchParams, ...patch } as Record<string, string | number | undefined>;
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== '' && v !== null) p.set(k, String(v));
    return `/admin/enquiries?${p.toString()}`;
  };
  const sortLink = (key: string, label: string) => {
    const active = q.sort === key;
    const dir = active && q.dir === 'desc' ? 'asc' : 'desc';
    return <Link href={qs({ sort: key, dir, page: 1 })} className={active ? 'text-fog-100' : ''}>{label}{active ? (q.dir === 'desc' ? ' ↓' : ' ↑') : ''}</Link>;
  };
  return (
    <>
      <PageHeader title={q.archived === '1' ? 'Archived enquiries' : 'Enquiries'} sub={`${res.total} matching · ${followUps} need follow-up`}
        actions={<Link href={qs({ archived: q.archived === '1' ? '0' : '1', page: 1 })} className="btn-secondary h-10 px-4 text-sm">{q.archived === '1' ? 'Show active' : 'Show archived'}</Link>} />
      <form className="flex flex-wrap gap-2.5" method="get">
        <input type="hidden" name="archived" value={q.archived} />
        <input name="q" defaultValue={q.q ?? ''} placeholder="Search name, mobile or reference" aria-label="Search enquiries" className="field h-11 min-w-[260px] flex-1" />
        <select name="status" defaultValue={q.status ?? 'ALL'} aria-label="Status" className="field h-11 w-auto">
          <option value="ALL">All statuses</option>
          {ENQUIRY_STATUSES.map((s) => <option key={s} value={s}>{ENQUIRY_STATUS_LABEL[s]}</option>)}
        </select>
        <select name="planId" defaultValue={q.planId ?? ''} aria-label="Plan" className="field h-11 w-auto">
          <option value="">All plans</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm text-fog-500">From <input type="date" name="from" defaultValue={q.from ?? ''} className="field h-11 w-auto" /></label>
        <label className="flex items-center gap-2 text-sm text-fog-500">To <input type="date" name="to" defaultValue={q.to ?? ''} className="field h-11 w-auto" /></label>
        <button className="btn-primary h-11 px-5 text-sm">Apply</button>
        <Link href="/admin/enquiries" className="btn-ghost h-11 px-4 text-sm">Reset</Link>
      </form>
      <TableBox minWidth={1120}>
        <thead><tr>
          <Th>{sortLink('reference', 'Reference')}</Th><Th>{sortLink('name', 'Customer')}</Th><Th>Mobile</Th><Th>Interested plan</Th><Th>PT</Th><Th>Source</Th>
          <Th>{sortLink('createdAt', 'Enquired')}</Th><Th>Status</Th><Th>{sortLink('updatedAt', 'Updated')}</Th><Th><span className="sr-only">Actions</span></Th>
        </tr></thead>
        <tbody>
          {res.rows.map((e) => (
            <tr key={e.id} className="border-t border-ink-750">
              <Td className="whitespace-nowrap font-semibold">{e.enquiryReference}</Td>
              <Td>{e.customer.fullName}{e.customer.possibleDuplicate && <span className="ml-2 rounded bg-[#2A2410] px-1.5 py-0.5 text-[11px] text-[#F2D36B]">Possible duplicate</span>}</Td>
              <Td className="whitespace-nowrap text-fog-300">{maskPhone(e.customer.normalizedPhone)}</Td>
              <Td>{e.interestedPlan?.name ?? '—'}</Td>
              <Td>{e.wantsPersonalTraining ? <span className="rounded bg-[#24300F] px-1.5 py-0.5 text-[11px] font-semibold text-accent">PT</span> : <span className="text-fog-600">—</span>}</Td>
              <Td className="whitespace-nowrap text-fog-300">{e.leadSource ?? '—'}</Td>
              <Td className="whitespace-nowrap text-fog-300">{formatDate(e.createdAt.toISOString().slice(0, 10))}</Td>
              <Td><Pill status={e.status} label={ENQUIRY_STATUS_LABEL[e.status]} /></Td>
              <Td className="whitespace-nowrap text-fog-600">{formatDateTime(e.updatedAt)}</Td>
              <Td className="text-right"><Link href={`/admin/enquiries/${e.id}`} className="btn-secondary h-[34px] px-3 text-[13px]">Open</Link></Td>
            </tr>
          ))}
        </tbody>
      </TableBox>
      {res.rows.length === 0 && <Empty title="No enquiries found" sub={q.q || q.status ? 'Try clearing the filters.' : 'Enquiries submitted at the kiosk will appear here.'} />}
      <Pagination page={res.page} pageSize={res.pageSize} total={res.total} hrefFor={(p) => qs({ page: p })} />
    </>
  );
}
