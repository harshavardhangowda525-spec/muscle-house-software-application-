import Link from 'next/link';
import { pageAdmin } from '@/server/page-auth';
import { listDocuments } from '@/server/services/documents';
import { PAYMENT_STATUS_LABEL, ENQUIRY_STATUS_LABEL } from '@/lib/labels';
import { formatDateTime } from '@/lib/dates';
import { Empty, PageHeader, Pagination, TableBox, Td, Th } from '@/components/admin/ui';

export default async function DocumentsPage(props: { searchParams: Promise<{ q?: string; type?: string; page?: string }> }) {
  const searchParams = await props.searchParams;
  await pageAdmin();
  const page = Math.max(1, Number(searchParams.page) || 1);
  const res = await listDocuments(searchParams.q?.slice(0, 80), searchParams.type, page);
  const qs = (p: number) => `/admin/documents?${new URLSearchParams({ ...(searchParams.q ? { q: searchParams.q } : {}), ...(searchParams.type ? { type: searchParams.type } : {}), page: String(p) })}`;
  return (
    <>
      <PageHeader title="Documents" sub="Generated PDFs for upload to your CRM. Filenames use record references — never customer phone numbers." />
      <form className="flex flex-wrap gap-2.5" method="get">
        <input name="q" defaultValue={searchParams.q ?? ''} placeholder="Search reference or customer" aria-label="Search documents" className="field h-11 min-w-[260px] flex-1" />
        <select name="type" defaultValue={searchParams.type ?? 'ALL'} aria-label="Type" className="field h-11 w-auto"><option value="ALL">All documents</option><option value="ENQUIRY_FORM">Enquiry forms</option><option value="MEMBERSHIP_REGISTRATION">Membership registrations</option></select>
        <button className="btn-primary h-11 px-5 text-sm">Apply</button>
      </form>
      <TableBox minWidth={860}>
        <thead><tr><Th>File</Th><Th>Type</Th><Th>Customer</Th><Th>Status when generated</Th><Th>Generated</Th><Th /></tr></thead>
        <tbody>{res.rows.map((d) => (
          <tr key={d.id} className="border-t border-ink-750">
            <Td className="font-semibold">{d.fileName}</Td>
            <Td>{d.documentType === 'ENQUIRY_FORM' ? 'Enquiry form' : 'Membership registration'}</Td>
            <Td>{d.customer.fullName}</Td>
            <Td className="text-fog-300">{PAYMENT_STATUS_LABEL[d.statusAtGeneration] ?? ENQUIRY_STATUS_LABEL[d.statusAtGeneration] ?? d.statusAtGeneration}</Td>
            <Td className="text-fog-500">{formatDateTime(d.generatedAt)}</Td>
            <Td className="whitespace-nowrap text-right">
              <a className="btn-secondary h-[34px] px-3 text-[13px]" href={`/api/admin/documents/${d.id}`} target="_blank" rel="noopener noreferrer">Preview</a>{' '}
              <a className="btn-secondary h-[34px] px-3 text-[13px]" href={`/api/admin/documents/${d.id}?download=1`}>Download</a>{' '}
              <Link className="btn-ghost h-[34px] px-3 text-[13px]" href={d.membershipId ? `/admin/members/${d.membershipId}` : `/admin/enquiries/${d.enquiryId}`}>Record</Link>
            </Td>
          </tr>))}</tbody>
      </TableBox>
      {res.rows.length === 0 && <Empty title="No documents yet" sub="PDFs are generated automatically when enquiries and registrations are created, and can be regenerated from each record." />}
      <Pagination page={res.page} pageSize={res.pageSize} total={res.total} hrefFor={qs} />
    </>
  );
}
