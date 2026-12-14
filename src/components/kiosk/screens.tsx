'use client';
import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { formatINR } from '@/lib/money';
import { durationLabel, formatDate, todayISO, addDays, ageOn, isValidISODate } from '@/lib/dates';
import { parseTerms } from '@/lib/terms-format';
import { isValidMobile } from '@/lib/phone';
import { FIELD_LABELS, GENDERS, type FieldKey } from '@/lib/settings-schema';
import type { PlanDTO } from '@/lib/plan';
import { isPT, type KioskConfig, type Details, type Guardian, type Gender, type Requirement } from './types';
import { WelcomeScenes } from './scenes';
import { BigButton, CountUp, Eyebrow, H1, Icon, Screen, Segmented, rise, stagger } from './ui';

const GENDER_OPTIONS = GENDERS.map((g) => ({ value: g.value as Gender, label: g.label }));

// ------------------------------------------------------------------ Shared bits
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'G';
}

function Logo({ cfg, size = 'h-14 w-14 text-[26px]' }: { cfg: KioskConfig; size?: string }) {
  const b = cfg.branding;
  // eslint-disable-next-line @next/next/no-img-element
  if (b.logoUrl) return <img src={b.logoUrl} alt="" className={`${size} rounded-[16px] object-contain`} />;
  return <div className={`flex ${size} flex-none items-center justify-center rounded-[16px] bg-accent font-display font-extrabold text-ink-950 shadow-[0_0_40px_rgb(var(--accent)/0.35)]`}>{initials(b.gymName)}</div>;
}

/** "12 MONTHS" style split for the big number on plan cards. */
function durationParts(p: PlanDTO): { n: string; unit: string } {
  const n = p.durationUnit === 'YEARS' ? p.duration * 12 : p.duration;
  const unit = p.durationUnit === 'YEARS' ? 'MONTH' : p.durationUnit.slice(0, -1);
  return { n: String(n), unit: n === 1 ? unit : unit + 'S' };
}

function perMonthText(p: PlanDTO): string {
  const pay = p.breakdown.payableAmountPaise;
  const months = p.durationUnit === 'MONTHS' ? p.duration : p.durationUnit === 'YEARS' ? p.duration * 12 : 0;
  if (months > 1) return `≈ ${formatINR(Math.round(pay / months / 100) * 100)} / month`;
  if (isPT(p) && p.sessions) return `≈ ${formatINR(Math.round(pay / p.sessions / 100) * 100)} / session`;
  return 'Billed once';
}

const wasPaise = (p: PlanDTO) => {
  const b = p.breakdown;
  return b.basePricePaise + b.registrationFeePaise + Math.round(((b.basePricePaise + b.registrationFeePaise) * p.taxBasisPoints) / 10000);
};
const isGift = (s: string) => /\b(free|complimentary|gift)\b/i.test(s);
const planItems = (p: PlanDTO) => [...p.benefits, ...p.facilities, ...p.services];

export function offerFacts(cfg: KioskConfig) {
  const members = cfg.plans.filter((p) => !isPT(p));
  const pt = cfg.plans.filter(isPT);
  const minPrice = members.length ? Math.min(...members.map((p) => p.breakdown.payableAmountPaise)) : null;
  const maxSave = Math.max(0, ...cfg.plans.map((p) => p.breakdown.discountPaise));
  return { members, pt, minPrice, maxSave };
}

function Ticker({ cfg }: { cfg: KioskConfig }) {
  const { members, pt, minPrice, maxSave } = offerFacts(cfg);
  const items = [
    maxSave > 0 ? `Save up to ${formatINR(maxSave)}` : '',
    ...members.filter((p) => p.badge).map((p) => `${p.badge.replace(/^\+\s*/, '')} on ${durationLabel(p.duration, p.durationUnit).toLowerCase()} membership`),
    minPrice ? `Memberships from ${formatINR(minPrice)}` : '',
    ...pt.map((p) => `${p.name}${p.sessions ? ` · ${p.sessions} sessions` : ''} · ${formatINR(p.breakdown.payableAmountPaise)}`),
  ].filter(Boolean).map((x) => x.toUpperCase());
  if (items.length < 2) return null;
  const row = items.flatMap((x, i) => [<span key={'t' + i}>{x}</span>, <span key={'s' + i} className="opacity-60">★</span>]);
  return (
    <div className="relative -mx-6 -mt-6 mb-1 flex h-11 items-center overflow-hidden bg-gradient-to-r from-gold-deep via-gold to-gold-deep text-gold-ink md:-mx-16 md:-mt-10" aria-hidden="true">
      <div className="ticker-track gap-10 whitespace-nowrap pl-10 font-display text-xl font-extrabold tracking-[0.08em]">
        <span className="flex gap-10">{row}</span><span className="flex gap-10">{row}</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Welcome
export function WelcomeScreen({ cfg, onJoin, onEnquire, onReturning }: { cfg: KioskConfig; onJoin: () => void; onEnquire: () => void; onReturning: () => void }) {
  const b = cfg.branding;
  const words = b.welcomeHeadline.trim().split(/\s+/);
  const last = words.pop();
  const { pt, minPrice, maxSave } = offerFacts(cfg);
  const chips = [
    minPrice ? { icon: 'dumbbell', text: `Memberships from ${formatINR(minPrice)}` } : null,
    maxSave > 0 ? { icon: 'star', text: `Save up to ${formatINR(maxSave)}` } : null,
    pt[0] ? { icon: 'whistle', text: `Personal training · ${formatINR(pt[0].breakdown.payableAmountPaise)}` } : null,
  ].filter(Boolean) as { icon: string; text: string }[];
  // The green highlight sits on "Join the gym" by default and slides to whichever option is tapped.
  const [active, setActive] = useState<'join' | 'enquiry' | 'returning'>('join');
  const leaving = useRef(false);
  const cards = [
    { key: 'join' as const, title: 'Join the gym', sub: 'Choose a plan and register in a few minutes', icon: 'dumbbell', go: onJoin },
    { key: 'enquiry' as const, title: 'Enquiry', sub: 'Not ready yet? Tell us about your requirements', icon: 'chat', go: onEnquire },
    { key: 'returning' as const, title: 'Already enquired?', sub: 'Continue with your mobile number', icon: 'history', go: onReturning },
  ];
  return (
    <Screen className="relative overflow-hidden !py-10 md:!px-16">
      <WelcomeScenes />
      <Ticker cfg={cfg} />
      <motion.svg aria-hidden="true" viewBox="0 0 760 760" className="pointer-events-none absolute -right-60 top-6 h-[820px] w-[820px] text-gold opacity-[0.14]"
        animate={{ rotate: 360 }} transition={{ duration: 120, repeat: Infinity, ease: 'linear' }}>
        {[370, 290, 210].map((r, i) => <circle key={r} cx="380" cy="380" r={r} fill="none" stroke="currentColor" strokeWidth={i === 1 ? 1 : 2} strokeDasharray={i === 1 ? '4 14' : undefined} />)}
        <circle cx="380" cy="10" r="8" fill="currentColor" />
      </motion.svg>
      <header className="relative flex items-center gap-4">
        <Logo cfg={cfg} />
        <div>
          <div className="font-display text-[28px] font-extrabold uppercase leading-none tracking-[0.06em]">{b.gymName}</div>
          {b.address && <div className="mt-1 text-sm text-fog-500">{b.address}</div>}
        </div>
        {cfg.demoMode && <span className="ml-auto rounded-lg bg-[#2A2410] px-3 py-1.5 text-xs font-bold tracking-wider text-[#F2D36B]">DEMO MODE</span>}
      </header>

      <main className="relative grid flex-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <motion.section variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-5">
          <motion.div variants={rise} className="inline-flex items-center gap-2.5 self-start rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-fog-300">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" /></span>
            Welcome — tap an option to begin
          </motion.div>
          <motion.h1 variants={rise} className="font-display text-[68px] font-extrabold uppercase leading-[0.9] md:text-[80px] xl:text-[92px]">
            {words.join(' ')} {last && <span className="lime-text">{last}</span>}
          </motion.h1>
          {b.welcomeMessage && <motion.p variants={rise} className="max-w-[500px] text-xl leading-relaxed text-fog-400">{b.welcomeMessage}</motion.p>}
          {chips.length > 0 && (
            <motion.div variants={rise} className="flex flex-wrap gap-2.5">
              {chips.map((c) => (
                <span key={c.text} className="glass inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[15px] font-semibold text-fog-200"><Icon name={c.icon} className="h-[18px] w-[18px] text-gold" />{c.text}</span>
              ))}
            </motion.div>
          )}
        </motion.section>
        <motion.nav variants={stagger} initial="hidden" animate="show" aria-label="Choose an option" className="flex flex-col gap-4">
          {cards.map((c) => (
            <ActionCard key={c.key} title={c.title} sub={c.sub} icon={c.icon} big={c.key === 'join'} active={active === c.key}
              onClick={() => {
                if (leaving.current) return;
                leaving.current = true;
                setActive(c.key);
                // Let the green highlight glide onto the tapped card before the next screen opens.
                setTimeout(c.go, c.key === active ? 120 : 420);
              }} />
          ))}
        </motion.nav>
      </main>
      <footer className="relative flex items-center justify-between text-[13px] text-fog-600">
        <span>Need help? Please ask at reception{b.contactPhone ? ` · ${b.contactPhone}` : ''}.</span>
        <span>Powered by Infinity Web &amp; Apps</span>
      </footer>
    </Screen>
  );
}

function ActionCard({ title, sub, icon, onClick, active, big }: { title: string; sub: string; icon: string; onClick: () => void; active: boolean; big?: boolean }) {
  return (
    <motion.button type="button" onClick={onClick} variants={rise} whileTap={{ scale: 0.97 }} whileHover={{ x: 4 }} aria-current={active ? 'true' : undefined}
      className={`group relative flex items-center gap-6 overflow-hidden rounded-[28px] px-8 py-7 text-left transition-colors duration-300 ${active ? 'text-ink-950' : 'glass text-fog-100'}`}>
      {active && (
        <motion.span layoutId="welcome-highlight" transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="pulse-ring absolute inset-0 overflow-hidden rounded-[28px] bg-accent shadow-[0_24px_60px_-24px_rgb(var(--accent)/0.8)]">
          <span className="sheen block h-full w-full" />
        </motion.span>
      )}
      <span className={`relative flex h-16 w-16 flex-none items-center justify-center rounded-2xl transition-colors duration-300 ${active ? 'bg-ink-950/10' : 'bg-accent/10 text-accent'}`}><Icon name={icon} className="h-9 w-9" stroke={2} /></span>
      <span className="relative flex flex-1 flex-col gap-1">
        <span className={`font-display uppercase leading-none ${big ? 'text-[42px] font-extrabold' : 'text-[34px] font-bold'}`}>{title}</span>
        <span className={`text-base transition-colors duration-300 ${active ? 'font-medium' : 'text-fog-500'}`}>{sub}</span>
      </span>
      <Icon name="next" className={`relative h-8 w-8 flex-none transition-transform group-active:translate-x-1 ${active ? '' : 'text-fog-500'}`} stroke={2.5} />
    </motion.button>
  );
}

// ------------------------------------------------------------------ Plans (Gym membership plans + Personal training)
export function PlansScreen({ cfg, mode, selectedId, ptId = null, ptInterested, onSelect, onSelectPT, onTogglePT, onContinue, header, notice }: {
  cfg: KioskConfig; mode: 'join' | 'enquiry' | 'continue'; selectedId: string | null; ptId?: string | null; ptInterested: boolean;
  onSelect: (p: PlanDTO | null) => void; onSelectPT?: (p: PlanDTO | null) => void; onTogglePT: () => void; onContinue: () => void; header: React.ReactNode; notice?: React.ReactNode;
}) {
  const { members, pt } = offerFacts(cfg);
  const enquiry = mode === 'enquiry';
  const selected = cfg.plans.find((p) => p.id === selectedId) ?? null;
  const selectedPT = cfg.plans.find((p) => p.id === ptId) ?? null;
  // Joining: one gym membership and/or a personal-training package, paid together.
  const chosen = [selected, selectedPT].filter(Boolean) as PlanDTO[];
  const total = chosen.reduce((n, p) => n + p.breakdown.payableAmountPaise, 0);
  const cols = members.length >= 4 ? 'lg:grid-cols-4' : members.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-2';
  const summary = enquiry
    ? [selected ? `${selected.name} · ${formatINR(selected.breakdown.payableAmountPaise)}` : 'No plan chosen yet', ptInterested ? 'Personal training' : ''].filter(Boolean).join('  +  ')
    : chosen.length ? `${chosen.map((p) => p.name).join('  +  ')} · ${formatINR(total)}` : 'Tap a plan or package to select it';
  return (
    <Screen className="!pb-0">
      {header}
      <div className="flex flex-col items-center gap-2 text-center">
        {cfg.branding.promoTitle ? (
          <>
            <motion.h1 initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }} className="gold-text font-display text-[56px] font-extrabold uppercase leading-none tracking-[0.04em] md:text-[68px]">{cfg.branding.promoTitle}</motion.h1>
            {cfg.branding.promoTagline && <p className="text-lg text-fog-300">{cfg.branding.promoTagline}</p>}
          </>
        ) : <H1>{enquiry ? 'Which plan interests you?' : 'Choose your plan'}</H1>}
        <p className="text-[15px] text-fog-500">{enquiry ? 'Tap the plans you are interested in, then continue — you can also skip this.' : pt.length ? 'Choose a gym membership, a personal training package, or both — then continue.' : 'Tap a plan to select it, then continue.'} {cfg.branding.membershipCardNote}</p>
      </div>
      {notice}
      {cfg.demoMode && <div className="self-center rounded-lg bg-[#2A2410] px-3 py-1.5 text-[13px] font-semibold tracking-wider text-[#F2D36B]">SAMPLE PRICES</div>}
      {cfg.plans.length === 0 ? (
        <div className="glass flex flex-1 flex-col items-center justify-center gap-3 rounded-3xl p-10 text-center">
          <p className="text-2xl font-semibold">Membership plans are being updated</p>
          <p className="text-lg text-fog-500">Please ask at reception for current prices.</p>
        </div>
      ) : (
        <>
          {members.length > 0 && (
            <section className="flex flex-col gap-4">
              <SectionTitle icon="dumbbell" title="Gym membership plans" />
              <motion.div variants={stagger} initial="hidden" animate="show" className={`grid grid-cols-1 gap-5 pt-4 sm:grid-cols-2 ${cols}`}>
                {members.map((p) => <MembershipCard key={p.id} plan={p} selected={selectedId === p.id} onSelect={() => onSelect(selectedId === p.id ? null : p)} />)}
              </motion.div>
            </section>
          )}
          {pt.length > 0 && (
            <section className="flex flex-col gap-4 pt-2">
              <SectionTitle icon="whistle" title="Personal training" note={enquiry ? 'Tap if you would like personal training' : 'Add it to a gym membership, or take it on its own (includes gym access for the package period)'} />
              <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-4">
                {pt.map((p) => (
                  <PTCard key={p.id} plan={p} selected={enquiry ? ptInterested : ptId === p.id} enquiry={enquiry} withMembership={!!selected}
                    onSelect={() => (enquiry ? onTogglePT() : onSelectPT?.(ptId === p.id ? null : p))} />
                ))}
              </motion.div>
            </section>
          )}
        </>
      )}
      {/* Sticky action bar */}
      <div className="sticky bottom-0 z-10 -mx-6 mt-auto border-t border-white/10 bg-ink-950/80 px-6 py-4 backdrop-blur-xl md:-mx-12 md:px-12">
        <div className="flex items-center justify-between gap-6">
          <div className="flex min-w-0 flex-col">
            <Eyebrow>{enquiry ? 'Your interest' : chosen.length > 1 ? 'Selected · total' : 'Selected'}</Eyebrow>
            <AnimatePresence mode="wait">
              <motion.span key={summary} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="truncate text-xl font-semibold">{summary}</motion.span>
            </AnimatePresence>
          </div>
          <BigButton onClick={onContinue} disabled={!enquiry && !chosen.length} className="flex-none">
            {enquiry && !selected && !ptInterested ? 'Skip & continue' : 'Continue'} <Icon name="next" className="h-[22px] w-[22px]" stroke={2.5} />
          </BigButton>
        </div>
      </div>
    </Screen>
  );
}

function SectionTitle({ icon, title, note }: { icon: string; title: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent"><Icon name={icon} className="h-6 w-6" /></span>
        <h2 className="font-display text-[34px] font-extrabold uppercase leading-none tracking-[0.02em]">{title}</h2>
      </div>
      {note && <span className="text-[15px] text-fog-500">{note}</span>}
    </div>
  );
}

function SelectedTick({ on, gold }: { on: boolean; gold?: boolean }) {
  return (
    <AnimatePresence>
      {on && (
        <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
          className={`absolute right-4 top-4 z-[2] flex h-9 w-9 items-center justify-center rounded-full ${gold ? 'bg-gold text-gold-ink' : 'bg-accent text-ink-950'} shadow-lg`}>
          <Icon name="check" className="h-5 w-5" stroke={3.2} />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

function MembershipCard({ plan, selected, onSelect }: { plan: PlanDTO; selected: boolean; onSelect: () => void }) {
  const b = plan.breakdown;
  const gold = plan.isFeatured;
  const d = durationParts(plan);
  return (
    <motion.button type="button" variants={rise} onClick={onSelect} aria-pressed={selected} whileTap={{ scale: 0.97 }}
      animate={{ y: selected ? -10 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      className={`relative flex flex-col items-center gap-2 rounded-[30px] px-6 pb-6 pt-8 text-center transition-shadow
        ${gold ? 'ring-gold bg-[linear-gradient(165deg,#2C2412,#121110_72%)]' : 'glass'}
        ${selected ? (gold ? 'shadow-[0_30px_70px_-24px_rgba(232,196,106,.75)]' : 'ring-lime shadow-[0_30px_70px_-24px_rgb(var(--accent)/0.6)]') : ''}`}>
      {plan.badge && (
        <motion.span animate={{ y: [0, -5, 0], rotate: [-3, 2, -3] }} transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
          className={`absolute -top-4 left-1/2 z-[2] whitespace-nowrap rounded-xl px-4 py-1.5 text-[13px] font-extrabold uppercase tracking-[0.06em] shadow-lg ${gold ? 'bg-gold text-gold-ink' : 'bg-accent text-ink-950'}`}
          style={{ x: '-50%' }}>{plan.badge}</motion.span>
      )}
      <SelectedTick on={selected} gold={gold} />
      <div className="font-display text-[68px] font-extrabold leading-[0.85]">{d.n}</div>
      <div className="text-[15px] font-bold tracking-[0.2em] text-fog-500">{d.unit}</div>
      <div className="my-1.5 h-px w-full bg-white/10" />
      {b.discountPaise > 0 && <div className="text-lg text-fog-600 line-through">{formatINR(wasPaise(plan))}</div>}
      <div className={`font-display text-[54px] font-extrabold leading-[0.95] ${gold ? 'gold-text' : ''}`}>
        <CountUp paise={b.payableAmountPaise} /><span className="text-[0.4em] text-fog-500">/-</span>
      </div>
      {b.discountPaise > 0 && <span className="rounded-lg bg-[#7FA82A]/20 px-3 py-1 text-sm font-extrabold uppercase tracking-wide text-[#B7E35A]">Save {formatINR(b.discountPaise)}</span>}
      <ul className="mt-2 flex w-full flex-1 flex-col gap-2.5 text-left">
        {planItems(plan).map((x) => (
          <li key={x} className={`flex gap-2.5 text-[15px] leading-snug ${isGift(x) ? 'font-bold text-gold' : 'text-fog-200'}`}>
            <Icon name={isGift(x) ? 'star' : 'check'} className={`mt-0.5 h-[18px] w-[18px] flex-none ${isGift(x) ? 'text-gold' : 'text-accent'}`} stroke={3} />{x}
          </li>
        ))}
      </ul>
      <div className="mt-2 text-sm text-fog-500">{perMonthText(plan)}</div>
      <span className={`mt-2 flex h-12 w-full items-center justify-center rounded-2xl text-[17px] font-bold transition-colors ${selected ? (gold ? 'bg-gold text-gold-ink' : 'bg-accent text-ink-950') : 'bg-white/[0.06] text-fog-100'}`}>
        {selected ? 'Selected' : 'Select'}
      </span>
    </motion.button>
  );
}

function PTCard({ plan, selected, enquiry, withMembership, onSelect }: { plan: PlanDTO; selected: boolean; enquiry: boolean; withMembership?: boolean; onSelect: () => void }) {
  const [open, setOpen] = useState(false);
  const b = plan.breakdown;
  const stats = [
    plan.sessions ? { k: 'PT sessions', v: String(plan.sessions) } : null,
    { k: 'Validity', v: durationLabel(plan.duration, plan.durationUnit) },
    plan.description ? { k: 'Frequency', v: plan.description } : null,
  ].filter(Boolean) as { k: string; v: string }[];
  return (
    <motion.div variants={rise} className={`glass relative grid gap-6 overflow-hidden rounded-[30px] p-7 lg:grid-cols-[1.05fr_1.3fr_auto] ${selected ? 'ring-lime shadow-[0_30px_70px_-24px_rgb(var(--accent)/0.55)]' : ''}`}>
      <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
      <SelectedTick on={selected} />
      <div className="relative flex flex-col gap-3">
        <Eyebrow className="!text-accent">Personal training package</Eyebrow>
        <div className="font-display text-[40px] font-extrabold uppercase leading-none">{plan.name}</div>
        <div className="flex flex-wrap gap-2.5">
          {stats.map((s) => (
            <div key={s.k} className="rounded-2xl border border-white/10 bg-black/25 px-4 py-2.5">
              <div className="font-display text-[28px] font-extrabold leading-none">{s.v}</div>
              <div className="mt-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-fog-500">{s.k}</div>
            </div>
          ))}
        </div>
        <div className="mt-1 flex items-baseline gap-3">
          <span className="font-display text-[56px] font-extrabold leading-none lime-text"><CountUp paise={b.payableAmountPaise} /></span>
          {b.discountPaise > 0 && <span className="text-lg text-fog-600 line-through">{formatINR(wasPaise(plan))}</span>}
        </div>
        <div className="text-sm text-fog-500">{perMonthText(plan)}</div>
      </div>
      <ul className="relative grid content-start gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {planItems(plan).map((x) => (
          <li key={x} className="flex gap-2.5 text-[15px] leading-snug text-fog-200"><Icon name="check" className="mt-0.5 h-[18px] w-[18px] flex-none text-accent" stroke={3} />{x}</li>
        ))}
      </ul>
      <div className="relative flex flex-col justify-between gap-3 lg:w-[230px]">
        <motion.button type="button" onClick={onSelect} aria-pressed={selected} whileTap={{ scale: 0.96 }}
          className={`flex h-[64px] items-center justify-center gap-2 rounded-2xl text-lg font-bold ${selected ? 'bg-accent text-ink-950' : 'sheen bg-white/[0.08] text-fog-100'}`}>
          {selected ? <><Icon name="check" className="h-5 w-5" stroke={3} /> {enquiry ? 'Interested' : withMembership ? 'Added' : 'Selected'}</> : enquiry ? 'I’m interested' : withMembership ? '+ Add to membership' : 'Select package'}
        </motion.button>
        {plan.conditions.length > 0 && (
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/10 text-[15px] font-semibold text-fog-300">
            <Icon name="doc" className="h-5 w-5" /> {open ? 'Hide package terms' : 'Package terms'}
          </button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35 }}
            className="relative col-span-full grid list-decimal gap-x-10 gap-y-1.5 overflow-hidden pl-6 text-[15px] leading-relaxed text-fog-300 md:grid-cols-2">
            {plan.conditions.map((c) => <li key={c}>{c}</li>)}
          </motion.ol>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ------------------------------------------------------------------ Selected plan card (review)
export function PlanSummary({ plans, onChange }: { plans: PlanDTO[]; onChange?: () => void }) {
  if (!plans.length) return null;
  const gold = plans.some((p) => p.isFeatured);
  const total = plans.reduce((n, p) => n + p.breakdown.payableAmountPaise, 0);
  return (
    <motion.aside initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5 }}
      className={`relative flex flex-col gap-4 self-start overflow-hidden rounded-[28px] p-7 ${gold ? 'ring-gold bg-[linear-gradient(165deg,#2C2412,#121110_72%)]' : 'glass ring-lime'}`}>
      <Eyebrow>{plans.length > 1 ? 'Your plan + package' : `Selected ${isPT(plans[0]) ? 'package' : 'plan'}`}</Eyebrow>
      {plans.map((plan, i) => {
        const b = plan.breakdown;
        return (
          <div key={plan.id} className={`flex flex-col gap-3 ${i ? 'border-t border-white/10 pt-4' : ''}`}>
            <div className="font-display text-[38px] font-extrabold uppercase leading-none">{i > 0 && <span className="text-accent">+ </span>}{plan.name}</div>
            {plan.badge && <span className="self-start rounded-lg bg-gold px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-gold-ink">{plan.badge}</span>}
            <dl className="flex flex-col gap-2.5 text-[15px]">
              <Row k={isPT(plan) ? 'Validity' : 'Duration'} v={durationLabel(plan.duration, plan.durationUnit)} />
              {isPT(plan) && plan.sessions ? <Row k="PT sessions" v={String(plan.sessions)} /> : null}
              <Row k="Price" v={formatINR(b.basePricePaise)} />
              {b.discountPaise > 0 && <Row k="Offer discount" v={'− ' + formatINR(b.discountPaise)} accent />}
              {b.registrationFeePaise > 0 && <Row k="Registration fee" v={formatINR(b.registrationFeePaise)} />}
              {b.taxPaise > 0 && <Row k={`Tax (${plan.taxBasisPoints / 100}%)`} v={formatINR(b.taxPaise)} />}
              {plans.length > 1 && <Row k="Subtotal" v={formatINR(b.payableAmountPaise)} />}
            </dl>
          </div>
        );
      })}
      <div className="h-px bg-white/10" />
      <div className="flex items-baseline justify-between">
        <span className="text-base font-semibold">Total payable</span>
        <span className={`font-display text-[46px] font-extrabold leading-none ${gold ? 'gold-text' : 'text-accent'}`}><CountUp paise={total} /></span>
      </div>
      {onChange && <button type="button" onClick={onChange} className="flex h-12 items-center justify-center rounded-xl border border-white/10 text-[15px] font-semibold">Change plan</button>}
    </motion.aside>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return <div className="flex justify-between gap-4"><dt className="text-fog-500">{k}</dt><dd className={`text-right ${accent ? 'font-semibold text-[#B7E35A]' : ''}`}>{v}</dd></div>;
}

// ------------------------------------------------------------------ Validation
export type FieldErrors = Partial<Record<keyof Details | keyof Requirement | 'guardianName' | 'guardianPhone' | 'guardianConsent' | 'startDate', string>>;

function validateName(n: string) {
  if (n.trim().length < 2) return 'Enter your full name';
  if (!/^[\p{L}\p{M} .'-]+$/u.test(n.trim())) return 'Use letters only';
  return null;
}

export function validateDetails(cfg: KioskConfig, d: Details, opts: { startDate?: string; requireStart: boolean; guardian: Guardian }): FieldErrors {
  const e: FieldErrors = {};
  const f = cfg.formFields;
  const need = (k: FieldKey) => f[k].enabled && f[k].required;
  const nameErr = validateName(d.fullName);
  if (nameErr) e.fullName = nameErr;
  if (!isValidMobile(d.phone)) e.phone = 'Enter a 10-digit mobile number';
  if (need('gender') && !d.gender) e.gender = 'Choose male or female';
  if (f.email.enabled) {
    if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = 'Enter a valid email address';
    else if (need('email') && !d.email.trim()) e.email = 'Email is required';
  }
  const today = todayISO();
  if (f.dateOfBirth.enabled) {
    if (d.dateOfBirth && (!isValidISODate(d.dateOfBirth) || d.dateOfBirth >= today)) e.dateOfBirth = 'Enter a valid date of birth';
    else if (need('dateOfBirth') && !d.dateOfBirth) e.dateOfBirth = 'Date of birth is required';
  }
  if (need('address') && !d.address.trim()) e.address = 'Address is required';
  if (need('emergencyContactName') && !d.emergencyContactName.trim()) e.emergencyContactName = 'Emergency contact name is required';
  if (f.emergencyContactPhone.enabled) {
    if (d.emergencyContactPhone && !isValidMobile(d.emergencyContactPhone)) e.emergencyContactPhone = 'Enter a 10-digit mobile number';
    else if (need('emergencyContactPhone') && !d.emergencyContactPhone) e.emergencyContactPhone = 'Emergency contact number is required';
  }
  if (need('emergencyContactRelation') && !d.emergencyContactRelation.trim()) e.emergencyContactRelation = 'Relationship is required';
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

export function validateRequirement(d: Details, r: Requirement): FieldErrors {
  const e: FieldErrors = {};
  const nameErr = validateName(d.fullName);
  if (nameErr) e.fullName = nameErr;
  if (!isValidMobile(d.phone)) e.phone = 'Enter a 10-digit mobile number';
  if (!d.gender) e.gender = 'Choose male or female';
  if (!r.wantsPT) e.wantsPT = 'Please choose yes or no';
  if (r.comments.length > 500) e.comments = 'Please keep this under 500 characters';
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

// ------------------------------------------------------------------ Form controls
const digits11 = (v: string) => v.replace(/[^\d ]/g, '').slice(0, 11);

function FieldShell({ id, label, required, optional, error, children, className = '' }: { id: string; label: string; required?: boolean; optional?: boolean; error?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="text-base font-semibold">{label}{required && <span className="text-accent"> *</span>}{optional && <span className="font-medium text-fog-600"> (optional)</span>}</label>
      {children}
      <AnimatePresence>{error && <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} id={id + '-err'} className="text-[15px] text-[#F59A8F]">{error}</motion.span>}</AnimatePresence>
    </div>
  );
}

function KField({ id, label, value, onChange, error, type = 'text', inputMode, placeholder, prefix, required, optional, autoComplete, min, max, readOnly, className }: {
  id: string; label: string; value: string; onChange?: (v: string) => void; error?: string; type?: string; inputMode?: 'text' | 'numeric' | 'email' | 'tel';
  placeholder?: string; prefix?: string; required?: boolean; optional?: boolean; autoComplete?: string; min?: string; max?: string; readOnly?: boolean; className?: string;
}) {
  const border = error ? 'border-2 border-[#F0786A]' : 'border border-white/10 focus-within:border-accent focus-within:shadow-[0_0_0_4px_rgb(var(--accent)/0.15)]';
  return (
    <FieldShell id={id} label={label} required={required} optional={optional} error={error} className={className}>
      <div className={`flex h-16 overflow-hidden rounded-[14px] bg-black/30 transition-shadow ${border} ${readOnly ? 'opacity-80' : ''}`}>
        {prefix && <span className="flex items-center border-r border-white/10 px-4 text-xl text-fog-500">{prefix}</span>}
        <input id={id} type={type} inputMode={inputMode} value={value} placeholder={placeholder} autoComplete={autoComplete ?? 'off'} min={min} max={max} readOnly={readOnly}
          onChange={(e) => onChange?.(e.target.value)} aria-invalid={!!error} aria-describedby={error ? id + '-err' : undefined}
          className="min-w-0 flex-1 bg-transparent px-5 text-xl text-fog-100 outline-none" />
        {readOnly && <span className="flex items-center px-4 text-fog-600"><Icon name="lock" className="h-5 w-5" /></span>}
      </div>
    </FieldShell>
  );
}

function KSelect({ id, label, value, onChange, options, placeholder, error, required }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder: string; error?: string; required?: boolean }) {
  return (
    <FieldShell id={id} label={label} required={required} error={error}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error}
        className={`kselect h-16 w-full rounded-[14px] bg-black/30 px-5 text-xl outline-none ${value ? 'text-fog-100' : 'text-fog-600'} ${error ? 'border-2 border-[#F0786A]' : 'border border-white/10 focus:border-accent'}`}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldShell>
  );
}

function Panel({ title, icon, children, delay = 0 }: { title: string; icon: string; children: React.ReactNode; delay?: number }) {
  return (
    <motion.fieldset initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay, ease: [0.2, 0.8, 0.2, 1] }}
      className="glass grid grid-cols-1 gap-x-6 gap-y-5 rounded-[28px] p-7 md:grid-cols-2">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-center gap-3 md:col-span-2">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/10 text-accent"><Icon name={icon} className="h-[22px] w-[22px]" /></span>
        <span className="font-display text-[26px] font-extrabold uppercase tracking-[0.03em]">{title}</span>
      </div>
      {children}
    </motion.fieldset>
  );
}

// ------------------------------------------------------------------ Join step 1: personal details
const RELATIONS = ['Father', 'Mother', 'Spouse', 'Brother', 'Sister', 'Friend', 'Other'];

export function DetailsForm({ cfg, details, setDetails, startDate, setStartDate, guardian, setGuardian, errors }: {
  cfg: KioskConfig; details: Details; setDetails: (d: Details) => void; startDate: string; setStartDate: (s: string) => void;
  guardian: Guardian; setGuardian: (g: Guardian) => void; errors: FieldErrors;
}) {
  const f = cfg.formFields;
  const set = (k: keyof Details) => (v: string) => setDetails({ ...details, [k]: v });
  const req = (k: FieldKey) => f[k].required;
  const today = todayISO();
  const g = guardianNeeded(cfg, details.dateOfBirth);
  const emergency = f.emergencyContactName.enabled || f.emergencyContactPhone.enabled || f.emergencyContactRelation.enabled;
  return (
    <div className="flex flex-col gap-5">
      <Panel title="Personal details" icon="user">
        <KField id="fullName" label="Full name" required value={details.fullName} onChange={set('fullName')} error={errors.fullName} autoComplete="name" />
        <KField id="phone" label="Mobile number" required value={details.phone} onChange={(v) => set('phone')(digits11(v))} error={errors.phone} type="tel" inputMode="numeric" prefix="+91" autoComplete="tel-national" />
        {f.email.enabled && <KField id="email" label={FIELD_LABELS.email} required={req('email')} optional={!req('email')} value={details.email} onChange={set('email')} error={errors.email} type="email" inputMode="email" placeholder="name@example.com" autoComplete="email" />}
        {f.gender.enabled && (
          <FieldShell id="gender" label="Gender" required={req('gender')} optional={!req('gender')} error={errors.gender}>
            <Segmented id="gender" value={details.gender} options={GENDER_OPTIONS} onChange={(v) => setDetails({ ...details, gender: v })} invalid={!!errors.gender} />
          </FieldShell>
        )}
        <KField id="purchaseDate" label="Purchase date" value={formatDate(today)} readOnly />
        {f.dateOfBirth.enabled && <KField id="dob" label={FIELD_LABELS.dateOfBirth} required={req('dateOfBirth')} optional={!req('dateOfBirth')} value={details.dateOfBirth} onChange={set('dateOfBirth')} error={errors.dateOfBirth} type="date" max={addDays(today, -1)} min="1920-01-01" />}
        {f.preferredStartDate.enabled && <KField id="start" label={FIELD_LABELS.preferredStartDate} required={req('preferredStartDate')} optional={!req('preferredStartDate')} value={startDate} onChange={setStartDate} error={errors.startDate} type="date" min={today} max={addDays(today, 90)} />}
        {f.address.enabled && <KField id="address" className="md:col-span-2" label={FIELD_LABELS.address} required={req('address')} optional={!req('address')} value={details.address} onChange={set('address')} error={errors.address} autoComplete="street-address" />}
      </Panel>
      {emergency && (
        <Panel title="Emergency contact" icon="users" delay={0.08}>
          {f.emergencyContactName.enabled && <KField id="ecName" label="Name" required={req('emergencyContactName')} optional={!req('emergencyContactName')} value={details.emergencyContactName} onChange={set('emergencyContactName')} error={errors.emergencyContactName} />}
          {f.emergencyContactPhone.enabled && <KField id="ecPhone" label="Mobile number" required={req('emergencyContactPhone')} optional={!req('emergencyContactPhone')} value={details.emergencyContactPhone} onChange={(v) => set('emergencyContactPhone')(digits11(v))} error={errors.emergencyContactPhone} type="tel" inputMode="numeric" prefix="+91" />}
          {f.emergencyContactRelation.enabled && (
            <div className="flex flex-col gap-3 md:col-span-2">
              <KField id="ecRel" label="Relationship" required={req('emergencyContactRelation')} optional={!req('emergencyContactRelation')} value={details.emergencyContactRelation} onChange={(v) => set('emergencyContactRelation')(v.slice(0, 40))} error={errors.emergencyContactRelation} placeholder="e.g. Father" />
              <div className="flex flex-wrap gap-2">
                {RELATIONS.map((r) => (
                  <motion.button key={r} type="button" whileTap={{ scale: 0.94 }} onClick={() => set('emergencyContactRelation')(r)}
                    className={`h-11 rounded-full px-5 text-[15px] font-semibold ${details.emergencyContactRelation === r ? 'bg-accent text-ink-950' : 'border border-white/10 bg-white/[0.04] text-fog-300'}`}>{r}</motion.button>
                ))}
              </div>
            </div>
          )}
        </Panel>
      )}
      {g === 'not-allowed' && <div className="rounded-2xl bg-[#2A2410] p-5 text-lg text-[#F2D36B]">Memberships are available from age {cfg.minors.guardianRequiredUnder}. Please ask at reception.</div>}
      {g === 'too-young' && <div className="rounded-2xl bg-[#2A2410] p-5 text-lg text-[#F2D36B]">The minimum age for membership is {cfg.minors.minimumAge}. Please ask at reception.</div>}
      {g === 'required' && (
        <Panel title={`Parent or guardian consent (under ${cfg.minors.guardianRequiredUnder})`} icon="shield">
          <KField id="gName" label="Guardian full name" required value={guardian.name} onChange={(v) => setGuardian({ ...guardian, name: v })} error={errors.guardianName} />
          <KField id="gPhone" label="Guardian mobile" required value={guardian.phone} onChange={(v) => setGuardian({ ...guardian, phone: digits11(v) })} error={errors.guardianPhone} type="tel" inputMode="numeric" prefix="+91" />
          <label className="flex items-center gap-4 text-lg md:col-span-2">
            <input type="checkbox" checked={guardian.consent} onChange={(e) => setGuardian({ ...guardian, consent: e.target.checked })} className="h-8 w-8 accent-[rgb(var(--accent))]" />
            I am the parent or legal guardian and I consent to this membership.
          </label>
          {errors.guardianConsent && <span className="text-[15px] text-[#F59A8F] md:col-span-2">{errors.guardianConsent}</span>}
        </Panel>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Enquiry step 1: tell us about your requirement
export function RequirementForm({ cfg, details, setDetails, req, setReq, errors }: {
  cfg: KioskConfig; details: Details; setDetails: (d: Details) => void; req: Requirement; setReq: (r: Requirement) => void; errors: FieldErrors;
}) {
  const members = cfg.plans.filter((p) => !isPT(p));
  return (
    <Panel title="Your requirement" icon="chat">
      <KField id="rq-name" label="Name" required value={details.fullName} onChange={(v) => setDetails({ ...details, fullName: v })} error={errors.fullName} autoComplete="name" />
      <KField id="rq-phone" label="Contact number" required value={details.phone} onChange={(v) => setDetails({ ...details, phone: digits11(v) })} error={errors.phone} type="tel" inputMode="numeric" prefix="+91" autoComplete="tel-national" />
      <KSelect id="rq-plan" label="Gym membership" value={req.planId} onChange={(v) => setReq({ ...req, planId: v })} placeholder="Not decided yet"
        options={members.map((p) => ({ value: p.id, label: p.name }))} />
      <KSelect id="rq-source" label="How did you hear about us?" value={req.leadSource} onChange={(v) => setReq({ ...req, leadSource: v })} placeholder="Choose one"
        options={cfg.leadSources.map((s) => ({ value: s, label: s }))} />
      <KField id="rq-date" label="Enquiry date" value={formatDate(todayISO())} readOnly />
      <FieldShell id="rq-gender" label="Gender" required error={errors.gender}>
        <Segmented id="rq-gender" value={details.gender} options={GENDER_OPTIONS} onChange={(v) => setDetails({ ...details, gender: v })} invalid={!!errors.gender} />
      </FieldShell>
      <FieldShell id="rq-pt" label="Personal training" required error={errors.wantsPT}>
        <Segmented id="rq-pt" value={req.wantsPT} options={[{ value: 'yes', label: 'Yes', icon: 'whistle' }, { value: 'no', label: 'No' }]} onChange={(v) => setReq({ ...req, wantsPT: v })} invalid={!!errors.wantsPT} />
      </FieldShell>
      <FieldShell id="rq-comments" label="Any comments or requirements" optional error={errors.comments} className="md:col-span-2">
        <textarea id="rq-comments" value={req.comments} onChange={(e) => setReq({ ...req, comments: e.target.value.slice(0, 500) })} rows={2}
          placeholder="e.g. weight loss, evening timings, an injury we should know about"
          className="min-h-[88px] w-full resize-none rounded-[14px] border border-white/10 bg-black/30 px-5 py-4 text-xl text-fog-100 outline-none focus:border-accent" />
        <span className="self-end text-xs text-fog-600">{req.comments.length}/500</span>
      </FieldShell>
    </Panel>
  );
}

// ------------------------------------------------------------------ Enquiry: price list pop-up (lowest price first)
/** All active plans and packages in one column, cheapest at the top. Tapping one picks it on the form. */
export function PriceListModal({ cfg, selectedPlanId, wantsPT, onPick, onClose }: {
  cfg: KioskConfig; selectedPlanId: string; wantsPT: boolean; onPick: (p: PlanDTO) => void; onClose: () => void;
}) {
  const rows = [...cfg.plans].sort((a, b) => a.breakdown.payableAmountPaise - b.breakdown.payableAmountPaise || (isPT(a) ? 1 : 0) - (isPT(b) ? 1 : 0) || a.displayOrder - b.displayOrder);
  // Rendered on <body>: the animated screen's transform would otherwise anchor this overlay to the page, not the viewport.
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6 backdrop-blur-sm">
      <motion.div role="dialog" aria-modal="true" aria-labelledby="price-list-title" onClick={(e) => e.stopPropagation()}
        initial={{ y: 60, opacity: 0, scale: 0.96 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0, scale: 0.97 }} transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="glass-strong relative flex max-h-[calc(100dvh-48px)] w-full max-w-[760px] flex-col overflow-hidden rounded-[32px]">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 h-48 w-[480px] -translate-x-1/2 rounded-full bg-gold/15 blur-3xl" />
        <div className="relative flex flex-none items-start justify-between gap-4 px-8 pb-3 pt-6">
          <div className="flex flex-col gap-1">
            {cfg.branding.promoTitle && <span className="gold-text font-display text-lg font-extrabold uppercase tracking-[0.12em]">{cfg.branding.promoTitle}</span>}
            <h2 id="price-list-title" className="font-display text-[44px] font-extrabold uppercase leading-none">Price <span className="lime-text">list</span></h2>
            <span className="text-[15px] text-fog-500">Lowest price first · {cfg.branding.membershipCardNote || 'Prices include all fees shown.'}</span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close price list" className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-fog-300">
            <Icon name="x" className="h-7 w-7" />
          </button>
        </div>
        <motion.ol variants={stagger} initial="hidden" animate="show" className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-8 pb-3">
          {rows.map((p, i) => {
            const pt = isPT(p);
            const on = pt ? wantsPT : selectedPlanId === p.id;
            const b = p.breakdown;
            return (
              <motion.li key={p.id} variants={rise}>
                <button type="button" onClick={() => onPick(p)} aria-pressed={on}
                  className={`flex w-full items-center gap-5 rounded-[20px] px-5 py-3 text-left transition-colors ${on ? 'bg-accent/[0.12] ring-2 ring-accent' : p.isFeatured ? 'bg-gold/[0.07] ring-1 ring-gold/50' : 'bg-white/[0.04] ring-1 ring-white/[0.08]'}`}>
                  <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-full font-display text-xl font-extrabold ${on ? 'bg-accent text-ink-950' : 'bg-white/[0.06] text-fog-300'}`}>
                    {on ? <Icon name="check" className="h-6 w-6" stroke={3} /> : i + 1}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2.5">
                      <span className="font-display text-[28px] font-extrabold uppercase leading-none">{p.name}</span>
                      {pt && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-accent">Personal training</span>}
                      {p.badge && <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-gold-ink">{p.badge}</span>}
                    </span>
                    <span className="truncate text-[15px] text-fog-500">
                      {pt ? [p.sessions ? `${p.sessions} sessions` : '', `${durationLabel(p.duration, p.durationUnit)} validity`, p.description].filter(Boolean).join(' · ') : `${durationLabel(p.duration, p.durationUnit)} full gym access`}
                    </span>
                  </span>
                  <span className="flex flex-none flex-col items-end gap-0.5">
                    {b.discountPaise > 0 && <span className="text-[15px] text-fog-600 line-through">{formatINR(b.basePricePaise)}</span>}
                    <span data-price={b.payableAmountPaise} className={`font-display text-[34px] font-extrabold leading-none ${p.isFeatured ? 'gold-text' : 'text-fog-100'}`}>{formatINR(b.payableAmountPaise)}</span>
                    {b.discountPaise > 0 && <span className="text-xs font-bold uppercase tracking-wider text-accent">Save {formatINR(b.discountPaise)}</span>}
                  </span>
                </button>
              </motion.li>
            );
          })}
        </motion.ol>
        <div className="relative flex flex-none items-center justify-between gap-4 border-t border-white/[0.06] px-8 py-4">
          <span className="text-[15px] text-fog-500">Tap a plan to add it to your enquiry.</span>
          <BigButton onClick={onClose} className="min-w-[180px]">Done</BigButton>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

// ------------------------------------------------------------------ Join step 2: check your details
export function ReviewList({ cfg, details, startDate, guardian, onEdit }: { cfg: KioskConfig; details: Details; startDate: string; guardian: Guardian; onEdit: () => void }) {
  const f = cfg.formFields;
  const personal: [string, string][] = [['Full name', details.fullName], ['Mobile', '+91 ' + details.phone]];
  if (f.email.enabled && details.email) personal.push(['Email', details.email]);
  if (f.gender.enabled && details.gender) personal.push(['Gender', GENDERS.find((g) => g.value === details.gender)?.label ?? '']);
  if (f.dateOfBirth.enabled && details.dateOfBirth) personal.push(['Date of birth', formatDate(details.dateOfBirth)]);
  if (f.address.enabled && details.address) personal.push(['Address', details.address]);
  personal.push(['Purchase date', formatDate(todayISO())]);
  personal.push(['Start date', formatDate(startDate || todayISO())]);
  const emergency: [string, string][] = [];
  if (details.emergencyContactName) emergency.push(['Name', details.emergencyContactName]);
  if (details.emergencyContactPhone) emergency.push(['Mobile', '+91 ' + details.emergencyContactPhone]);
  if (details.emergencyContactRelation) emergency.push(['Relationship', details.emergencyContactRelation]);
  if (guardianNeeded(cfg, details.dateOfBirth) === 'required') emergency.push(['Guardian', `${guardian.name} · +91 ${guardian.phone}`]);
  const group = (title: string, rows: [string, string][]) => rows.length > 0 && (
    <div className="flex flex-col">
      <Eyebrow className="px-5 pb-1 pt-4">{title}</Eyebrow>
      <motion.div variants={stagger} initial="hidden" animate="show">
        {rows.map(([k, v]) => (
          <motion.div variants={rise} key={title + k} className="flex items-center justify-between gap-6 border-b border-white/[0.06] px-5 py-3.5 last:border-0">
            <span className="text-[17px] text-fog-500">{k}</span>
            <span className="text-right text-xl font-semibold">{v}</span>
          </motion.div>
        ))}
      </motion.div>
    </div>
  );
  return (
    <div className="glass flex flex-col rounded-[28px] p-2">
      {group('Personal details', personal)}
      {group('Emergency contact', emergency)}
      <motion.button type="button" onClick={onEdit} whileTap={{ scale: 0.97 }} className="m-3 flex h-14 items-center justify-center gap-2 rounded-xl border border-white/10 text-lg font-semibold">
        <Icon name="edit" className="h-5 w-5" /> Edit
      </motion.button>
    </div>
  );
}

// ------------------------------------------------------------------ Terms
export function TermsBody({ terms, plans = [] }: { terms: NonNullable<KioskConfig['terms']>; plans?: PlanDTO[] }) {
  const blocks = useMemo(() => parseTerms(terms.content), [terms.content]);
  return (
    <article className="flex flex-col gap-4 text-[17px] leading-relaxed text-fog-200">
      {plans.filter((p) => p.conditions.length > 0).map((plan) => (
        <section key={plan.id} className="flex flex-col gap-2 rounded-2xl border border-accent/30 bg-accent/[0.06] p-5">
          <h2 className="text-xl font-bold text-fog-100">{plan.name} — package terms</h2>
          <ol className="flex list-decimal flex-col gap-1.5 pl-6">{plan.conditions.map((c) => <li key={c}>{c}</li>)}</ol>
        </section>
      ))}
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
  return { reachedEnd, onScroll, ref, reset: () => setReachedEnd(false) };
}
