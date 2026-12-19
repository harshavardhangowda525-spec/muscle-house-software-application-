import Link from 'next/link';
import { orNotFound, pageAdmin } from '@/server/page-auth';
import { getEnquiry } from '@/server/services/enquiries';
import { needsTermsAcceptance } from '@/server/services/terms';
import { listActivePlans } from '@/server/services/plans';
import { getSettings } from '@/server/settings';
import { ENQUIRY_STATUS_LABEL, MEMBERSHIP_STATUS_LABEL } from '@/lib/labels';
import { formatDate, formatDateTime } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import { parseSnapshot } from '@/lib/plan';
import { Card, KV, PageHeader, Pill } from '@/components/admin/ui';
import { ActionButton, NoteForm, PdfButtons } from '@/components/admin/client';
import { EnquiryControls, CustomerEditForm } from './forms';

export default async function EnquiryDetail(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await pageAdmin();
  const [e, plans, settings] = await Promise.all([orNotFound(getEnquiry(params.id)), listActivePlans(), getSettings()]);
  const terms = await needsTermsAcceptance(e.customerId);
  const snap = parseSnapshot(e.interestedPlanSnapshot);
  const doc = e.documents.find((d) => d.documentType === 'ENQUIRY_FORM');
  const c = e.customer;
  return (
    <>
      <div><Link href="/admin/enquiries" className="text-sm text-fog-500 hover:text-fog-100">← Enquiries</Link></div>
      <PageHeader title={c.fullName} sub={<span className="flex flex-wrap items-center gap-2">{e.enquiryReference} · enquired {formatDateTime(e.createdAt)} <Pill status={e.status} label={ENQUIRY_STATUS_LABEL[e.status]} />{e.archivedAt && <Pill status="CLOSED" label="Archived" />}</span>}
        actions={e.archivedAt
          ? <ActionButton url={`/api/admin/enquiries/${e.id}`} method="PATCH" body={{ action: 'unarchive' }}>Restore from archive</ActionButton>
          : <ActionButton url={`/api/admin/enquiries/${e.id}`} method="PATCH" body={{ action: 'archive' }} confirm="Archive this enquiry? It will be hidden from the main list but kept on record.">Archive</ActionButton>} />
      {c.possibleDuplicate && <Link href={`/admin/customers/${c.id}`} className="rounded-xl bg-[#2A2410] px-4 py-3 text-sm text-[#F2D36B]">Another customer uses the same mobile number. Review possible duplicate →</Link>}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card title="Customer">
            <KV rows={[
              ['Full name', c.fullName], ['Mobile', '+91 ' + c.phone], ['Email', c.email], ['Date of birth', c.dateOfBirth ? formatDate(c.dateOfBirth) : null],
              ['Gender', c.gender === 'MALE' ? 'Male' : c.gender === 'FEMALE' ? 'Female' : null],
              ['Emergency contact', [c.emergencyContactName, c.emergencyContactRelation, c.emergencyContactPhone].filter(Boolean).join(' · ') || null], ['Address', c.address],
            ]} />
            <CustomerEditForm enquiryId={e.id} fields={settings.formFields} initial={{
              fullName: c.fullName, phone: c.normalizedPhone, email: c.email ?? '', dateOfBirth: c.dateOfBirth ?? '', address: c.address ?? '',
              emergencyContactName: c.emergencyContactName ?? '', emergencyContactPhone: (c.emergencyContactPhone ?? '').replace(/\D/g, ''), emergencyContactRelation: c.emergencyContactRelation ?? '', gender: c.gender ?? '',
            }} />
            <Link href={`/admin/customers/${c.id}`} className="text-sm text-fog-500 hover:text-fog-100">Full customer history →</Link>
          </Card>
          <Card title="Interested membership">
            <KV rows={[
              ['Plan at enquiry', snap ? `${snap.name} · ${formatINR(snap.breakdown.payableAmountPaise)}` : 'None selected'],
              ['Personal training', e.wantsPersonalTraining === null ? '—' : e.wantsPersonalTraining ? 'Interested' : 'Not interested'],
              ['Heard about us via', e.leadSource ?? '—'],
              ['Comments', e.comments ?? '—'],
              ['Current price', e.interestedPlan ? (e.interestedPlan.isActive ? formatINR(plans.find((p) => p.id === e.interestedPlanId)?.breakdown.payableAmountPaise ?? 0) : 'Plan no longer offered') : '—'],
            ]} />
          </Card>
          <Card title="Registrations from this enquiry">
            {e.memberships.length === 0 ? <p className="text-sm text-fog-500">None yet.</p> : e.memberships.map((m) => (
              <Link key={m.id} href={`/admin/members/${m.id}`} className="flex items-center justify-between rounded-xl border border-ink-750 px-4 py-3 hover:border-ink-600">
                <span className="font-semibold">{m.membershipReference}</span><Pill status={m.membershipStatus} label={MEMBERSHIP_STATUS_LABEL[m.membershipStatus]} />
              </Link>
            ))}
          </Card>
          <Card title="Internal notes">
            <NoteForm url={`/api/admin/enquiries/${e.id}`} />
            <ul className="flex flex-col gap-3">
              {e.notes.map((n) => (
                <li key={n.id} className="rounded-xl bg-ink-950 px-4 py-3 text-sm"><p className="whitespace-pre-wrap">{n.note}</p><p className="mt-1.5 text-xs text-fog-600">{n.createdBy.displayName} · {formatDateTime(n.createdAt)}</p></li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <EnquiryControls enquiryId={e.id} status={e.status} archived={!!e.archivedAt} interestedPlanId={e.interestedPlanId}
            plans={plans.map((p) => ({ id: p.id, name: p.name, price: formatINR(p.breakdown.payableAmountPaise) }))}
            termsOk={!terms.required} termsReason={terms.reason} />
          <Card title="Terms acceptance">
            {e.termsAcceptances.length === 0 ? <p className="text-sm text-fog-500">No terms accepted with this enquiry.</p> : (
              <KV rows={e.termsAcceptances.map((a) => [`Version ${a.termsVersion.version}`, `${formatDateTime(a.acceptedAt)} · ${a.acceptanceStatus === 'ACCEPTED' ? 'Accepted' : 'Superseded'}`] as [string, string])} />
            )}
            <p className="text-xs text-fog-500">{terms.required ? (terms.reason === 'UPDATED' ? 'The current terms changed since this customer accepted — re-acceptance needed at the kiosk.' : 'This customer has not accepted the current terms yet.') : 'Customer’s acceptance of the current terms is valid.'}</p>
          </Card>
          <Card title="Enquiry PDF"><PdfButtons documentId={doc?.id} regenerateUrl={`/api/admin/enquiries/${e.id}`} label="enquiry PDF" />{doc && <p className="text-xs text-fog-600">{doc.fileName} · generated {formatDateTime(doc.generatedAt)}</p>}</Card>
        </div>
      </div>
    </>
  );
}
