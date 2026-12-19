import Link from 'next/link';
import { orNotFound, pageAdmin } from '@/server/page-auth';
import { getMembership } from '@/server/services/memberships';
import { getSettings } from '@/server/settings';
import { MEMBERSHIP_STATUS_LABEL, PAYMENT_STATUS_LABEL } from '@/lib/labels';
import { formatDate, formatDateTime, durationLabel } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import { parseSnapshot } from '@/lib/plan';
import { Card, KV, PageHeader, Pill } from '@/components/admin/ui';
import { NoteForm, PdfButtons } from '@/components/admin/client';
import { CustomerEditForm } from '../../enquiries/[id]/forms';
import { MembershipActions } from './actions';
import { VerifyPanel } from '../../payments/verify';

export default async function MemberDetail(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  await pageAdmin();
  const [m, settings] = await Promise.all([orNotFound(getMembership(params.id)), getSettings()]);
  const snap = parseSnapshot(m.planSnapshot);
  const c = m.customer;
  const doc = m.documents.find((d) => d.documentType === 'MEMBERSHIP_REGISTRATION');
  const open = m.payments.find((p) => p.status === 'PENDING' || p.status === 'AWAITING_VERIFICATION');
  return (
    <>
      <div><Link href="/admin/members" className="text-sm text-fog-500 hover:text-fog-100">← Members</Link></div>
      <PageHeader title={c.fullName} sub={<span className="flex flex-wrap items-center gap-2">{m.membershipReference}{m.enquiry && <> · from <Link className="underline" href={`/admin/enquiries/${m.enquiry.id}`}>{m.enquiry.enquiryReference}</Link></>} <Pill status={m.membershipStatus} label={MEMBERSHIP_STATUS_LABEL[m.membershipStatus]} /></span>} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-4">
          {open && <VerifyPanel payment={{ id: open.id, status: open.status, method: open.paymentMethod, amount: formatINR(open.amountPaise), txn: open.transactionReference, submittedAt: open.submittedAt ? formatDateTime(open.submittedAt) : null }}
            name={c.fullName} reference={m.membershipReference} plan={snap ? `${snap.name} · ${durationLabel(snap.duration, snap.durationUnit)}` : '—'} start={formatDate(m.startDate)} expiry={formatDate(m.expiryDate)} enquiryRef={m.enquiry?.enquiryReference ?? null} membershipId={m.id} />}
          <Card title="Membership">
            <KV rows={[
              ['Plan', snap ? `${snap.name} · ${durationLabel(snap.duration, snap.durationUnit)}` : '—'],
              ['Start date', formatDate(m.startDate)], ['Expiry date', formatDate(m.expiryDate)],
              ['Membership price', formatINR(m.basePricePaise)], ['Discount', m.discountPaise ? '− ' + formatINR(m.discountPaise) : '—'],
              ['Registration fee', formatINR(m.registrationFeePaise)], ['Tax', m.taxPaise ? formatINR(m.taxPaise) : '—'],
              ...(m.addOnSnapshot ? [['Personal training add-on', `${parseSnapshot(m.addOnSnapshot)?.name ?? 'PT'} · ${formatINR(m.addOnPaise)}`] as [string, string]] : []),
              ['Final payable', <strong key="p" className="text-accent">{formatINR(m.payableAmountPaise)}</strong>],
              ['Purchase date', formatDateTime(m.createdAt)], ['Activated', m.activatedAt ? formatDateTime(m.activatedAt) : '—'],
              ...(m.guardianName ? [['Guardian consent', `${m.guardianName} · +91 ${m.guardianPhone} · ${formatDateTime(m.guardianConsentAt)}`] as [string, string]] : []),
              ...(m.cancelReason ? [['Cancelled', `${formatDateTime(m.cancelledAt)} — ${m.cancelReason}`] as [string, string]] : []),
            ]} />
            <p className="text-xs text-fog-600">Prices are a snapshot from registration time; later plan changes do not alter this record.</p>
          </Card>
          <Card title="Member details">
            <KV rows={[['Full name', c.fullName], ['Mobile', '+91 ' + c.phone], ['Email', c.email], ['Date of birth', c.dateOfBirth ? formatDate(c.dateOfBirth) : null], ['Gender', c.gender === 'MALE' ? 'Male' : c.gender === 'FEMALE' ? 'Female' : null], ['Emergency contact', [c.emergencyContactName, c.emergencyContactRelation, c.emergencyContactPhone].filter(Boolean).join(' · ') || null], ['Address', c.address]]} />
            <CustomerEditForm membershipId={m.id} fields={settings.formFields} initial={{ fullName: c.fullName, phone: c.normalizedPhone, email: c.email ?? '', dateOfBirth: c.dateOfBirth ?? '', address: c.address ?? '', emergencyContactName: c.emergencyContactName ?? '', emergencyContactPhone: (c.emergencyContactPhone ?? '').replace(/\D/g, ''), emergencyContactRelation: c.emergencyContactRelation ?? '', gender: c.gender ?? '' }} />
          </Card>
          <Card title="Payment history">
            <ul className="flex flex-col gap-2">
              {m.payments.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-750 px-4 py-3 text-sm">
                  <span className="flex items-center gap-2"><Pill status={p.status} label={PAYMENT_STATUS_LABEL[p.status]} /> {formatINR(p.amountPaise)} · {p.paymentMethod}</span>
                  <span className="text-fog-500">
                    {p.verifiedAt ? `Verified ${formatDateTime(p.verifiedAt)} by ${p.verifiedBy?.displayName ?? '—'}` : p.rejectedAt ? `Rejected ${formatDateTime(p.rejectedAt)}: ${p.rejectedReason}` : p.submittedAt ? `Declared ${formatDateTime(p.submittedAt)}` : `Created ${formatDateTime(p.createdAt)}`}
                    {p.transactionReference ? ` · Ref ${p.transactionReference}` : ''}{p.verificationNote ? ` · ${p.verificationNote}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Internal notes">
            <NoteForm url={`/api/admin/memberships/${m.id}`} />
            <ul className="flex flex-col gap-3">{m.notes.map((n) => <li key={n.id} className="rounded-xl bg-ink-950 px-4 py-3 text-sm"><p className="whitespace-pre-wrap">{n.note}</p><p className="mt-1.5 text-xs text-fog-600">{n.createdBy.displayName} · {formatDateTime(n.createdAt)}</p></li>)}</ul>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card title="Registration PDF">
            <PdfButtons documentId={doc?.id} regenerateUrl={`/api/admin/memberships/${m.id}`} label="registration PDF" />
            {doc && <p className="text-xs text-fog-600">{doc.fileName} · generated {formatDateTime(doc.generatedAt)} · status then: {PAYMENT_STATUS_LABEL[doc.statusAtGeneration] ?? doc.statusAtGeneration}</p>}
          </Card>
          <Card title="Terms acceptance">
            {m.termsAcceptances.length ? <KV rows={m.termsAcceptances.map((a) => [`Version ${a.termsVersion.version}`, formatDateTime(a.acceptedAt)] as [string, string])} /> : <p className="text-sm text-fog-500">Accepted earlier with the enquiry (see customer history).</p>}
          </Card>
          <MembershipActions id={m.id} status={m.membershipStatus} startDate={m.startDate} />
        </div>
      </div>
    </>
  );
}
