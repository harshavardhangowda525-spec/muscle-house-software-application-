'use client';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { FormError, useApiForm } from '@/components/admin/client';

export function VerifyPanel({ payment, name, reference, plan, start, expiry, enquiryRef, membershipId }: {
  payment: { id: string; status: string; amount: string; txn: string | null; submittedAt: string | null; method: string };
  name: string; reference: string; plan: string; start: string; expiry: string; enquiryRef: string | null; membershipId: string;
}) {
  const [method, setMethod] = useState(payment.method || 'UPI');
  const atDesk = payment.status === 'AWAITING_VERIFICATION' && (payment.method === 'CASH' || payment.method === 'CARD');
  const [txn, setTxn] = useState(payment.txn ?? '');
  const [note, setNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const f = useApiForm();
  const url = `/api/admin/payments/${payment.id}`;
  return (
    <section className="card flex flex-col gap-5 border-[#5A4A1A] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] text-fog-500">{reference}{enquiryRef ? ` · from enquiry ${enquiryRef}` : ''}</span>
          <h2 className="text-[22px] font-bold">{name}</h2>
        </div>
        <span className="inline-flex h-7 items-center rounded-full bg-[#2A2410] px-3 text-[13px] font-semibold text-[#F2D36B]">{atDesk ? `Paying by ${payment.method === 'CASH' ? 'cash' : 'card'} at desk` : payment.status === 'AWAITING_VERIFICATION' ? 'Awaiting verification' : 'Pending payment'}</span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-4">
        <div className="flex flex-col gap-1"><span className="text-xs text-fog-500">Amount due</span><span className="text-2xl font-bold text-accent">{payment.amount}</span></div>
        <div className="flex flex-col gap-1"><span className="text-xs text-fog-500">Plan</span><span className="font-semibold">{plan}</span></div>
        <div className="flex flex-col gap-1"><span className="text-xs text-fog-500">{atDesk ? 'Chose to pay at desk' : 'Declared paid'}</span><span className="font-semibold">{payment.submittedAt ?? 'Not declared'}</span></div>
        <div className="flex flex-col gap-1"><span className="text-xs text-fog-500">Customer’s transaction ID</span><span className="font-semibold">{payment.txn ?? '—'}</span></div>
      </div>
      <div className="flex flex-col gap-2.5 rounded-xl border border-ink-750 bg-ink-950 p-4 text-sm">
        <span className="font-semibold text-fog-300">On verification</span>
        <div className="flex flex-wrap gap-6"><span><span className="text-fog-500">Starts</span> {start}*</span><span><span className="text-fog-500">Expires</span> {expiry}*</span>{enquiryRef && <span><span className="text-fog-500">Enquiry</span> → Converted</span>}<span><span className="text-fog-500">PDF</span> reissued as paid</span></div>
        <span className="text-xs text-fog-600">*If the start date has already passed, the membership starts today and the expiry is recalculated.</span>
      </div>
      {!rejecting ? (
        <form className="flex flex-col gap-3" onSubmit={async (e) => { e.preventDefault(); const r = await f.run(() => api(url, { body: { action: 'verify', method, transactionReference: txn || undefined, note: note || undefined, confirmReceived: confirmed } }), { refresh: false }); if (r) f.router.push(`/admin/members/${membershipId}`); f.router.refresh(); }}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5"><span className="label">Received by</span>
              <select className="field h-10" value={method} onChange={(e) => setMethod(e.target.value)}><option value="UPI">UPI</option><option value="CASH">Cash at desk</option><option value="CARD">Card at desk</option><option value="OTHER">Other</option></select></label>
            <label className="flex flex-col gap-1.5"><span className="label">Transaction / UTR reference</span><input className="field h-10" value={txn} onChange={(e) => setTxn(e.target.value)} maxLength={40} /></label>
          </div>
          <label className="flex flex-col gap-1.5"><span className="label">Verification note (saved to audit log)</span><textarea rows={2} className="field py-2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Matched in merchant app, 10:45 AM" maxLength={500} /></label>
          <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]" />I have checked the merchant app / bank statement and the full amount was received.</label>
          <FormError error={f.error} />
          <div className="flex flex-wrap gap-2.5">
            <button className="btn-primary h-11 px-5 text-[15px]" disabled={!confirmed || f.busy}>{f.busy ? 'Verifying…' : 'Verify & activate membership'}</button>
            <button type="button" className="btn-danger h-11 px-4 text-[15px]" onClick={() => setRejecting(true)}>Reject payment</button>
          </div>
        </form>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); f.run(() => api(url, { body: { action: 'reject', reason } })); }}>
          <label className="flex flex-col gap-1.5"><span className="label">Reason for rejecting</span><textarea rows={2} className="field py-2" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. No matching payment found in merchant app" /></label>
          <p className="text-xs text-fog-500">The registration returns to Pending payment so the customer can pay again.</p>
          <FormError error={f.error} />
          <div className="flex gap-2.5"><button className="btn-danger h-11 px-4 text-[15px]" disabled={reason.trim().length < 3 || f.busy}>Confirm rejection</button><button type="button" className="btn-ghost h-11 px-4" onClick={() => setRejecting(false)}>Back</button></div>
        </form>
      )}
    </section>
  );
}
