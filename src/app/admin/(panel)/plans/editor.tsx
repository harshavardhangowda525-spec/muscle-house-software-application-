'use client';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { computeBreakdown, formatINR, paiseToRupeeString, rupeesToPaise } from '@/lib/money';
import { durationLabel } from '@/lib/dates';
import { CATEGORY_LABELS, type PlanCategory, type PlanDTO } from '@/lib/plan';
import { FormError, useApiForm } from '@/components/admin/client';

type Row = PlanDTO & { membershipCount: number; enquiryCount: number };
interface Form {
  name: string; description: string; duration: string; durationUnit: string; originalPrice: string; finalPrice: string; registrationFee: string; taxPercent: string;
  benefits: string[]; facilities: string[]; services: string[]; isActive: boolean; isFeatured: boolean;
  category: PlanCategory; badge: string; sessions: string; conditions: string[];
}
const blank: Form = {
  name: '', description: '', duration: '1', durationUnit: 'MONTHS', originalPrice: '', finalPrice: '', registrationFee: '0', taxPercent: '0', benefits: [], facilities: [], services: [], isActive: true, isFeatured: false,
  category: 'MEMBERSHIP', badge: '', sessions: '', conditions: [],
};
const toForm = (p: Row): Form => ({
  name: p.name, description: p.description, duration: String(p.duration), durationUnit: p.durationUnit, originalPrice: paiseToRupeeString(p.originalPricePaise).replace(/\.00$/, ''),
  finalPrice: paiseToRupeeString(p.finalPricePaise).replace(/\.00$/, ''), registrationFee: paiseToRupeeString(p.registrationFeePaise).replace(/\.00$/, ''),
  taxPercent: String(p.taxBasisPoints / 100), benefits: p.benefits, facilities: p.facilities, services: p.services, isActive: p.isActive, isFeatured: p.isFeatured,
  category: p.category, badge: p.badge, sessions: p.sessions ? String(p.sessions) : '', conditions: p.conditions,
});

function safePaise(v: string) { try { return rupeesToPaise(v || '0'); } catch { return 0; } }

export function PlansEditor({ plans }: { plans: Row[] }) {
  const [selected, setSelected] = useState<string | 'new' | null>(plans[0]?.id ?? 'new');
  const [form, setForm] = useState<Form>(plans[0] ? toForm(plans[0]) : blank);
  const f = useApiForm();
  const order = useApiForm();
  const pick = (id: string | 'new') => { setSelected(id); f.setError(null); setForm(id === 'new' ? blank : toForm(plans.find((p) => p.id === id)!)); };
  const preview = computeBreakdown({ originalPricePaise: safePaise(form.originalPrice) || safePaise(form.finalPrice), finalPricePaise: safePaise(form.finalPrice), registrationFeePaise: safePaise(form.registrationFee), taxBasisPoints: Math.round(Number(form.taxPercent || 0) * 100) });
  const active = plans.filter((p) => p.isActive);
  const move = (id: string, dir: -1 | 1) => {
    const ids = active.map((p) => p.id);
    const i = ids.indexOf(id), j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    order.run(() => api('/api/admin/plans/reorder', { body: { ids } }));
  };
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = { ...form, duration: Number(form.duration), taxPercent: Number(form.taxPercent || 0), originalPrice: form.originalPrice || form.finalPrice, sessions: form.category === 'PERSONAL_TRAINING' && form.sessions ? Number(form.sessions) : null };
    const r = await f.run(() => selected === 'new' ? api<PlanDTO>('/api/admin/plans', { body }) : api<PlanDTO>(`/api/admin/plans/${selected}`, { method: 'PUT', body }));
    if (r) setSelected(r.id);
  }
  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-2.5">
        <button type="button" onClick={() => pick('new')} className="btn-primary h-11 text-sm">+ New plan</button>
        {plans.map((p) => (
          <div key={p.id} className={`flex items-center gap-3 rounded-[14px] bg-ink-850 px-4 py-3.5 ${selected === p.id ? 'border-2 border-accent' : 'border border-ink-750'} ${p.isActive ? '' : 'opacity-70'}`}>
            {p.isActive && (
              <div className="flex flex-col">
                <button type="button" aria-label={`Move ${p.name} up`} className="px-1 text-fog-500 hover:text-fog-100 disabled:opacity-30" disabled={order.busy} onClick={() => move(p.id, -1)}>▲</button>
                <button type="button" aria-label={`Move ${p.name} down`} className="px-1 text-fog-500 hover:text-fog-100 disabled:opacity-30" disabled={order.busy} onClick={() => move(p.id, 1)}>▼</button>
              </div>
            )}
            <button type="button" onClick={() => pick(p.id)} className="flex min-w-0 flex-1 flex-col gap-1 text-left">
              <span className="font-semibold">{p.name}</span>
              <span className="text-[13px] text-fog-500">{p.category === 'PERSONAL_TRAINING' ? 'Personal training · ' : ''}{durationLabel(p.duration, p.durationUnit)}{p.sessions ? ` · ${p.sessions} sessions` : ''}{p.isFeatured ? ' · Featured' : ''} · {p.membershipCount} registrations</span>
            </button>
            <span className="font-bold">{formatINR(p.breakdown.payableAmountPaise)}</span>
            <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold ${p.isActive ? 'bg-[#24300F] text-accent' : 'bg-ink-750 text-fog-500'}`}>{p.isActive ? 'Active' : 'Inactive'}</span>
          </div>
        ))}
        <FormError error={order.error} />
        {plans.length === 0 && <p className="text-sm text-fog-500">No plans yet. Create your first plan — the kiosk shows active plans in this order.</p>}
      </div>
      {selected && (
        <form onSubmit={save} className="card flex min-w-0 flex-[2_1_520px] flex-col gap-[18px] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">{selected === 'new' ? 'New plan' : `Edit · ${plans.find((p) => p.id === selected)?.name}`}</h2>
            <div className="flex gap-4 text-sm">
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="h-[18px] w-[18px] accent-[rgb(var(--accent))]" />Active</label>
              <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} className="h-[18px] w-[18px] accent-[rgb(var(--accent))]" />Featured</label>
            </div>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
            <F label="Type"><select className="field h-11" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as PlanCategory })}>{(Object.keys(CATEGORY_LABELS) as PlanCategory[]).map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</select></F>
            <F label="Plan name"><input className="field h-11" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={60} /></F>
            <F label="Duration"><input className="field h-11" type="number" min={1} max={120} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} required /></F>
            <F label="Duration unit"><select className="field h-11" value={form.durationUnit} onChange={(e) => setForm({ ...form, durationUnit: e.target.value })}><option value="DAYS">Days</option><option value="WEEKS">Weeks</option><option value="MONTHS">Months</option><option value="YEARS">Years</option></select></F>
            <F label="Original price (₹)"><input className="field h-11" inputMode="decimal" value={form.originalPrice} onChange={(e) => setForm({ ...form, originalPrice: e.target.value })} placeholder="Same as final if no discount" /></F>
            <F label="Discounted / final price (₹)"><input className="field h-11" inputMode="decimal" value={form.finalPrice} onChange={(e) => setForm({ ...form, finalPrice: e.target.value })} required /></F>
            <F label="Registration fee (₹)"><input className="field h-11" inputMode="decimal" value={form.registrationFee} onChange={(e) => setForm({ ...form, registrationFee: e.target.value })} /></F>
            {form.category === 'PERSONAL_TRAINING' && <F label="PT sessions included"><input className="field h-11" type="number" min={1} max={500} value={form.sessions} onChange={(e) => setForm({ ...form, sessions: e.target.value })} placeholder="e.g. 12" /></F>}
            <F label="Ribbon on the kiosk card (optional)"><input className="field h-11" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} maxLength={40} placeholder="e.g. + Free gym bag" /></F>
            <F label="Tax (%) — 0 if not applicable"><input className="field h-11" inputMode="decimal" value={form.taxPercent} onChange={(e) => setForm({ ...form, taxPercent: e.target.value })} /></F>
          </div>
          <F label={form.category === 'PERSONAL_TRAINING' ? 'Short description (shown as session frequency, e.g. 3–4 sessions / week)' : 'Short description'}><input className="field h-11" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={300} /></F>
          <Chips label="Benefits shown on the kiosk card" items={form.benefits} onChange={(benefits) => setForm({ ...form, benefits })} />
          <Chips label="Included facilities" items={form.facilities} onChange={(facilities) => setForm({ ...form, facilities })} />
          <Chips label="Included services" items={form.services} onChange={(services) => setForm({ ...form, services })} />
          <Chips label="Package terms (shown on the kiosk and added to the registration PDF)" items={form.conditions} onChange={(conditions) => setForm({ ...form, conditions })} max={300} />
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-750 bg-ink-950 px-4 py-3.5 text-sm">
            <span className="text-fog-500">Customer pays</span>
            <span>{formatINR(preview.basePricePaise)}{preview.discountPaise ? ` − ${formatINR(preview.discountPaise)} discount` : ''} + {formatINR(preview.registrationFeePaise)} fee{preview.taxPaise ? ` + ${formatINR(preview.taxPaise)} tax` : ''} = <strong className="text-lg text-accent">{formatINR(preview.payableAmountPaise)}</strong></span>
          </div>
          <FormError error={f.error} />
          {f.saved && !f.error && <p className="text-sm text-accent">Saved.</p>}
          <div className="flex flex-wrap justify-end gap-2.5">
            <button type="submit" disabled={f.busy} className="btn-primary h-11 px-6 text-sm">{f.busy ? 'Saving…' : selected === 'new' ? 'Create plan' : 'Save changes'}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1.5"><span className="label">{label}</span>{children}</label>;
}

function Chips({ label, items, onChange, max = 120 }: { label: string; items: string[]; onChange: (v: string[]) => void; max?: number }) {
  const [v, setV] = useState('');
  const add = () => { const t = v.trim(); if (t && !items.includes(t) && items.length < 20) onChange([...items, t]); setV(''); };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="label">{label}</span>
      <div className="flex flex-wrap gap-2">
        {items.map((i) => (
          <span key={i} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink-750 pl-3 pr-1.5 text-[13px]">{i}
            <button type="button" aria-label={`Remove ${i}`} onClick={() => onChange(items.filter((x) => x !== i))} className="rounded-full px-1.5 text-fog-500 hover:text-fog-100">×</button></span>
        ))}
        <span className="inline-flex gap-1.5">
          <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Add item" maxLength={max} className={`field h-8 ${max > 120 ? 'w-96' : 'w-44'} text-[13px]`} aria-label={`Add to ${label}`} />
          <button type="button" onClick={add} className="btn-secondary h-8 px-3 text-[13px]">Add</button>
        </span>
      </div>
    </div>
  );
}
