'use client';
import { useMemo, useState } from 'react';
import { formatINR } from '@/lib/money';
import { durationLabel, formatDate, todayISO, addDays, ageOn, isValidISODate } from '@/lib/dates';
import { parseTerms } from '@/lib/terms-format';
import { isValidMobile } from '@/lib/phone';
import { FIELD_LABELS, type FieldKey } from '@/lib/settings-schema';
import type { PlanDTO } from '@/lib/plan';
import type { KioskConfig, Details, Guardian } from './types';
import { BigButton, H1, Icon, Screen } from './ui';

// ------------------------------------------------------------------ Welcome
export function WelcomeScreen({ cfg, onJoin, onEnquire, onReturning }: { cfg: KioskConfig; onJoin: () => void; onEnquire: () => void; onReturning: () => void }) {
  const b = cfg.branding;
  const words = b.welcomeHeadline.trim().split(/\s+/);
  const last = words.pop();
  return (
    <Screen className="relative overflow-hidden !py-10 md:!px-16">
      <svg aria-hidden="true" viewBox="0 0 760 760" className="pointer-events-none absolute -right-56 -top-32 h-[760px] w-[760px] text-accent opacity-[0.16]">
        {[370, 280, 190].map((r) => <circle key={r} cx="380" cy="380" r={r} fill="none" stroke="currentColor" strokeWidth="2" />)}
      </svg>
      <header className="relative flex items-center gap-4">
        {b.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.logoUrl} alt="" className="h-14 w-14 rounded-[14px] object-contain" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-[14px] bg-accent font-display text-[28px] font-extrabold text-ink-950">{initials(b.gymName)}</div>
        )}
        <div>
          <div className="font-display text-[26px] font-bold uppercase tracking-wide">{b.gymName}</div>
          {b.address && <div className="text-sm text-fog-500">{b.address}</div>}
        </div>
        {cfg.demoMode && <span className="ml-auto rounded-lg bg-[#2A2410] px-3 py-1.5 text-xs font-bold tracking-wider text-[#F2D36B]">DEMO MODE</span>}
      </header>

      <main className="relative grid flex-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <section className="flex flex-col gap-6">
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-ink-700 px-3.5 py-2 text-sm text-fog-300">
            <span className="h-2 w-2 rounded-full bg-accent" /> Welcome — tap an option to begin
          </div>
          <h1 className="font-display text-[72px] font-extrabold uppercase leading-[0.92] md:text-[96px] xl:text-[104px]">
            {words.join(' ')} {last && <span className="text-accent">{last}</span>}
          </h1>
          {b.welcomeMessage && <p className="max-w-[480px] text-xl leading-relaxed text-fog-400">{b.welcomeMessage}</p>}
        </section>
        <nav aria-label="Choose an option" className="flex flex-col gap-4">
          <ActionCard primary title="Join the gym" sub="Choose a plan and register now" icon="dumbbell" onClick={onJoin} />
          <ActionCard title="Make an enquiry" sub="Not ready yet? Save your details" icon="chat" onClick={onEnquire} />
          <ActionCard title="Already enquired?" sub="Continue your previous enquiry" icon="history" onClick={onReturning} />
        </nav>
      </main>
      <footer className="relative flex items-center justify-between text-[13px] text-fog-600">
        <span>Need help? Please ask at reception.</span>
        <span>Powered by Infinity Web &amp; Apps</span>
      </footer>
    </Screen>
  );
}

function ActionCard({ title, sub, icon, onClick, primary }: { title: string; sub: string; icon: string; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={`flex items-center gap-6 rounded-3xl px-8 py-7 text-left transition active:scale-[0.99] ${primary ? 'bg-accent text-ink-950' : 'border border-ink-700 bg-ink-850 hover:bg-ink-800'}`}>
      <Icon name={icon} className={`h-11 w-11 flex-none ${primary ? '' : 'text-accent'}`} stroke={2} />
      <span className="flex flex-1 flex-col gap-1">
        <span className={`font-display uppercase leading-none ${primary ? 'text-4xl font-extrabold' : 'text-[32px] font-bold'}`}>{title}</span>
        <span className={`text-base ${primary ? 'font-medium' : 'text-fog-500'}`}>{sub}</span>
      </span>
      <Icon name="next" className={`h-8 w-8 flex-none ${primary ? '' : 'text-fog-500'}`} stroke={2.5} />
    </button>
  );
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'G';
}

// ------------------------------------------------------------------ Plans
export function PlansScreen({ cfg, mode, selectedId, onSelect, onSkip, header, notice }: {
  cfg: KioskConfig; mode: 'join' | 'enquiry' | 'continue'; selectedId: string | null; onSelect: (p: PlanDTO) => void; onSkip?: () => void; header: React.ReactNode; notice?: React.ReactNode;
}) {
  const plans = cfg.plans;
  const cols = plans.length >= 4 ? 'lg:grid-cols-4' : plans.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';
  return (
    <Screen>
      {header}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <H1>{mode === 'enquiry' ? 'Which plan interests you?' : 'Choose your membership'}</H1>
          <p className="text-lg text-fog-500">{mode === 'enquiry' ? 'Pick a plan you are interested in, or skip this step.' : 'Tap a plan to continue.'} {cfg.branding.membershipCardNote}</p>
        </div>
        {cfg.demoMode && <span className="rounded-lg bg-[#2A2410] px-3 py-1.5 text-[13px] font-semibold tracking-wider text-[#F2D36B]">SAMPLE PRICES</span>}
      </div>
      {notice}
      {plans.length === 0 ? (
        <div className="card flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <p className="text-2xl font-semibold">Membership plans are being updated</p>
          <p className="text-lg text-fog-500">Please ask at reception for current prices.</p>
        </div>
      ) : (
        <div className={`grid flex-1 grid-cols-1 gap-5 pt-3 sm:grid-cols-2 ${cols}`}>
          {plans.map((p) => <PlanCard key={p.id} plan={p} selected={selectedId === p.id} onSelect={() => onSelect(p)} />)}
        </div>
      )}
      {mode === 'enquiry' && onSkip && (
        <div className="flex justify-center">
          <BigButton variant="secondary" onClick={onSkip}>Skip — I just want to enquire</BigButton>
        </div>
      )}
    </Screen>
  );
}

function PlanCard({ plan, selected, onSelect }: { plan: PlanDTO; selected: boolean; onSelect: () => void }) {
  const b = plan.breakdown;
  const perMonth = plan.durationUnit === 'MONTHS' && plan.duration > 1 ? Math.round(b.payableAmountPaise / plan.duration / 100) * 100
    : plan.durationUnit === 'YEARS' ? Math.round(b.payableAmountPaise / (plan.duration * 12) / 100) * 100 : null;
  const highlight = plan.isFeatured || selected;
  const items = [...plan.benefits, ...plan.facilities, ...plan.services].slice(0, 6);
  return (
    <div className={`relative flex flex-col gap-3.5 rounded-3xl bg-ink-850 px-6 pb-6 pt-7 ${highlight ? 'border-2 border-accent' : 'border border-ink-700'}`}>
      {plan.isFeatured && <span className="absolute -top-3.5 left-6 rounded-full bg-accent px-3 py-1.5 text-[13px] font-bold tracking-wider text-ink-950">MOST POPULAR</span>}
      <div className="text-[15px] font-semibold uppercase tracking-[0.08em] text-fog-500">{durationLabel(plan.duration, plan.durationUnit)}</div>
      <div className="font-display text-[34px] font-bold uppercase leading-none">{plan.name}</div>
      <div className="flex items-baseline gap-2.5">
        <span className="font-display text-[52px] font-extrabold leading-none">{formatINR(b.payableAmountPaise)}</span>
        {b.discountPaise > 0 && <span className="text-base text-fog-600 line-through">{formatINR(b.basePricePaise + b.registrationFeePaise + Math.round(((b.basePricePaise + b.registrationFeePaise) * plan.taxBasisPoints) / 10000))}</span>}
      </div>
      <div className="text-sm text-fog-500">
        {perMonth ? `≈ ${formatINR(perMonth)} / month` : 'One-time payment · no auto-renewal'}
        {b.registrationFeePaise > 0 && ` · incl. ${formatINR(b.registrationFeePaise)} registration`}
        {b.taxPaise > 0 && ` · incl. ${plan.taxBasisPoints / 100}% tax`}
      </div>
      {plan.description && <p className="text-[15px] text-fog-400">{plan.description}</p>}
      <div className="h-px bg-ink-700" />
      <ul className="flex flex-1 flex-col gap-2.5">
        {items.map((x) => (
          <li key={x} className="flex gap-2.5 text-[15px] leading-snug text-fog-200"><Icon name="check" className="mt-0.5 h-[18px] w-[18px] flex-none text-accent" stroke={3} />{x}</li>
        ))}
      </ul>
      <button type="button" onClick={onSelect} className={`flex h-[60px] items-center justify-center rounded-2xl text-lg font-bold transition active:scale-[0.98] ${highlight ? 'bg-accent text-ink-950' : 'bg-ink-750 text-fog-100'}`}>
        {selected ? 'Selected' : 'Select plan'}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ Plan summary sidebar
export function PlanSummary({ plan, onChange }: { plan: PlanDTO | null; onChange?: () => void }) {
  if (!plan) {
    return (
      <aside className="card flex flex-col gap-3 self-start p-7">
        <div className="text-[13px] font-semibold tracking-[0.08em] text-fog-500">INTERESTED PLAN</div>
        <div className="text-lg text-fog-300">No plan selected</div>
        {onChange && <button type="button" onClick={onChange} className="flex h-12 items-center justify-center rounded-xl border border-ink-700 text-[15px] font-semibold">Choose a plan</button>}
      </aside>
    );
  }
  const b = plan.breakdown;
  return (
    <aside className="card flex flex-col gap-4 self-start p-7">
      <div className="text-[13px] font-semibold tracking-[0.08em] text-fog-500">SELECTED PLAN</div>
      <div className="font-display text-4xl font-bold uppercase leading-none">{plan.name}</div>
      <dl className="flex flex-col gap-2.5 text-[15px]">
        <Row k="Duration" v={durationLabel(plan.duration, plan.durationUnit)} />
        <Row k="Membership" v={formatINR(b.basePricePaise)} />
        {b.discountPaise > 0 && <Row k="Discount" v={'− ' + formatINR(b.discountPaise)} />}
        <Row k="Registration fee" v={formatINR(b.registrationFeePaise)} />
        {b.taxPaise > 0 && <Row k={`Tax (${plan.taxBasisPoints / 100}%)`} v={formatINR(b.taxPaise)} />}
      </dl>
      <div className="h-px bg-ink-700" />
      <div className="flex items-baseline justify-between">
        <span className="text-base font-semibold">Total payable</span>
        <span className="font-display text-[40px] font-extrabold text-accent">{formatINR(b.payableAmountPaise)}</span>
      </div>
      {onChange && <button type="button" onClick={onChange} className="flex h-12 items-center justify-center rounded-xl border border-ink-700 text-[15px] font-semibold">Change plan</button>}
    </aside>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-fog-500">{k}</dt><dd className="text-right">{v}</dd></div>;
}

// ------------------------------------------------------------------ Details form
export type FieldErrors = Partial<Record<keyof Details | 'guardianName' | 'guardianPhone' | 'guardianConsent' | 'startDate', string>>;

export function validateDetails(cfg: KioskConfig, d: Details, opts: { startDate?: string; requireStart: boolean; guardian: Guardian; flow: string }): FieldErrors {
  const e: FieldErrors = {};
  const f = cfg.formFields;
  const need = (k: FieldKey) => f[k].enabled && f[k].required;
  if (d.fullName.trim().length < 2) e.fullName = 'Enter your full name';
  else if (!/^[\p{L}\p{M} .'-]+$/u.test(d.fullName.trim())) e.fullName = 'Use letters only';
  if (!isValidMobile(d.phone)) e.phone = 'Enter a 10-digit mobile number';
  if (f.email.enabled) {
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = 'Enter a valid email address';
    else if (need('email') && !d.email.trim()) e.email = 'Email is required';
  }
  const today = todayISO();
  if (f.dateOfBirth.enabled) {
    if (d.dateOfBirth && (!isValidISODate(d.dateOfBirth) || d.dateOfBirth >= today)) e.dateOfBirth = 'Enter a valid date of birth';
    else if (need('dateOfBirth') && !d.dateOfBirth) e.dateOfBirth = 'Date of birth is required';
  }
  if (f.address.enabled && need('address') && !d.address.trim()) e.address = 'Address is required';
  if (f.emergencyContactName.enabled && need('emergencyContactName') && !d.emergencyContactName.trim()) e.emergencyContactName = 'Emergency contact name is required';
  if (f.emergencyContactPhone.enabled) {
    if (d.emergencyContactPhone && !isValidMobile(d.emergencyContactPhone)) e.emergencyContactPhone = 'Enter a 10-digit mobile number';
    else if (need('emergencyContactPhone') && !d.emergencyContactPhone) e.emergencyContactPhone = 'Emergency contact number is required';
  }
  if (opts.flow !== 'enquiry' && opts.requireStart) {
    if (!opts.startDate || !isValidISODate(opts.startDate)) e.startDate = 'Choose a start date';
    else if (opts.startDate < today) e.startDate = 'Start date cannot be in the past';
    else if (opts.startDate > addDays(today, 90)) e.startDate = 'Start date must be within 90 days';
  }
  if (opts.flow !== 'enquiry' && guardianNeeded(cfg, d.dateOfBirth) === 'required') {
    if (opts.guardian.name.trim().length < 2) e.guardianName = 'Enter the parent or guardian’s name';
    if (!isValidMobile(opts.guardian.phone)) e.guardianPhone = 'Enter a 10-digit mobile number';
    if (!opts.guardian.consent) e.guardianConsent = 'Guardian consent is required';
  }
  return e;
}

export function guardianNeeded(cfg: KioskConfig, dob: string): 'no' | 'required' | 'not-allowed' | 'too-young' {
  if (!dob || !isValidISODate(dob)) return 'no';
  const age = ageOn(dob, todayISO());
  if (age >= cfg.minors.guardianRequiredUnder) return 'no';
  if (!cfg.minors.allowMinors) return 'not-allowed';
  if (age < cfg.minors.minimumAge) return 'too-young';
  return 'required';
}

export function DetailsForm({ cfg, flow, details, setDetails, startDate, setStartDate, guardian, setGuardian, errors }: {
  cfg: KioskConfig; flow: string; details: Details; setDetails: (d: Details) => void; startDate: string; setStartDate: (s: string) => void;
  guardian: Guardian; setGuardian: (g: Guardian) => void; errors: FieldErrors;
}) {
  const f = cfg.formFields;
  const set = (k: keyof Details) => (v: string) => setDetails({ ...details, [k]: v });
  const label = (k: FieldKey) => `${FIELD_LABELS[k]}${f[k].required ? ' *' : ''}`;
  const today = todayISO();
  const g = flow === 'enquiry' ? 'no' : guardianNeeded(cfg, details.dateOfBirth);
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
      <KField id="fullName" label="Full name *" value={details.fullName} onChange={set('fullName')} error={errors.fullName} autoComplete="name" />
      <KField id="phone" label="Mobile number *" value={details.phone} onChange={(v) => set('phone')(v.replace(/[^\d ]/g, '').slice(0, 11))} error={errors.phone} type="tel" inputMode="numeric" prefix="+91" autoComplete="tel-national" />
      {f.email.enabled && <KField id="email" label={label('email')} optional={!f.email.required} value={details.email} onChange={set('email')} error={errors.email} type="email" inputMode="email" placeholder="name@example.com" autoComplete="email" />}
      {f.dateOfBirth.enabled && <KField id="dob" label={label('dateOfBirth')} optional={!f.dateOfBirth.required} value={details.dateOfBirth} onChange={set('dateOfBirth')} error={errors.dateOfBirth} type="date" max={addDays(today, -1)} min="1920-01-01" />}
      {f.emergencyContactName.enabled && <KField id="ecName" label={label('emergencyContactName')} optional={!f.emergencyContactName.required} value={details.emergencyContactName} onChange={set('emergencyContactName')} error={errors.emergencyContactName} />}
      {f.emergencyContactPhone.enabled && <KField id="ecPhone" label={label('emergencyContactPhone')} optional={!f.emergencyContactPhone.required} value={details.emergencyContactPhone} onChange={(v) => set('emergencyContactPhone')(v.replace(/[^\d ]/g, '').slice(0, 11))} error={errors.emergencyContactPhone} type="tel" inputMode="numeric" prefix="+91" />}
      {f.preferredStartDate.enabled && flow !== 'enquiry' && <KField id="start" label={label('preferredStartDate')} optional={!f.preferredStartDate.required} value={startDate} onChange={setStartDate} error={errors.startDate} type="date" min={today} max={addDays(today, 90)} />}
      {f.address.enabled && <div className="md:col-span-2"><KField id="address" label={label('address')} optional={!f.address.required} value={details.address} onChange={set('address')} error={errors.address} autoComplete="street-address" /></div>}
      {g === 'not-allowed' && <div className="md:col-span-2 rounded-2xl bg-[#2A2410] p-5 text-lg text-[#F2D36B]">Memberships are available from age {cfg.minors.guardianRequiredUnder}. Please ask at reception.</div>}
      {g === 'too-young' && <div className="md:col-span-2 rounded-2xl bg-[#2A2410] p-5 text-lg text-[#F2D36B]">The minimum age for membership is {cfg.minors.minimumAge}. Please ask at reception.</div>}
      {g === 'required' && (
        <fieldset className="md:col-span-2 grid grid-cols-1 gap-5 rounded-2xl border border-ink-700 p-5 md:grid-cols-2">
          <legend className="px-2 text-lg font-semibold">Parent or guardian consent (required under {cfg.minors.guardianRequiredUnder})</legend>
          <KField id="gName" label="Guardian full name *" value={guardian.name} onChange={(v) => setGuardian({ ...guardian, name: v })} error={errors.guardianName} />
          <KField id="gPhone" label="Guardian mobile *" value={guardian.phone} onChange={(v) => setGuardian({ ...guardian, phone: v.replace(/[^\d ]/g, '').slice(0, 11) })} error={errors.guardianPhone} type="tel" inputMode="numeric" prefix="+91" />
          <label className="md:col-span-2 flex items-center gap-4 text-lg">
            <input type="checkbox" checked={guardian.consent} onChange={(e) => setGuardian({ ...guardian, consent: e.target.checked })} className="h-8 w-8 accent-[rgb(var(--accent))]" />
            I am the parent or legal guardian and I consent to this membership.
          </label>
          {errors.guardianConsent && <span className="md:col-span-2 text-[15px] text-[#F59A8F]">{errors.guardianConsent}</span>}
        </fieldset>
      )}
    </div>
  );
}

function KField({ id, label, value, onChange, error, type = 'text', inputMode, placeholder, prefix, optional, autoComplete, min, max }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; type?: string; inputMode?: 'text' | 'numeric' | 'email' | 'tel';
  placeholder?: string; prefix?: string; optional?: boolean; autoComplete?: string; min?: string; max?: string;
}) {
  const border = error ? 'border-2 border-[#F0786A]' : 'border border-ink-700 focus-within:border-2 focus-within:border-accent';
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-semibold">{label.replace(/ \*$/, '')}{label.endsWith('*') ? ' *' : ''}{optional && <span className="font-medium text-fog-600"> (optional)</span>}</label>
      <div className={`flex h-16 overflow-hidden rounded-[14px] bg-ink-850 ${border}`}>
        {prefix && <span className="flex items-center border-r border-ink-700 px-4 text-xl text-fog-500">{prefix}</span>}
        <input id={id} type={type} inputMode={inputMode} value={value} placeholder={placeholder} autoComplete={autoComplete ?? 'off'} min={min} max={max}
          onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? id + '-err' : undefined}
          className="min-w-0 flex-1 bg-transparent px-5 text-xl text-fog-100 outline-none" />
      </div>
      {error && <span id={id + '-err'} className="text-[15px] text-[#F59A8F]">{error}</span>}
    </div>
  );
}

// ------------------------------------------------------------------ Review
export function ReviewList({ cfg, details, startDate, plan, flow, guardian, onEdit }: { cfg: KioskConfig; details: Details; startDate: string; plan: PlanDTO | null; flow: string; guardian: Guardian; onEdit: () => void }) {
  const f = cfg.formFields;
  const rows: [string, string][] = [['Full name', details.fullName], ['Mobile', '+91 ' + details.phone]];
  if (f.email.enabled && details.email) rows.push(['Email', details.email]);
  if (f.dateOfBirth.enabled && details.dateOfBirth) rows.push(['Date of birth', formatDate(details.dateOfBirth)]);
  if (f.emergencyContactName.enabled && details.emergencyContactName) rows.push(['Emergency contact', details.emergencyContactName]);
  if (f.emergencyContactPhone.enabled && details.emergencyContactPhone) rows.push(['Emergency number', '+91 ' + details.emergencyContactPhone]);
  if (f.address.enabled && details.address) rows.push(['Address', details.address]);
  if (flow !== 'enquiry') rows.push(['Start date', formatDate(startDate || todayISO())]);
  if (flow !== 'enquiry' && guardianNeeded(cfg, details.dateOfBirth) === 'required') rows.push(['Guardian', `${guardian.name} · +91 ${guardian.phone}`]);
  if (flow === 'enquiry') rows.push(['Interested plan', plan ? plan.name : 'Not selected']);
  return (
    <div className="card flex flex-col p-2">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between gap-6 border-b border-ink-750 px-5 py-4 last:border-0">
          <span className="text-[17px] text-fog-500">{k}</span>
          <span className="text-right text-xl font-semibold">{v}</span>
        </div>
      ))}
      <button type="button" onClick={onEdit} className="m-3 flex h-14 items-center justify-center gap-2 rounded-xl border border-ink-700 text-lg font-semibold">
        <Icon name="edit" className="h-5 w-5" /> Edit details
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ Terms
export function TermsBody({ terms }: { terms: NonNullable<KioskConfig['terms']> }) {
  const blocks = useMemo(() => parseTerms(terms.content), [terms.content]);
  return (
    <article className="flex flex-col gap-4 text-[17px] leading-relaxed text-fog-200">
      {terms.isDemo && <p className="rounded-xl bg-[#2A2410] p-3 text-[15px] font-semibold text-[#F2D36B]">Demonstration text — not the gym’s official terms.</p>}
      {blocks.map((b, i) =>
        b.type === 'h1' ? <h2 key={i} className="pt-2 text-xl font-bold text-fog-100">{b.text}</h2>
        : b.type === 'h2' ? <h3 key={i} className="text-lg font-semibold text-fog-100">{b.text}</h3>
        : b.type === 'clause' ? <p key={i} className="flex gap-3"><span className="w-12 flex-none font-semibold text-fog-100">{b.number}</span><span>{b.text}</span></p>
        : b.type === 'bullet' ? <p key={i} className="flex gap-3 pl-4"><span>•</span><span>{b.text}</span></p>
        : <p key={i}>{b.text}</p>,
      )}
    </article>
  );
}

export function TermsPending() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-[#2A2410] px-5 py-4 text-base font-medium text-[#F2D36B]">
      <Icon name="alert" className="h-6 w-6 flex-none" />
      Official gym terms and conditions pending configuration.
    </div>
  );
}

export function useTermsScroll() {
  const [reachedEnd, setReachedEnd] = useState(false);
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setReachedEnd(true);
  };
  const ref = (el: HTMLDivElement | null) => {
    if (el && el.scrollHeight <= el.clientHeight + 24) setReachedEnd(true);
  };
  return { reachedEnd, onScroll, ref };
}
