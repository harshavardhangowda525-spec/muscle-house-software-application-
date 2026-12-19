import { pageAdmin } from '@/server/page-auth';
import { prisma } from '@/server/db';
import { formatDateTime } from '@/lib/dates';
import { PageHeader, Pagination, TableBox, Td, Th } from '@/components/admin/ui';

export default async function AuditPage(props: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const searchParams = await props.searchParams;
  await pageAdmin('OWNER');
  const page = Math.max(1, Number(searchParams.page) || 1);
  const q = (searchParams.q ?? '').slice(0, 60).toUpperCase().replace(/\s+/g, '_');
  const where = q ? { action: { contains: q } } : {};
  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { timestamp: 'desc' }, skip: (page - 1) * 50, take: 50, include: { administrator: { select: { displayName: true } } } }),
  ]);
  return (
    <>
      <PageHeader title="Audit log" sub="Important actions by staff and the kiosk. Entries cannot be edited." />
      <form method="get" className="flex gap-2.5"><input name="q" defaultValue={searchParams.q ?? ''} placeholder="Filter by action, e.g. payment verified" className="field h-11 max-w-md" aria-label="Filter" /><button className="btn-primary h-11 px-5 text-sm">Filter</button></form>
      <TableBox minWidth={860}>
        <thead><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Record</Th><Th>Summary</Th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id} className="border-t border-ink-750">
            <Td className="whitespace-nowrap text-fog-400">{formatDateTime(r.timestamp)}</Td>
            <Td>{r.administrator?.displayName ?? 'Kiosk / system'}</Td>
            <Td className="whitespace-nowrap font-medium">{r.action.replace(/_/g, ' ').toLowerCase()}</Td>
            <Td className="text-fog-500">{r.entityType}</Td>
            <Td className="text-fog-300">{r.changeSummary}</Td>
          </tr>))}</tbody>
      </TableBox>
      <Pagination page={page} pageSize={50} total={total} hrefFor={(p) => `/admin/audit?page=${p}${searchParams.q ? `&q=${encodeURIComponent(searchParams.q)}` : ''}`} />
    </>
  );
}
