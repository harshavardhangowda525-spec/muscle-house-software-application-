'use client';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { formatINR } from '@/lib/money';
import { durationLabel, formatDate, todayISO, addDays, ageOn, isValidISODate } from '@/lib/dates';
import { parseTerms } from '@/lib/terms-format';
import { isValidMobile } from '@/lib/phone';
import { FIELD_LABELS, LEAD_SOURCES, type FieldKey } from '@/lib/settings-schema';
import type { PlanDTO } from '@/lib/plan';
import type { KioskConfig, Details, Guardian, EnquiryForm } from './types';
import { BigButton, H1, Icon, Screen, Segmented } from './ui';

const GENDER_OPTIONS = [{ value: 'MALE' as const, label: 'Male' }, { value: 'FEMALE' as const, label: 'Female' }];
export const genderLabel = (g: string) => (g === 'MALE' ? 'Male' : g === 'FEMALE' ? 'Female' : '—');

// ------------------------------------------------------------------ Welcome
type WelcomeAction = 'join' | 'enquiry' | 'returning';

export function WelcomeScreen({ cfg, onJoin, onEnquire, onReturning }: { cfg: KioskConfig; onJoin: () => void; onEnquire: () => void; onReturning: () => void }) {
  const b = cfg.branding;
  const words = b.welcomeHeadline.trim().split(/\s+/);
  const half = Math.ceil(words.length / 2);
  const first = words.slice(0, half).join(' ');
  const second = words.slice(half).join(' ');
  const from = cfg.plans.length ? Math.min(...cfg.plans.map((p) => p.breakdown.payableAmountPaise)) : null;
  // The green highlight sits on "Join the gym" and slides to whichever option is pressed.
  const [active, setActive] = useState<WelcomeAction>('join');
  const [going, setGoing] = useState(false);
  const pick = (id: WelcomeAction, run: () => void) => {
    if (going) return;
    setActive(id);
    setGoing(true);
    setTimeout(run, id === active ? 120 : 420);
  };
  return (
    <div className="relative flex h-[100dvh] flex-col overflow-hidden">
      <HomeSlideshow urls={b.homeImageUrls} />
      <Screen className="relative !min-h-0 flex-1 !py-8 md:!px-16">
        <svg aria-hidden="true" viewBox="0 0 900 900" className="pointer-events-none absolute -right-80 -top-40 h-[900px] w-[900px] animate-[spin_60s_linear_infinite] text-accent opacity-[0.16]">
          <circle cx="450" cy="450" r="440" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 14" />
          <circle cx="450" cy="450" r="330" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <header className="mh-rise relative flex items-center gap-4">
          {b.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.logoUrl} alt="" className="h-14 w-14 rounded-2xl object-contain" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent font-display text-[28px] font-extrabold text-ink-950 shadow-[0_0_40px_rgb(var(--accent)/.35)]">{initials(b.gymName)}</div>
          )}
          <div>
            <div className="font-display text-[28px] font-extrabold uppercase tracking-wide">{b.gymName}</div>
            {b.address && <div className="text-sm text-fog-400">{b.address}</div>}
          </div>
          {cfg.demoMode && <span className="ml-auto rounded-lg bg-[#2A2410] px-3 py-1.5 text-xs font-bold tracking-wider text-[#F2D36B]">DEMO MODE</span>}
        </header>

        <main className="relative grid flex-1 items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
          <section className="flex flex-col gap-6">
            <h1 className="mh-rise font-display text-[68px] font-extrabold uppercase leading-[0.9] [text-shadow:0_4px_30px_rgba(0,0,0,.55)] md:text-[92px] xl:text-[104px]" style={{ animationDelay: '.15s' }}>
              {first}{second && <><br /><span className="text-accent [text-shadow:0_0_40px_rgb(var(--accent)/.35)]">{second}</span></>}
            </h1>
            <p className="mh-rise max-w-[480px] text-xl leading-relaxed text-fog-200 [text-shadow:0_2px_16px_rgba(0,0,0,.6)]" style={{ animationDelay: '.25s' }}>
              {b.welcomeMessage}{from !== null ? ` Memberships from ${formatINR(from)}.` : ''}
            </p>
          </section>
          <nav aria-label="Choose an option" className="flex flex-col gap-4">
            <ActionCard id="join" active={active} title="Join the gym" sub="Pick a plan, register & pay" icon="dumbbell" onClick={() => pick('join', onJoin)} delay={0.3} />
            <ActionCard id="enquiry" active={active} title="Enquiry" sub="Not ready yet? Tell us about your requirements" icon="chat" onClick={() => pick('enquiry', onEnquire)} delay={0.4} />
            <ActionCard id="returning" active={active} title="Already enquired?" sub="Continue with your mobile number" icon="history" onClick={() => pick('returning', onReturning)} delay={0.5} />
          </nav>
        </main>
        <footer className="relative flex items-center justify-between text-[13px] text-fog-500">
          <span>Need help? Please ask at reception.</span>
          <span>Powered by Infinity Web &amp; Apps</span>
        </footer>
      </Screen>
    </div>
  );
}

/** Slow cross-fading photo backdrop (uploaded in Admin → Settings), darkened so text stays readable. */
function HomeSlideshow({ urls }: { urls: string[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (urls.length < 2) return;
    const t = setInterval(() => setI((v) => (v + 1) % urls.length), 7000);
    return () => clearInterval(t);
  }, [urls.length]);
  if (!urls.length) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <AnimatePresence>
        <motion.div key={urls[i]} className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url("${urls[i]}")` }}
          initial={{ opacity: 0, scale: 1.12 }} animate={{ opacity: 1, scale: 1.02 }} exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 1.6 }, scale: { duration: 9, ease: 'linear' } }} />
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-r from-ink-950/95 via-ink-950/75 to-ink-950/45" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-transparent to-ink-950/60" />
    </div>
  );
}

function ActionCard({ id, active, title, sub, icon, onClick, delay }: { id: WelcomeAction; active: WelcomeAction; title: string; sub: string; icon: string; onClick: () => void; delay: number }) {
  const on = active === id;
  return (
    <button type="button" data-active={on} onClick={onClick} style={{ animationDelay: `${delay}s` }}
      className={`mh-rise mh-card relative flex items-center gap-6 overflow-hidden rounded-[26px] border px-8 py-7 text-left transition-colors duration-300 ${on ? 'border-transparent text-ink-950' : 'border-ink-700 bg-ink-850/75 text-fog-100 backdrop-blur-md'}`}>
      {on && (
        <motion.span layoutId="mh-welcome-active" aria-hidden="true" transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="absolute inset-0 rounded-[26px] bg-accent shadow-[0_20px_60px_-20px_rgb(var(--accent)/.6)]">
          <span className="mh-shine-sweep" />
        </motion.span>
      )}
      <Icon name={icon} className={`relative h-11 w-11 flex-none ${on ? '' : 'text-accent'}`} stroke={2} />
      <span className="relative flex flex-1 flex-col gap-1">
        <span className={`font-display uppercase leading-none ${on ? 'text-[38px] font-extrabold' : 'text-[34px] font-bold'}`}>{title}</span>
        <span className={`text-base ${on ? 'font-semibold' : 'text-fog-400'}`}>{sub}</span>
      </span>
      <Icon name="next" className={`relative h-8 w-8 flex-none ${on ? 'mh-nudge' : 'text-fog-500'}`} stroke={2.5} />
    </button>
  );
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'G';
}

// ------------------------------------------------------------------ Plans (+ optional personal training)
export function PlansScreen({ cfg, mode, selectedId, ptId, onSelect, onTogglePt, onContinue, header, notice, error }: {
  cfg: KioskConfig; mode: 'join' | 'enquiry' | 'continue'; selectedId: string | null; ptId: string | null;
  onSelect: (p: PlanDTO) => void; onTogglePt: (p: PlanDTO) => void; onContinue: () => void; header: React.ReactNode; notice?: React.ReactNode; error?: string | null;
}) {
  const plans = cfg.plans;
  const cols = plans.length >= 4 ? 'lg:grid-cols-4' : plans.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';
  const chosen = plans.find((p) => p.id === selectedId);
  const pt = cfg.ptPlans.find((p) => p.id === ptId);
  return (
    <Screen className="!gap-5">
      {header}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          {cfg.branding.offerTitle && <div className="mh-gold font-display text-2xl font-extrabold tracking-[0.08em]">{cfg.branding.offerTitle.toUpperCase()}</div>}
          <H1 className="mh-rise">Gym membership plans</H1>
        </div>
        {cfg.demoMode && <span className="rounded-lg bg-[#2A2410] px-3 py-1.5 text-[13px] font-semibold tracking-wider text-[#F2D36B]">SAMPLE DATA</span>}
      </div>
      {notice}
      {plans.length === 0 ? (
        <div className="card flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <p className="text-2xl font-semibold">Membership plans are being updated</p>
          <p className="text-lg text-fog-500">Please ask at reception for current prices.</p>
        </div>
      ) : (
        <div className={`grid grid-cols-1 gap-4 pt-3 sm:grid-cols-2 ${cols}`}>
          {plans.map((p, i) => <PlanCard key={p.id} plan={p} index={i} selected={selectedId === p.id} onSelect={() => onSelect(p)} />)}
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
        {cfg.ptPlans[0] ? <PtCard plan={cfg.ptPlans[0]} added={ptId === cfg.ptPlans[0].id} onToggle={() => onTogglePt(cfg.ptPlans[0])} /> : <span />}
        <button type="button" onClick={onContinue}
          className={`mh-card relative flex min-h-[88px] items-center justify-center gap-3 overflow-hidden rounded-[22px] text-[22px] font-extrabold ${chosen || mode === 'enquiry' ? 'mh-glow bg-accent text-ink-950' : 'bg-ink-750 text-fog-500'}`}>
          {(chosen || mode === 'enquiry') && <span className="mh-shine-sweep" aria-hidden="true" />}
          <span className="relative">Continue</span><Icon name="next" className="relative h-7 w-7" stroke={2.6} />
        </button>
      </div>
      {error && <p role="alert" className="-mt-2 text-center text-[17px] font-semibold text-[#F59A8F]">{error}</p>}
      <p className="text-center text-xs text-fog-600">
        {cfg.branding.membershipCardNote}
        {chosen ? <> Selected: <strong className="text-fog-100">{chosen.name} {formatINR(chosen.breakdown.payableAmountPaise)}{pt ? ` + ${pt.name} ${formatINR(pt.breakdown.payableAmountPaise)}` : ''}</strong></> : null}
      </p>
    </Screen>
  );
}

function PlanCard({ plan, selected, onSelect, index }: { plan: PlanDTO; selected: boolean; onSelect: () => void; index: number }) {
  const b = plan.breakdown;
  const before = b.basePricePaise + b.registrationFeePaise + Math.round(((b.basePricePaise + b.registrationFeePaise) * plan.taxBasisPoints) / 10000);
  const items = [...plan.benefits, ...plan.facilities, ...plan.services].slice(0, 6);
  const badge = plan.isFeatured ? (plan.benefits.find((x) => /free|bag|gift/i.test(x)) ? '+ FREE GYM BAG' : 'MOST POPULAR') : null;
  return (
    <button type="button" onClick={onSelect} aria-pressed={selected} style={{ animationDelay: `${0.1 + index * 0.08}s` }}
      className={`mh-rise mh-card relative flex flex-col gap-2 rounded-3xl px-5 pb-5 pt-6 text-left ${selected ? 'mh-glow border-2 border-accent bg-gradient-to-b from-[#1E2416] to-[#15170F]' : 'border border-ink-700 bg-ink-850/90'}`}>
      {badge && <span className="mh-bob absolute -top-3.5 right-4 rounded-[10px] bg-[#E8C46A] px-2.5 py-1.5 text-xs font-extrabold tracking-wide text-[#1A1407]">{badge}</span>}
      <div className="text-sm font-bold uppercase tracking-[0.1em] text-fog-500">{durationLabel(plan.duration, plan.durationUnit)}</div>
      {b.discountPaise > 0 && (
        <div className="flex items-baseline gap-2">
          <span className="text-[15px] text-fog-600 line-through">{formatINR(before)}</span>
          <span className="rounded-md bg-[#7FA82A]/20 px-2 py-0.5 text-xs font-bold text-[#B7E35A]">SAVE {formatINR(before - b.payableAmountPaise)}</span>
        </div>
      )}
      <div className="font-display text-[54px] font-extrabold leading-[0.95]">{formatINR(b.payableAmountPaise)}<span className="text-[22px] text-fog-500">/-</span></div>
      <div className="my-1 h-px bg-ink-700" />
      <ul className="flex flex-1 flex-col gap-2">
        {items.map((x) => (
          <li key={x} className={`flex gap-2 text-sm leading-snug ${/free|bag|gift/i.test(x) ? 'font-semibold text-[#E8C46A]' : 'text-fog-200'}`}>
            <Icon name="check" className="mt-0.5 h-4 w-4 flex-none text-accent" stroke={3} />{x}
          </li>
        ))}
      </ul>
      <span className={`mt-1.5 flex h-12 items-center justify-center rounded-[14px] text-base font-bold ${selected ? 'bg-accent text-ink-950' : 'bg-ink-750 text-fog-100'}`}>{selected ? '✓ Selected' : 'Select'}</span>
    </button>
  );
}

function PtCard({ plan, added, onToggle }: { plan: PlanDTO; added: boolean; onToggle: () => void }) {
  const items = [...plan.benefits, ...plan.services].slice(0, 5);
  return (
    <button type="button" onClick={onToggle} aria-pressed={added} style={{ animationDelay: '.45s' }}
      className={`mh-rise mh-card flex flex-wrap items-center gap-6 rounded-[22px] px-6 py-4 text-left ${added ? 'border-2 border-[#E8C46A] bg-gradient-to-r from-[#241E10] to-[#17150E]' : 'border border-ink-700 bg-ink-850/90'}`}>
      <div className="flex min-w-[200px] flex-col gap-1">
        <div className="text-xs font-bold tracking-[0.12em] text-[#E8C46A]">PERSONAL TRAINING · OPTIONAL</div>
        <div className="font-display text-[28px] font-extrabold leading-none">{plan.name}</div>
        <div className="font-display text-[38px] font-extrabold leading-none">{formatINR(plan.breakdown.payableAmountPaise)}</div>
      </div>
      <div className="flex gap-5 border-x border-ink-700 px-5">
        <div className="flex flex-col"><span className="font-display text-4xl font-extrabold leading-none">{durationLabel(plan.duration, plan.durationUnit).split(' ')[0]}</span><span className="text-xs text-fog-500">{durationLabel(plan.duration, plan.durationUnit).split(' ')[1]}</span></div>
      </div>
      <div className="min-w-[200px] flex-1 text-[13px] leading-relaxed text-fog-300">{items.join(' · ') || plan.description}</div>
      <span className={`flex-none rounded-xl px-4 py-2.5 text-[15px] font-bold ${added ? 'bg-[#E8C46A] text-[#1A1407]' : 'border border-ink-600 text-fog-100'}`}>{added ? '✓ Added' : '+ Add PT'}</span>
    </button>
  );
}

// ------------------------------------------------------------------ Selected plan sidebar
export function PlanSummary({ plan, pt, onChange }: { plan: PlanDTO | null; pt?: PlanDTO | null; onChange?: () => void }) {
  if (!plan) return null;
  const b = plan.breakdown;
  const total = b.payableAmountPaise + (pt?.breakdown.payableAmountPaise ?? 0);
  return (
    <aside className="mh-rise relative flex flex-col gap-3.5 self-start overflow-hidden rounded-[28px] border border-accent/45 bg-gradient-to-br from-[#262C16] to-[#121410] p-7 shadow-[0_30px_80px_-30px_rgb(var(--accent)/.45)]">
      <div className="text-[13px] font-bold tracking-[0.12em] text-accent">SELECTED PLAN</div>
      <div className="font-display text-[42px] font-extrabold uppercase leading-[0.95]">{plan.name}</div>
      <dl className="flex flex-col gap-2 text-[15px]">
        <Row k="Duration" v={durationLabel(plan.duration, plan.durationUnit)} />
        <Row k="Membership" v={formatINR(b.basePricePaise)} />
        {b.discountPaise > 0 && <Row k="Discount" v={'− ' + formatINR(b.discountPaise)} />}
        {b.registrationFeePaise > 0 && <Row k="Registration fee" v={formatINR(b.registrationFeePaise)} />}
        {b.taxPaise > 0 && <Row k={`Tax (${plan.taxBasisPoints / 100}%)`} v={formatINR(b.taxPaise)} />}
        {pt && <Row k={pt.name} v={formatINR(pt.breakdown.payableAmountPaise)} />}
      </dl>
      <div className="h-px bg-white/10" />
      <div className="flex items-baseline justify-between">
        <span className="text-base font-semibold">Total</span>
        <span className="font-display text-[44px] font-extrabold text-accent">{formatINR(total)}</span>
      </div>
      {plan.benefits.filter((x) => /free|bag|gift/i.test(x)).map((x) => <div key={x} className="text-sm font-semibold text-[#E8C46A]">★ {x}</div>)}
      {onChange && <button type="button" onClick={onChange} className="flex h-12 items-center justify-center rounded-xl border border-white/20 text-[15px] font-bold">Change plan</button>}
    </aside>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-4"><dt className="text-fog-500">{k}</dt><dd className="text-right">{v}</dd></div>;
}

// ------------------------------------------------------------------ Enquiry form (client sketch)
export type EnquiryErrors = Partial<Record<keyof EnquiryForm, string>>;

export function validateEnquiry(f: EnquiryForm): EnquiryErrors {
  const e: EnquiryErrors = {};
  if (f.fullName.trim().length < 2) e.fullName = 'Enter your name';
  else if (!/^[\p{L}\p{M} .'-]+$/u.test(f.fullName.trim())) e.fullName = 'Use letters only';
  if (!isValidMobile(f.phone)) e.phone = 'Enter a 10-digit mobile number';
  if (!f.gender) e.gender = 'Please choose one';
  if (!f.wantsPersonalTraining) e.wantsPersonalTraining = 'Please choose yes or no';
  return e;
}

export function EnquiryFormFields({ cfg, form, setForm, errors }: { cfg: KioskConfig; form: EnquiryForm; setForm: (f: EnquiryForm) => void; errors: EnquiryErrors }) {
  const set = <K extends keyof EnquiryForm>(k: K, v: EnquiryForm[K]) => setForm({ ...form, [k]: v });
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-3.5 md:grid-cols-2">
      <KField id="enq-name" label="Name *" value={form.fullName} onChange={(v) => set('fullName', v)} error={errors.fullName} autoComplete="name" />
      <KField id="enq-phone" label="Contact number *" value={form.phone} onChange={(v) => set('phone', v.replace(/[^\d ]/g, '').slice(0, 11))} error={errors.phone} type="tel" inputMode="numeric" prefix="+91" />
      <KSelect id="enq-plan" label="Gym membership" value={form.planId} onChange={(v) => set('planId', v)}
        options={[...cfg.plans.map((p) => ({ value: p.id, label: `${p.name} · ${formatINR(p.breakdown.payableAmountPaise)}` })), { value: '', label: 'Not sure yet' }]} />
      <KSelect id="enq-src" label="How did you hear about us?" value={form.leadSource} onChange={(v) => set('leadSource', v)}
        options={[{ value: '', label: 'Choose…' }, ...LEAD_SOURCES.map((s) => ({ value: s, label: s }))]} />
      <Segmented id="enq-gender" label="Gender *" value={form.gender} options={GENDER_OPTIONS} onChange={(v) => set('gender', v)} error={errors.gender} />
      <Segmented id="enq-pt" label="Interested in personal training? *" value={form.wantsPersonalTraining} options={[{ value: 'YES', label: 'Yes' }, { value: 'NO', label: 'No' }]}
        onChange={(v) => set('wantsPersonalTraining', v)} error={errors.wantsPersonalTraining} />
      <div className="grid grid-cols-1 gap-6 md:col-span-2 md:grid-cols-[260px_1fr]">
        <div className="flex flex-col gap-2">
          <span className="text-base font-semibold">Enquiry date</span>
          <div className="flex h-16 items-center gap-2.5 rounded-[14px] border border-dashed border-ink-700 px-5 text-xl text-fog-300"><Icon name="clock" className="h-5 w-5 text-fog-500" />{formatDate(todayISO())}</div>
          <span className="text-xs text-fog-600">Filled in automatically</span>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="enq-note" className="text-base font-semibold">Any comments or requirements <span className="font-medium text-fog-600">(optional)</span></label>
          <textarea id="enq-note" rows={2} maxLength={500} value={form.comments} onChange={(e) => set('comments', e.target.value)} placeholder="e.g. weight loss, evening timings, knee injury…"
            className="h-16 resize-none rounded-[14px] border border-ink-700 bg-ink-850 px-5 py-4 text-lg text-fog-100 outline-none focus:border-2 focus:border-accent" />
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Join details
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
  if (f.gender.enabled && need('gender') && !d.gender) e.gender = 'Please choose one';
  const today = todayISO();
  if (f.dateOfBirth.enabled) {
    if (d.dateOfBirth && (!isValidISODate(d.dateOfBirth) || d.dateOfBirth >= today)) e.dateOfBirth = 'Enter a valid date of birth';
    else if (need('dateOfBirth') && !d.dateOfBirth) e.dateOfBirth = 'Date of birth is required';
  }
  if (f.address.enabled && need('address') && !d.address.trim()) e.address = 'Address is required';
  if (f.emergencyContactName.enabled && need('emergencyContactName') && !d.emergencyContactName.trim()) e.emergencyContactName = 'Name is required';
  if (f.emergencyContactPhone.enabled) {
    if (d.emergencyContactPhone && !isValidMobile(d.emergencyContactPhone)) e.emergencyContactPhone = 'Enter a 10-digit mobile number';
    else if (need('emergencyContactPhone') && !d.emergencyContactPhone) e.emergencyContactPhone = 'Mobile number is required';
  }
  if (f.emergencyContactRelation.enabled && need('emergencyContactRelation') && !d.emergencyContactRelation.trim()) e.emergencyContactRelation = 'Relationship is required';
  if (opts.requireStart) {
    if (!opts.startDate || !isValidISODate(opts.startDate)) e.startDate = 'Choose a start date';
    else if (opts.startDate < today) e.startDate = 'Start date cannot be in the past';
    else if (opts.startDate > addDays(today, 90)) e.startDate = 'Start date must be within 90 days';
  }
  if (guardianNeeded(cfg, d.dateOfBirth) === 'required') {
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

export function DetailsForm({ cfg, details, setDetails, startDate, setStartDate, guardian, setGuardian, errors }: {
  cfg: KioskConfig; details: Details; setDetails: (d: Details) => void; startDate: string; setStartDate: (s: string) => void;
  guardian: Guardian; setGuardian: (g: Guardian) => void; errors: FieldErrors;
}) {
  const f = cfg.formFields;
  const set = (k: keyof Details) => (v: string) => setDetails({ ...details, [k]: v });
  const label = (k: FieldKey) => `${FIELD_LABELS[k]}${f[k].required ? ' *' : ''}`;
  const today = todayISO();
  const g = guardianNeeded(cfg, details.dateOfBirth);
  const anyEmergency = f.emergencyContactName.enabled || f.emergencyContactPhone.enabled || f.emergencyContactRelation.enabled;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-3">
        <KField id="fullName" label="Full name *" value={details.fullName} onChange={set('fullName')} error={errors.fullName} autoComplete="name" compact />
        <KField id="phone" label="Mobile number *" value={details.phone} onChange={(v) => set('phone')(v.replace(/[^\d ]/g, '').slice(0, 11))} error={errors.phone} type="tel" inputMode="numeric" prefix="+91" compact />
        {f.email.enabled && <KField id="email" label={label('email')} optional={!f.email.required} value={details.email} onChange={set('email')} error={errors.email} type="email" inputMode="email" placeholder="name@example.com" autoComplete="email" compact />}
        {f.dateOfBirth.enabled && <KField id="dob" label={label('dateOfBirth')} optional={!f.dateOfBirth.required} value={details.dateOfBirth} onChange={set('dateOfBirth')} error={errors.dateOfBirth} type="date" max={addDays(today, -1)} min="1920-01-01" compact />}
        {f.address.enabled && <KField id="address" label={label('address')} optional={!f.address.required} value={details.address} onChange={set('address')} error={errors.address} placeholder="Area, city" autoComplete="street-address" compact />}
        {f.preferredStartDate.enabled && <KField id="start" label={label('preferredStartDate')} optional={!f.preferredStartDate.required} value={startDate} onChange={setStartDate} error={errors.startDate} type="date" min={today} max={addDays(today, 90)} compact />}
        {f.gender.enabled && <Segmented id="gender" label={label('gender')} value={details.gender} options={GENDER_OPTIONS} onChange={(v) => setDetails({ ...details, gender: v })} error={errors.gender} />}
        <div className="flex flex-col gap-1.5">
          <span className="text-[15px] font-semibold">Purchase date</span>
          <div className="flex h-14 items-center gap-2.5 rounded-[14px] border border-dashed border-ink-700 px-4 text-lg text-fog-300"><Icon name="clock" className="h-5 w-5 text-fog-500" />{formatDate(today)}</div>
          <span className="text-xs text-fog-600">Today’s date — filled in automatically</span>
        </div>
      </div>
      {anyEmergency && (
        <fieldset className="mh-rise flex flex-col gap-3 rounded-[20px] border border-ink-700 bg-ink-850/70 px-5 pb-5 pt-4" style={{ animationDelay: '.2s' }}>
          <legend className="sr-only">Emergency contact</legend>
          <div className="text-sm font-bold tracking-[0.1em] text-[#E8C46A]">EMERGENCY CONTACT</div>
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-3">
            {f.emergencyContactName.enabled && <KField id="ecName" label={'Name' + (f.emergencyContactName.required ? ' *' : '')} optional={!f.emergencyContactName.required} value={details.emergencyContactName} onChange={set('emergencyContactName')} error={errors.emergencyContactName} compact />}
            {f.emergencyContactPhone.enabled && <KField id="ecPhone" label={'Mobile number' + (f.emergencyContactPhone.required ? ' *' : '')} optional={!f.emergencyContactPhone.required} value={details.emergencyContactPhone} onChange={(v) => set('emergencyContactPhone')(v.replace(/[^\d ]/g, '').slice(0, 11))} error={errors.emergencyContactPhone} type="tel" inputMode="numeric" prefix="+91" compact />}
            {f.emergencyContactRelation.enabled && <RelationField required={f.emergencyContactRelation.required} value={details.emergencyContactRelation} onChange={set('emergencyContactRelation')} error={errors.emergencyContactRelation} />}
          </div>
        </fieldset>
      )}
      {g === 'not-allowed' && <div className="rounded-2xl bg-[#2A2410] p-5 text-lg text-[#F2D36B]">Memberships are available from age {cfg.minors.guardianRequiredUnder}. Please ask at reception.</div>}
      {g === 'too-young' && <div className="rounded-2xl bg-[#2A2410] p-5 text-lg text-[#F2D36B]">The minimum age for membership is {cfg.minors.minimumAge}. Please ask at reception.</div>}
      {g === 'required' && (
        <fieldset className="grid grid-cols-1 gap-4 rounded-2xl border border-ink-700 p-5 md:grid-cols-2">
          <legend className="px-2 text-lg font-semibold">Parent or guardian consent (required under {cfg.minors.guardianRequiredUnder})</legend>
          <KField id="gName" label="Guardian full name *" value={guardian.name} onChange={(v) => setGuardian({ ...guardian, name: v })} error={errors.guardianName} compact />
          <KField id="gPhone" label="Guardian mobile *" value={guardian.phone} onChange={(v) => setGuardian({ ...guardian, phone: v.replace(/[^\d ]/g, '').slice(0, 11) })} error={errors.guardianPhone} type="tel" inputMode="numeric" prefix="+91" compact />
          <label className="flex items-center gap-4 text-lg md:col-span-2">
            <input type="checkbox" checked={guardian.consent} onChange={(e) => setGuardian({ ...guardian, consent: e.target.checked })} className="h-8 w-8 accent-[rgb(var(--accent))]" />
            I am the parent or legal guardian and I consent to this membership.
          </label>
          {errors.guardianConsent && <span className="text-[15px] text-[#F59A8F] md:col-span-2">{errors.guardianConsent}</span>}
        </fieldset>
      )}
    </div>
  );
}

export const RELATIONSHIPS = ['Spouse', 'Parent', 'Sibling', 'Child', 'Friend'] as const;

/** Relationship picker with an "Other" option that lets the customer type their own. */
function RelationField({ value, onChange, error, required }: { value: string; onChange: (v: string) => void; error?: string; required: boolean }) {
  const known = (RELATIONSHIPS as readonly string[]).includes(value);
  const [other, setOther] = useState(!!value && !known);
  const selectValue = other ? 'Other' : value;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="ecRel" className="text-[15px] font-semibold">Relationship{required ? ' *' : ''}{!required && <span className="font-medium text-fog-600"> (optional)</span>}</label>
      <div className={`relative h-14 rounded-[14px] bg-ink-850 ${error ? 'border-2 border-[#F0786A]' : 'border border-ink-700 focus-within:border-2 focus-within:border-accent'}`}>
        <select id="ecRel" value={selectValue} onChange={(e) => {
          if (e.target.value === 'Other') { setOther(true); onChange(''); } else { setOther(false); onChange(e.target.value); }
        }} className="h-full w-full appearance-none bg-transparent pl-4 pr-12 text-lg text-fog-100 outline-none">
          <option value="" className="bg-ink-850">Choose…</option>
          {RELATIONSHIPS.map((r) => <option key={r} value={r} className="bg-ink-850">{r}</option>)}
          <option value="Other" className="bg-ink-850">Other</option>
        </select>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute right-4 top-4 h-6 w-6 text-fog-500" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </div>
      {other && (
        <input aria-label="Type the relationship" autoFocus value={value} onChange={(e) => onChange(e.target.value.slice(0, 40))} placeholder="Type the relationship, e.g. Cousin"
          className="h-12 rounded-[12px] border border-ink-700 bg-ink-850 px-4 text-lg text-fog-100 outline-none focus:border-2 focus:border-accent" />
      )}
      {error && <span className="text-sm text-[#F59A8F]">{error}</span>}
    </div>
  );
}

export function KField({ id, label, value, onChange, error, type = 'text', inputMode, placeholder, prefix, optional, autoComplete, min, max, compact }: {
  id: string; label: string; value: string; onChange: (v: string) => void; error?: string; type?: string; inputMode?: 'text' | 'numeric' | 'email' | 'tel';
  placeholder?: string; prefix?: string; optional?: boolean; autoComplete?: string; min?: string; max?: string; compact?: boolean;
}) {
  const border = error ? 'border-2 border-[#F0786A]' : 'border border-ink-700 focus-within:border-2 focus-within:border-accent focus-within:shadow-[0_0_0_4px_rgb(var(--accent)/.12)]';
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-semibold">{label}{optional && <span className="font-medium text-fog-600"> (optional)</span>}</label>
      <div className={`flex ${compact ? 'h-14' : 'h-16'} overflow-hidden rounded-[14px] bg-ink-850 transition ${border}`}>
        {prefix && <span className="flex items-center border-r border-ink-700 px-4 text-lg text-fog-500">{prefix}</span>}
        <input id={id} type={type} inputMode={inputMode} value={value} placeholder={placeholder} autoComplete={autoComplete ?? 'off'} min={min} max={max}
          onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={error ? id + '-err' : undefined}
          className={`min-w-0 flex-1 bg-transparent px-4 ${compact ? 'text-lg' : 'text-xl'} text-fog-100 outline-none`} />
      </div>
      {error && <span id={id + '-err'} className="text-sm text-[#F59A8F]">{error}</span>}
    </div>
  );
}

function KSelect({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-base font-semibold">{label}</label>
      <div className="relative h-16 rounded-[14px] border border-ink-700 bg-ink-850 focus-within:border-2 focus-within:border-accent">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-full w-full appearance-none bg-transparent pl-5 pr-12 text-xl text-fog-100 outline-none">
          {options.map((o) => <option key={o.value + o.label} value={o.value} className="bg-ink-850">{o.label}</option>)}
        </select>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute right-4 top-5 h-6 w-6 text-fog-500" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Review grids
export function ReviewGrid({ rows, onEdit }: { rows: [string, string][]; onEdit: () => void }) {
  return (
    <div className="mh-rise relative overflow-hidden rounded-3xl border border-ink-700 bg-ink-850/90" style={{ animationDelay: '.1s' }}>
      <dl className="grid grid-cols-1 md:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1 border-b border-ink-750 px-6 py-4">
            <dt className="text-sm text-fog-500">{k}</dt>
            <dd className="text-xl font-semibold">{v || '—'}</dd>
          </div>
        ))}
      </dl>
      <div className="flex justify-center p-4">
        <button type="button" onClick={onEdit} className="flex h-[52px] items-center gap-2 rounded-[14px] border border-ink-600 px-7 text-lg font-bold">
          <Icon name="edit" className="h-5 w-5" /> Edit
        </button>
      </div>
    </div>
  );
}

export function joinReviewRows(cfg: KioskConfig, d: Details, startDate: string, guardian: Guardian): [string, string][] {
  const f = cfg.formFields;
  const rows: [string, string][] = [['Full name', d.fullName], ['Mobile', '+91 ' + d.phone]];
  if (f.gender.enabled && d.gender) rows.push(['Gender', genderLabel(d.gender)]);
  rows.push(['Purchase date', formatDate(todayISO())]);
  if (f.preferredStartDate.enabled) rows.push(['Preferred start date', formatDate(startDate || todayISO())]);
  // Optional fields are listed only when filled in.
  if (f.email.enabled && d.email) rows.push(['Email', d.email]);
  if (f.dateOfBirth.enabled && d.dateOfBirth) rows.push(['Date of birth', formatDate(d.dateOfBirth)]);
  if (f.address.enabled && d.address) rows.push(['Address', d.address]);
  const ec = [d.emergencyContactName, d.emergencyContactRelation].filter(Boolean).join(' · ');
  if (ec) rows.push(['Emergency contact', ec]);
  if (d.emergencyContactPhone) rows.push(['Emergency mobile', '+91 ' + d.emergencyContactPhone]);
  if (guardianNeeded(cfg, d.dateOfBirth) === 'required') rows.push(['Guardian', `${guardian.name} · +91 ${guardian.phone}`]);
  return rows;
}

export function enquiryReviewRows(cfg: KioskConfig, f: EnquiryForm): [string, string][] {
  const plan = cfg.plans.find((p) => p.id === f.planId);
  return [
    ['Name', f.fullName], ['Contact number', '+91 ' + f.phone],
    ['Gym membership', plan ? plan.name : 'Not sure yet'], ['Heard about us via', f.leadSource],
    ['Gender', genderLabel(f.gender)], ['Personal training', f.wantsPersonalTraining === 'YES' ? 'Yes' : 'No'],
    ['Enquiry date', formatDate(todayISO())], ['Comments', f.comments],
  ];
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

