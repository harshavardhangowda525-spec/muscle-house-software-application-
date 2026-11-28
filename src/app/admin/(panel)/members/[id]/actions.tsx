'use client';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { FormError, useApiForm } from '@/components/admin/client';

export function MembershipActions({ id, status, startDate }: { id: string; status: string; startDate: string }) {
  const [start, setStart] = useState(startDate);
  const [reason, setReason] = useState('');
  const corr = useApiForm();
  const canc = useApiForm();
  const url = `/api/admin/memberships/${id}`;
  return (
    <section className="card flex flex-col gap-5 p-6">
      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (window.confirm('Change the start date? The expiry date will be recalculated from the plan duration.')) corr.run(() => api(url, { method: 'PATCH', body: { action: 'correct', startDate: start } })); }}>
        <h3 className="text-base font-semibold">Correct start date</h3>
        <div className="flex gap-2"><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="field h-10 flex-1" /><button className="btn-secondary h-10 px-4 text-sm" disabled={corr.busy || start === startDate}>Save</button></div>
        <FormError error={corr.error} />
      </form>
      {status !== 'CANCELLED' && (
        <form className="flex flex-col gap-2 border-t border-ink-750 pt-5" onSubmit={(e) => { e.preventDefault(); if (window.confirm('Cancel this membership? This cannot be undone.')) canc.run(() => api(url, { method: 'PATCH', body: { action: 'cancel', reason } })); }}>
          <h3 className="text-base font-semibold">Cancel membership</h3>
          <label htmlFor="cr" className="label">Reason (recorded in the audit log)</label>
          <textarea id="cr" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className="field py-2" required minLength={3} />
          <FormError error={canc.error} />
          <div><button className="btn-danger h-10 px-4 text-sm" disabled={canc.busy || reason.trim().length < 3}>Cancel membership</button></div>
        </form>
      )}
    </section>
  );
}
