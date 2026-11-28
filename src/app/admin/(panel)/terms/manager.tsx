'use client';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api-client';
import { parseTerms } from '@/lib/terms-format';
import { formatDate, formatDateTime, todayISO } from '@/lib/dates';
import { FormError, useApiForm } from '@/components/admin/client';
import { Pill } from '@/components/admin/ui';

interface Row { id: string; version: string; title: string; content: string; effectiveDate: string; status: string; isActive: boolean; isMaterialChange: boolean; isDemo: boolean; publishedAt: string | null; acceptances: number }

export function TermsManager({ rows }: { rows: Row[] }) {
  const [editing, setEditing] = useState<Row | 'new' | null>(rows.find((r) => r.status === 'DRAFT') ?? null);
  const f = useApiForm();
  const base = editing && editing !== 'new' ? editing : null;
  const [form, setForm] = useState(() => base ? { version: base.version, title: base.title, content: base.content, effectiveDate: base.effectiveDate, isMaterialChange: base.isMaterialChange } : null);
  const start = (r: Row | 'new') => {
    setEditing(r);
    const activeRow = rows.find((x) => x.isActive);
    setForm(r === 'new'
      ? { version: '', title: activeRow?.title ?? 'Terms and Conditions', content: activeRow && !activeRow.isDemo ? activeRow.content : '', effectiveDate: todayISO(), isMaterialChange: true }
      : { version: r.version, title: r.title, content: r.content, effectiveDate: r.effectiveDate, isMaterialChange: r.isMaterialChange });
  };
  const blocks = useMemo(() => parseTerms(form?.content ?? ''), [form?.content]);
  const draft = editing && editing !== 'new' ? editing : null;
  return (
    <div className="flex flex-col gap-5">
      <section className="card overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead><tr className="text-left text-xs uppercase tracking-wider text-fog-500"><th className="px-4 py-3">Version</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Effective</th><th className="px-4 py-3">Published</th><th className="px-4 py-3">Acceptances</th><th className="px-4 py-3" /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-ink-750">
                <td className="px-4 py-3 font-semibold">{r.version}{r.isDemo && <span className="ml-2 text-xs text-[#F2D36B]">demo</span>}</td>
                <td className="px-4 py-3"><Pill status={r.status} label={r.isActive ? 'Active' : r.status.toLowerCase().replace(/^\w/, (c) => c.toUpperCase())} /></td>
                <td className="px-4 py-3">{formatDate(r.effectiveDate)}</td>
                <td className="px-4 py-3 text-fog-500">{r.publishedAt ? formatDateTime(r.publishedAt) : '—'}</td>
                <td className="px-4 py-3">{r.acceptances}</td>
                <td className="px-4 py-3 text-right">{r.status === 'DRAFT' ? <button className="btn-secondary h-8 px-3 text-xs" onClick={() => start(r)}>Edit draft</button> : <button className="btn-ghost h-8 px-3 text-xs" onClick={() => start(r)}>View</button>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-fog-500">No terms yet.</td></tr>}
          </tbody>
        </table>
      </section>
      {!rows.some((r) => r.status === 'DRAFT') && <div><button className="btn-primary h-11 px-5 text-sm" onClick={() => start('new')}>+ New terms version</button></div>}
      {editing && form && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <form className="card flex flex-col gap-4 p-6" onSubmit={async (e) => {
            e.preventDefault();
            const r = await f.run(() => editing === 'new' ? api<Row>('/api/admin/terms', { body: form }) : api<Row>(`/api/admin/terms/${draft!.id}`, { method: 'PUT', body: form }));
            if (r) setEditing({ ...(r as Row), acceptances: 0 });
          }}>
            <h2 className="text-lg font-bold">{editing === 'new' ? 'New version (draft)' : draft?.status === 'DRAFT' ? `Draft ${draft.version}` : `Version ${draft?.version} (read only)`}</h2>
            <fieldset disabled={draft !== null && draft.status !== 'DRAFT'} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1.5"><span className="label">Version label</span><input className="field h-10" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} placeholder="1.0" required /></label>
                <label className="flex flex-col gap-1.5"><span className="label">Effective date</span><input type="date" className="field h-10" value={form.effectiveDate} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })} required /></label>
                <label className="flex flex-col gap-1.5"><span className="label">Title</span><input className="field h-10" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
              </div>
              <label className="flex flex-col gap-1.5"><span className="label">Content</span>
                <textarea rows={18} className="field py-3 font-mono text-[13px] leading-relaxed" value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} required
                  placeholder={'# 1. Membership\n1.1 First clause…\n1.2 Second clause…\n\n# 2. Payments\n2.1 …'} /></label>
              <p className="text-xs leading-relaxed text-fog-500">Formatting: start a line with <code># </code> for a heading, <code>## </code> for a sub-heading, a number like <code>1.1 </code> for a numbered clause, <code>- </code> for a bullet. Blank lines separate paragraphs.</p>
              <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-[rgb(var(--accent))]" checked={form.isMaterialChange} onChange={(e) => setForm({ ...form, isMaterialChange: e.target.checked })} />
                Material change — customers who accepted an earlier version must accept this one before their next registration. (Untick only for typo-level corrections.)</label>
            </fieldset>
            <FormError error={f.error} />
            {(editing === 'new' || draft?.status === 'DRAFT') && (
              <div className="flex flex-wrap gap-2.5">
                <button type="submit" disabled={f.busy} className="btn-secondary h-11 px-5 text-sm">{f.busy ? 'Saving…' : 'Save draft'}</button>
                {draft?.status === 'DRAFT' && <>
                  <button type="button" disabled={f.busy} className="btn-primary h-11 px-5 text-sm" onClick={async () => {
                    if (!window.confirm(`Publish version ${draft.version}? It becomes the terms every customer must accept, and cannot be edited afterwards.`)) return;
                    const r = await f.run(() => api(`/api/admin/terms/${draft.id}`, { method: 'POST' }));
                    if (r) setEditing(null);
                  }}>Publish this version</button>
                  <button type="button" disabled={f.busy} className="btn-danger h-11 px-4 text-sm" onClick={async () => { if (window.confirm('Delete this draft?')) { const r = await f.run(() => api(`/api/admin/terms/${draft.id}`, { method: 'DELETE' })); if (r) setEditing(null); } }}>Delete draft</button>
                </>}
              </div>
            )}
          </form>
          <section className="card flex max-h-[900px] flex-col gap-3 overflow-y-auto p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-fog-500">Kiosk preview</h2>
            <h3 className="font-display text-3xl font-extrabold uppercase">{form.title}</h3>
            <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-fog-200">
              {blocks.map((b, i) => b.type === 'h1' ? <h4 key={i} className="pt-2 text-lg font-bold text-fog-100">{b.text}</h4>
                : b.type === 'h2' ? <h5 key={i} className="font-semibold text-fog-100">{b.text}</h5>
                : b.type === 'clause' ? <p key={i} className="flex gap-3"><span className="w-10 flex-none font-semibold">{b.number}</span><span>{b.text}</span></p>
                : b.type === 'bullet' ? <p key={i} className="flex gap-3 pl-3"><span>•</span><span>{b.text}</span></p>
                : <p key={i}>{b.text}</p>)}
              {!blocks.length && <p className="text-fog-600">Nothing to preview yet.</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
