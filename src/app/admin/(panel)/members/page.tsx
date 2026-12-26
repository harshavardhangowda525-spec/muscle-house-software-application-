import Link from 'next/link';
import { pageAdmin } from '@/server/page-auth';
import { listMemberships, MEMBERSHIP_STATUSES } from '@/server/services/memberships';
import { prisma } from '@/server/db';
import { MEMBERSHIP_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/labels';
import { formatDate } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import { parseSnapshot, planTitle } from '@/lib/plan';
import { Empty, PageHeader, Pagination, Pill, TableBox, Td, Th } from '@/components/admin/ui';

export default async function MembersPage(props: { searchParams: Promise<Record<string, string | undefined>> }) {
  const searchParams = await props.searchParams;
  await pageAdmin();
  if (searchParams.duplicates === '1') return <Duplicates />;
  const [res, plans] = await Promise.all([listMemberships(searchParams), prisma.membershipPlan.findMany({ orderBy: { displayOrder: 'asc' }, select: { id: true, name: true } })]);
  const q = res.query;
  const qs = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...searchParams, ...patch })) if (v !== undefined && v !== '') p.set(k, String(v));
    return `/admin/members?${p}`;
  };
  const sortLink = (key: string, label: string) => {
    const active = q.sort === key;
    return <Link href={qs({ sort: key, dir: active && q.dir === 'desc' ? 'asc' : 'desc', page: 1 })} className={active ? 'text-fog-100' : ''}>{label}{active ? (q.dir === 'desc' ? ' ↓' : ' ↑') : ''}</Link>;
  };
  return (
    <>
      <PageHeader title="Members" sub={`${res.total} registrations`} actions={<Link href="/admin/members?duplicates=1" className="btn-secondary h-10 px-4 text-sm">Possible duplicates</Link>} />
      <form className="flex flex-wrap gap-2.5" method="get">
        <input name="q" defaultValue={q.q ?? ''} placeholder="Search name, mobile or reference" aria-label="Search members" className="field h-11 min-w-[260px] flex-1" />
        <select name="status" defaultValue={q.status ?? 'ALL'} aria-label="Status" className="field h-11 w-auto">
          <option value="ALL">All statuses</option>
          {MEMBERSHIP_STATUSES.map((s) => <option key={s} value={s}>{MEMBERSHIP_STATUS_LABEL[s]}</option>)}
        </select>
        <select name="planId" defaultValue={q.planId ?? ''} aria-label="Plan" className="field h-11 w-auto">
          <option value="">All plans</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="btn-primary h-11 px-5 text-sm">Apply</button>
        <Link href="/admin/members" className="btn-ghost h-11 px-4 text-sm">Reset</Link>
      </form>
      <TableBox minWidth={1080}>
        <thead><tr>
          <Th>Reference</Th><Th>{sortLink('name', 'Member')}</Th><Th>Contact</Th><Th>Plan</Th><Th>Amount</Th><Th>Payment</Th>
          <Th>{sortLink('startDate', 'Start')}</Th><Th>{sortLink('expiryDate', 'Expiry')}</Th><Th>Status</Th><Th><span className="sr-only">Actions</span></Th>
        </tr></thead>
        <tbody>
          {res.rows.map((m) => (
            <tr key={m.id} className="border-t border-ink-750">
              <Td className="whitespace-nowrap font-semibold">{m.membershipReference}</Td>
              <Td>{m.customer.fullName}</Td>
              <Td className="whitespace-nowrap text-fog-300">+91 {m.customer.phone}</Td>
              <Td>{planTitle(parseSnapshot(m.planSnapshot))}</Td>
              <Td className="whitespace-nowrap">{formatINR(m.payableAmountPaise)}</Td>
              <Td>{m.payments[0] ? <Pill status={m.payments[0].status} label={PAYMENT_STATUS_LABEL[m.payments[0].status]} /> : '—'}</Td>
              <Td className="whitespace-nowrap text-fog-300">{formatDate(m.startDate)}</Td>
              <Td className="whitespace-nowrap text-fog-300">{formatDate(m.expiryDate)}</Td>
              <Td><Pill status={m.membershipStatus} label={MEMBERSHIP_STATUS_LABEL[m.membershipStatus]} /></Td>
              <Td className="text-right"><Link href={`/admin/members/${m.id}`} className="btn-secondary h-[34px] px-3 text-[13px]">Open</Link></Td>
            </tr>
          ))}
        </tbody>
      </TableBox>
      {res.rows.length === 0 && <Empty title="No registrations found" sub="Registrations made at the kiosk or converted from enquiries appear here." />}
      <Pagination page={res.page} pageSize={res.pageSize} total={res.total} hrefFor={(p) => qs({ page: p })} />
    </>
  );
}

async function Duplicates() {
  const rows = await prisma.customer.findMany({ where: { possibleDuplicate: true, archivedAt: null }, orderBy: [{ normalizedPhone: 'asc' }, { createdAt: 'asc' }], include: { _count: { select: { enquiries: true, memberships: true } } } });
  return (
    <>
      <div><Link href="/admin/members" className="text-sm text-fog-500 hover:text-fog-100">← Members</Link></div>
      <PageHeader title="Possible duplicates" sub="Customers sharing a mobile number. Records are never merged automatically — review each one." />
      <TableBox minWidth={720}>
        <thead><tr><Th>Customer</Th><Th>Mobile</Th><Th>Created</Th><Th>Enquiries</Th><Th>Registrations</Th><Th /></tr></thead>
        <tbody>{rows.map((c) => (
          <tr key={c.id} className="border-t border-ink-750">
            <Td className="font-semibold">{c.fullName}</Td><Td>+91 {c.phone}</Td><Td>{formatDate(c.createdAt.toISOString().slice(0, 10))}</Td>
            <Td>{c._count.enquiries}</Td><Td>{c._count.memberships}</Td>
            <Td className="text-right"><Link href={`/admin/customers/${c.id}`} className="btn-secondary h-[34px] px-3 text-[13px]">Review</Link></Td>
          </tr>))}</tbody>
      </TableBox>
      {rows.length === 0 && <Empty title="No possible duplicates" />}
    </>
  );
}
