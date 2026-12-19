import Link from 'next/link';
import { orNotFound, pageAdmin } from '@/server/page-auth';
import { getCustomerWithHistory } from '@/server/services/customers';
import { ENQUIRY_STATUS_LABEL, MEMBERSHIP_STATUS_LABEL } from '@/lib/labels';
import { formatDate, formatDateTime } from '@/lib/dates';
import { Card, KV, PageHeader, Pill } from '@/components/admin/ui';
import { ActionButton, NoteForm } from '@/components/admin/client';
import { MergeForm } from './merge';

export default async function CustomerPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await pageAdmin();
  const c = await orNotFound(getCustomerWithHistory(params.id));
  return (
    <>
      <PageHeader title={c.fullName} sub={`Customer since ${formatDate(c.createdAt.toISOString().slice(0, 10))}${c.archivedAt ? ' · archived' : ''}`} />
      {c.possibleDuplicate && (
        <Card title="Possible duplicate">
          <p className="text-sm text-fog-400">These customers share mobile number +91 {c.phone}. If they are different people (for example family members), mark them as distinct. If they are the same person, merge this record into the other — all enquiries, registrations, documents and notes move across and this record is archived.</p>
          <ul className="flex flex-col gap-2">{c.sameNumber.map((o) => <li key={o.id}><Link className="underline" href={`/admin/customers/${o.id}`}>{o.fullName}</Link> <span className="text-xs text-fog-500">created {formatDateTime(o.createdAt)}{o.archivedAt ? ' · archived' : ''}</span></li>)}</ul>
          <div className="flex flex-wrap gap-3">
            <ActionButton url={`/api/admin/customers/${c.id}`} body={{ action: 'distinct' }}>They are different people</ActionButton>
            <MergeForm id={c.id} others={c.sameNumber.filter((o) => !o.archivedAt).map((o) => ({ id: o.id, name: o.fullName }))} />
          </div>
        </Card>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card title="Details"><KV rows={[['Mobile', '+91 ' + c.phone], ['Email', c.email], ['Date of birth', c.dateOfBirth ? formatDate(c.dateOfBirth) : null], ['Emergency contact', [c.emergencyContactName, c.emergencyContactPhone].filter(Boolean).join(' · ') || null], ['Address', c.address]]} /></Card>
        <Card title="Terms acceptances">{c.termsAcceptances.length ? <KV rows={c.termsAcceptances.map((a) => [`v${a.termsVersion.version} · ${a.context.toLowerCase()}`, `${formatDateTime(a.acceptedAt)} · ${a.acceptanceStatus.toLowerCase()}`] as [string, string])} /> : <p className="text-sm text-fog-500">None</p>}</Card>
        <Card title="Enquiries">{c.enquiries.map((e) => <Link key={e.id} href={`/admin/enquiries/${e.id}`} className="flex justify-between rounded-xl border border-ink-750 px-4 py-3"><span>{e.enquiryReference}</span><Pill status={e.status} label={ENQUIRY_STATUS_LABEL[e.status]} /></Link>)}{!c.enquiries.length && <p className="text-sm text-fog-500">None</p>}</Card>
        <Card title="Registrations">{c.memberships.map((m) => <Link key={m.id} href={`/admin/members/${m.id}`} className="flex justify-between rounded-xl border border-ink-750 px-4 py-3"><span>{m.membershipReference}</span><Pill status={m.membershipStatus} label={MEMBERSHIP_STATUS_LABEL[m.membershipStatus]} /></Link>)}{!c.memberships.length && <p className="text-sm text-fog-500">None</p>}</Card>
        <Card title="Notes"><NoteForm url={`/api/admin/customers/${c.id}`} />{c.notes.map((n) => <div key={n.id} className="rounded-xl bg-ink-950 px-4 py-3 text-sm">{n.note}<div className="mt-1 text-xs text-fog-600">{n.createdBy.displayName} · {formatDateTime(n.createdAt)}</div></div>)}</Card>
      </div>
    </>
  );
}
