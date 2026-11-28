'use client';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { FormError, useApiForm } from '@/components/admin/client';

export function MergeForm({ id, others }: { id: string; others: { id: string; name: string }[] }) {
  const [into, setInto] = useState(others[0]?.id ?? '');
  const f = useApiForm();
  if (!others.length) return null;
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={async (e) => {
      e.preventDefault();
      if (!window.confirm('Merge this record into the selected customer? All history moves across and this record is archived. This cannot be undone automatically.')) return;
      const r = await f.run(() => api(`/api/admin/customers/${id}`, { body: { action: 'merge', intoId: into, confirm: true } }), { refresh: false });
      if (r !== undefined) f.router.push(`/admin/customers/${into}`);
    }}>
      <select className="field h-10 w-auto" value={into} onChange={(e) => setInto(e.target.value)} aria-label="Merge into">{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
      <button className="btn-danger h-10 px-4 text-sm" disabled={f.busy}>Same person — merge into this customer</button>
      <FormError error={f.error} />
    </form>
  );
}
