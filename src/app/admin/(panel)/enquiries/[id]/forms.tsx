'use client';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { todayISO } from '@/lib/dates';
import { ENQUIRY_STATUS_LABEL } from '@/lib/labels';
import { FIELD_LABELS, GENDERS, type AppSettings, type FieldKey } from '@/lib/settings-schema';
import { FormError, useApiForm } from '@/components/admin/client';

const EDITABLE = ['NEW', 'INTERESTED', 'FOLLOW_UP', 'READY', 'CLOSED'];

export function EnquiryControls({ enquiryId, status, archived, interestedPlanId, plans, termsOk, termsReason }: {
  enquiryId: string; status: string; archived: boolean; interestedPlanId: string | null; plans: { id: string; name: string; price: string }[]; termsOk: boolean; termsReason: string;
}) {
  const f = useApiForm();
  const conv = useApiForm();
  const [planId, setPlanId] = useState(interestedPlanId ?? plans[0]?.id ?? '');
  const [start, setStart] = useState(todayISO());
  const url = `/api/admin/enquiries/${enquiryId}`;
  const closed = status === 'CONVERTED' || archived;
  return (
    <section className="card flex flex-col gap-5 p-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="st" className="label">Enquiry status</label>
        <select id="st" className="field h-11" value={status} disabled={closed || f.busy}
          onChange={(e) => f.run(() => api(url, { method: 'PATCH', body: { action: 'status', status: e.target.value } }))}>
          {status === 'CONVERTED' && <option value="CONVERTED">Converted</option>}
          {EDITABLE.map((s) => <option key={s} value={s}>{ENQUIRY_STATUS_LABEL[s]}</option>)}
        </select>
        <label htmlFor="ip" className="label mt-2">Interested plan</label>
        <select id="ip" className="field h-11" defaultValue={interestedPlanId ?? ''} disabled={closed || f.busy}
          onChange={(e) => f.run(() => api(url, { method: 'PATCH', body: { action: 'plan', planId: e.target.value || null } }))}>
          <option value="">None</option>
          {plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.price}</option>)}
        </select>
        <FormError error={f.error} />
      </div>
      {!closed && (
        <form className="flex flex-col gap-3 border-t border-ink-750 pt-5" onSubmit={async (e) => {
          e.preventDefault();
          const r = await conv.run(() => api<{ membershipId: string }>(url, { method: 'PATCH', body: { action: 'convert', planId, startDate: start } }), { refresh: false });
          if (r) conv.router.push(`/admin/members/${r.membershipId}`);
        }}>
          <h3 className="text-base font-semibold">Convert to registration</h3>
          {!termsOk ? (
            <p className="rounded-lg bg-[#2A2410] px-3.5 py-2.5 text-sm text-[#F2D36B]">
              {termsReason === 'NONE' ? 'Publish the official terms first.' : 'The customer must accept the current terms first. Ask them to continue at the kiosk with “Already Enquired” and their reference.'}
            </p>
          ) : (
            <>
              <p className="text-sm text-fog-500">Creates a pending-payment registration linked to this enquiry. The enquiry becomes Converted when payment is verified.</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5"><span className="label">Plan</span>
                  <select className="field h-11" value={planId} onChange={(e) => setPlanId(e.target.value)} required>{plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.price}</option>)}</select></label>
                <label className="flex flex-col gap-1.5"><span className="label">Start date</span><input type="date" className="field h-11" min={todayISO()} value={start} onChange={(e) => setStart(e.target.value)} required /></label>
              </div>
              <FormError error={conv.error} />
              <div><button type="submit" disabled={conv.busy || !planId} className="btn-primary h-11 px-5 text-sm">{conv.busy ? 'Creating…' : 'Create registration'}</button></div>
            </>
          )}
        </form>
      )}
    </section>
  );
}

type D = { fullName: string; phone: string; gender: string; email: string; dateOfBirth: string; address: string; emergencyContactName: string; emergencyContactPhone: string; emergencyContactRelation: string };

export function CustomerEditForm({ enquiryId, membershipId, fields, initial }: { enquiryId?: string; membershipId?: string; fields: AppSettings['formFields']; initial: D }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<D>(initial);
  const f = useApiForm();
  if (!open) return <div><button type="button" className="btn-secondary h-9 px-3 text-sm" onClick={() => setOpen(true)}>Edit details</button></div>;
  const keys: (keyof D)[] = ['fullName', 'phone', ...(['gender', 'email', 'dateOfBirth', 'emergencyContactName', 'emergencyContactPhone', 'emergencyContactRelation', 'address'] as FieldKey[]).filter((k) => fields[k].enabled)] as (keyof D)[];
  const label = (k: keyof D) => (k === 'fullName' ? 'Full name' : k === 'phone' ? 'Mobile (10 digits)' : FIELD_LABELS[k as FieldKey]);
  return (
    <form className="grid grid-cols-1 gap-3 border-t border-ink-750 pt-4 sm:grid-cols-2" onSubmit={async (e) => {
      e.preventDefault();
      const details = Object.fromEntries(Object.entries(d).filter(([, v]) => v.trim()));
      const r = await f.run(() => enquiryId
        ? api(`/api/admin/enquiries/${enquiryId}`, { method: 'PATCH', body: { action: 'details', details } })
        : api(`/api/admin/memberships/${membershipId}`, { method: 'PATCH', body: { action: 'correct', details } }));
      if (r !== undefined) setOpen(false);
    }}>
      {keys.map((k) => (
        <label key={k} className={`flex flex-col gap-1.5 ${k === 'address' ? 'sm:col-span-2' : ''}`}>
          <span className="label">{label(k)}</span>
          {k === 'gender' ? (
            <select className="field h-10" value={d.gender} onChange={(e) => setD({ ...d, gender: e.target.value })}>
              <option value="">Not recorded</option>{GENDERS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          ) : <input className="field h-10" type={k === 'dateOfBirth' ? 'date' : k === 'email' ? 'email' : 'text'} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} />}
        </label>
      ))}
      <div className="sm:col-span-2"><FormError error={f.error} /></div>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={f.busy} className="btn-primary h-10 px-4 text-sm">{f.busy ? 'Saving…' : 'Save details'}</button>
        <button type="button" className="btn-ghost h-10 px-4 text-sm" onClick={() => { setD(initial); setOpen(false); }}>Cancel</button>
      </div>
    </form>
  );
}
