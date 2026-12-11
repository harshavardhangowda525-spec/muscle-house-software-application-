'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, ApiError, hexToRgbTriplet, newSubmissionKey } from '@/lib/api-client';
import { formatINR } from '@/lib/money';
import { formatDate, todayISO } from '@/lib/dates';
import type { PlanDTO } from '@/lib/plan';
import { EMPTY_DETAILS, EMPTY_ENQUIRY, type Continuation, type Details, type EnquiryForm, type Flow, type Guardian, type KioskConfig, type Screen as ScreenName } from './types';
import { Backdrop, BigButton, ErrorBanner, H1, Icon, Modal, Progress, Screen, Spinner } from './ui';
import {
  DetailsForm, EnquiryFormFields, PlanSummary, PlansScreen, ReviewGrid, TermsBody, TermsPending, WelcomeScreen,
  enquiryReviewRows, guardianNeeded, joinReviewRows, useTermsScroll, validateDetails, validateEnquiry, type EnquiryErrors, type FieldErrors,
} from './screens';
import { PaymentScreen } from './payment';
import { LookupScreen, type LookupResult } from './lookup';

const EMPTY_GUARDIAN: Guardian = { name: '', phone: '', consent: false };

interface EnquiryResult { enquiryReference: string; firstName: string; whatsappQr: string | null }

interface State {
  screen: ScreenName;
  flow: Flow;
  plan: PlanDTO | null;
  pt: PlanDTO | null;
  details: Details;
  enquiry: EnquiryForm;
  startDate: string;
  guardian: Guardian;
  accepted: boolean;
  submissionKey: string;
  continuation: (Continuation & { details: Partial<Details> }) | null;
  paymentToken: string | null;
  enquiryResult: EnquiryResult | null;
}

const fresh = (): State => ({
  screen: 'welcome', flow: 'join', plan: null, pt: null, details: { ...EMPTY_DETAILS }, enquiry: { ...EMPTY_ENQUIRY }, startDate: todayISO(),
  guardian: { ...EMPTY_GUARDIAN }, accepted: false, submissionKey: newSubmissionKey(), continuation: null, paymentToken: null, enquiryResult: null,
});

export default function KioskApp() {
  const [cfg, setCfg] = useState<KioskConfig | null>(null);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [s, setS] = useState<State>(fresh);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [enqErrors, setEnqErrors] = useState<EnquiryErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [termsReminder, setTermsReminder] = useState(0);
  const [idleLeft, setIdleLeft] = useState<number | null>(null);
  const lastActivity = useRef(Date.now());
  const scrollTerms = useTermsScroll();

  const loadConfig = useCallback(async () => {
    try {
      const c = await api<KioskConfig>('/api/kiosk/config');
      setCfg(c);
      setCfgError(null);
      document.documentElement.style.setProperty('--accent', hexToRgbTriplet(c.branding.primaryColor));
      document.documentElement.style.setProperty('--accent2', hexToRgbTriplet(c.branding.secondaryColor));
    } catch (e) {
      setCfgError((e as ApiError).message);
    }
  }, []);

  useEffect(() => { loadConfig(); }, [loadConfig]);

  /** Wipe everything the customer entered and go back to the welcome screen. */
  const reset = useCallback(() => {
    setS(fresh());
    setErrors({}); setEnqErrors({}); setError(null); setBusy(false); setConfirmCancel(false); setIdleLeft(null); setTermsReminder(0);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
    loadConfig(); // pick up price/terms/branding changes made by staff
  }, [loadConfig]);

  // ---- Inactivity: warn after (inactivity − warning) seconds, then clear the session.
  useEffect(() => {
    const bump = () => { lastActivity.current = Date.now(); setIdleLeft((v) => (v === null ? v : null)); };
    const evs = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, bump));
  }, []);

  useEffect(() => {
    if (!cfg) return;
    const t = setInterval(() => {
      if (s.screen === 'welcome') { lastActivity.current = Date.now(); return; }
      const idle = (Date.now() - lastActivity.current) / 1000;
      const { inactivitySeconds, warningSeconds } = cfg.kiosk;
      if (idle >= inactivitySeconds) reset();
      else if (idle >= inactivitySeconds - warningSeconds) setIdleLeft(Math.ceil(inactivitySeconds - idle));
    }, 1000);
    return () => clearInterval(t);
  }, [cfg, s.screen, reset]);

  useEffect(() => {
    if (s.screen !== 'welcome') return;
    const t = setInterval(loadConfig, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [s.screen, loadConfig]);

  const go = (screen: ScreenName, patch: Partial<State> = {}) => { setError(null); setS((p) => ({ ...p, ...patch, screen })); window.scrollTo(0, 0); };

  if (!cfg) {
    return (
      <div className="kiosk flex min-h-[100dvh] flex-col items-center justify-center gap-6 p-10 text-center">
        {cfgError ? <><ErrorBanner message={cfgError} /><BigButton onClick={loadConfig}>Try again</BigButton></> : <Spinner className="h-12 w-12 text-accent" />}
      </div>
    );
  }

  const terms = cfg.terms;
  const termsNeeded = s.flow === 'continue' ? !!s.continuation?.termsAcceptanceRequired || !terms : true;
  const steps = s.flow === 'enquiry'
    ? ['Plan', 'Your requirement', 'Check your details']
    : ['Plan', 'Personal details', 'Check your details', ...(termsNeeded ? ['Terms'] : []), 'Payment'];
  const stepOf: Record<string, number> = s.flow === 'enquiry'
    ? { plans: 1, enquiryForm: 2, enquiryReview: 3 }
    : { plans: 1, details: 2, review: 3, terms: 4, payment: steps.length };

  const header = (opts: { back?: () => void; showProgress?: boolean; cancelLabel?: string } = {}) => (
    <header className="flex items-center justify-between gap-4">
      {opts.back ? (
        <button type="button" onClick={opts.back} className="inline-flex h-14 items-center gap-2.5 rounded-2xl border border-ink-700 px-5 text-lg font-semibold"><Icon name="back" className="h-[22px] w-[22px]" stroke={2.5} /> Back</button>
      ) : <span className="w-24" />}
      {opts.showProgress !== false && stepOf[s.screen] ? <Progress step={stepOf[s.screen]} total={steps.length} label={steps[stepOf[s.screen] - 1]} /> : <span />}
      <button type="button" onClick={() => (hasEnteredData(s) ? setConfirmCancel(true) : reset())} className="inline-flex h-14 items-center rounded-2xl px-5 text-lg font-semibold text-fog-300">
        {opts.cancelLabel ?? 'Cancel'}
      </button>
    </header>
  );

  // ---------------- Actions
  function handleError(e: unknown, fallbackScreen?: ScreenName) {
    const err = e as ApiError;
    if (err.issues?.length && fallbackScreen) {
      const fe: Record<string, string> = {};
      for (const i of err.issues) fe[i.path.replace(/^details\./, '')] = i.message;
      if (fallbackScreen === 'enquiryForm') setEnqErrors(fe as EnquiryErrors); else setErrors(fe as FieldErrors);
      go(fallbackScreen);
    }
    setError(err.message);
    if (err.code === 'TERMS_CHANGED' || err.code === 'PLAN_UNAVAILABLE') loadConfig();
  }

  function continueFromPlans() {
    if (s.flow === 'enquiry') {
      go('enquiryForm', { enquiry: { ...s.enquiry, planId: s.plan?.id ?? s.enquiry.planId, wantsPersonalTraining: s.pt ? 'YES' : s.enquiry.wantsPersonalTraining } });
      return;
    }
    if (!s.plan) { setError('Please choose a membership plan to continue.'); return; }
    go('details');
  }

  function submitEnquiryForm() {
    const e = validateEnquiry(s.enquiry);
    setEnqErrors(e);
    if (Object.keys(e).length) return;
    go('enquiryReview');
  }

  async function submitEnquiry() {
    if (busy) return;
    setBusy(true); setError(null);
    const f = s.enquiry;
    try {
      const r = await api<EnquiryResult>('/api/kiosk/enquiries', {
        body: {
          fullName: f.fullName.trim(), phone: f.phone, planId: f.planId || null, leadSource: f.leadSource || null, gender: f.gender,
          wantsPersonalTraining: f.wantsPersonalTraining === 'YES', comments: f.comments.trim() || undefined, submissionKey: s.submissionKey,
        },
      });
      go('enquiryDone', { enquiryResult: r });
    } catch (e) { handleError(e, 'enquiryForm'); }
    finally { setBusy(false); }
  }

  function submitDetails() {
    const requireStart = cfg!.formFields.preferredStartDate.enabled && cfg!.formFields.preferredStartDate.required;
    const e = validateDetails(cfg!, s.details, { startDate: s.startDate, requireStart, guardian: s.guardian, flow: s.flow });
    const g = guardianNeeded(cfg!, s.details.dateOfBirth);
    setErrors(e);
    if (Object.keys(e).length || g === 'not-allowed' || g === 'too-young') return;
    go('review');
  }

  async function continueFromReview() {
    if (s.flow === 'continue' && s.continuation) {
      setBusy(true);
      try {
        await api('/api/kiosk/registrations', { method: 'PUT', body: { continuationToken: s.continuation.token, details: payloadDetails(s.details) } });
      } catch (e) { setBusy(false); handleError(e, 'details'); return; }
      setBusy(false);
      if (terms && !s.continuation.termsAcceptanceRequired) { submitRegistration(); return; }
    }
    setTermsReminder(0);
    go('terms', { accepted: false });
  }

  async function submitRegistration() {
    if (busy || !s.plan) return;
    setBusy(true); setError(null);
    try {
      const needGuardian = guardianNeeded(cfg!, s.details.dateOfBirth) === 'required';
      const r = await api<{ membershipReference: string; token: string }>('/api/kiosk/registrations', {
        body: {
          details: payloadDetails(s.details), planId: s.plan.id, addOnPlanId: s.pt?.id ?? null, startDate: s.startDate,
          acceptTerms: s.accepted, termsVersionId: s.accepted ? terms?.id ?? null : null,
          guardian: needGuardian ? { name: s.guardian.name, phone: s.guardian.phone, consent: s.guardian.consent } : null,
          submissionKey: s.submissionKey, continuationToken: s.continuation?.token,
        },
      });
      go('payment', { paymentToken: r.token });
    } catch (e) { handleError(e, 'details'); }
    finally { setBusy(false); }
  }

  function onLookupFound(r: LookupResult) {
    if (r.kind === 'membership') { go('payment', { flow: 'continue', paymentToken: r.token }); return; }
    const c = r as unknown as Continuation & { details: Partial<Details> };
    const plan = cfg!.plans.find((p) => p.id === c.interestedPlanId) ?? null;
    const pt = c.wantsPersonalTraining && cfg!.ptPlans[0] ? cfg!.ptPlans[0] : null;
    go('continueSummary', {
      flow: 'continue', continuation: c, plan, pt,
      details: { ...EMPTY_DETAILS, fullName: c.details.fullName ?? '', phone: c.details.phone ?? '', gender: (c.details.gender as Details['gender']) ?? '' },
    });
  }

  // ---------------- Render
  let body: React.ReactNode;
  const submitLabel = s.flow === 'enquiry' ? 'Cancel enquiry' : 'Cancel registration';
  switch (s.screen) {
    case 'welcome':
      body = <WelcomeScreen key="welcome" cfg={cfg} onJoin={() => go('plans', { flow: 'join' })} onEnquire={() => go('plans', { flow: 'enquiry' })} onReturning={() => go('lookup', { flow: 'continue' })} />;
      break;

    case 'plans':
      body = (
        <PlansScreen key="plans" cfg={cfg} mode={s.flow} selectedId={s.plan?.id ?? null} ptId={s.pt?.id ?? null}
          onSelect={(p) => { setError(null); setS((x) => ({ ...x, plan: x.plan?.id === p.id && x.flow === 'enquiry' ? null : p })); }}
          onTogglePt={(p) => setS((x) => ({ ...x, pt: x.pt?.id === p.id ? null : p }))}
          onContinue={continueFromPlans} error={error}
          header={header({ back: s.flow === 'continue' ? () => go('continueSummary') : reset })}
          notice={s.flow !== 'enquiry' && !terms ? <TermsPending /> : undefined} />
      );
      break;

    case 'enquiryForm':
      body = (
        <Screen key="enquiryForm" className="!gap-4">
          {header({ back: () => go('plans'), cancelLabel: submitLabel })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="mh-rise flex flex-col gap-1.5">
            <H1>Tell us about your requirement</H1>
            <p className="text-[17px] text-fog-500">Fields marked * are required. It takes under a minute.</p>
          </div>
          <form className="flex flex-1 flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); submitEnquiryForm(); }}>
            <EnquiryFormFields cfg={cfg} form={s.enquiry} errors={enqErrors} setForm={(f) => {
              setEnqErrors((errs) => { const next = { ...errs }; for (const k of Object.keys(next) as (keyof EnquiryForm)[]) if (f[k] !== s.enquiry[k]) delete next[k]; return next; });
              setS((x) => ({ ...x, enquiry: f }));
            }} />
            <div className="mt-auto flex justify-end">
              <BigButton type="submit" className="shadow-[0_18px_50px_-18px_rgb(var(--accent)/.6)]">Continue <Icon name="next" className="h-6 w-6" stroke={2.6} /></BigButton>
            </div>
          </form>
        </Screen>
      );
      break;

    case 'enquiryReview': {
      const plan = cfg.plans.find((p) => p.id === s.enquiry.planId);
      body = (
        <Screen key="enquiryReview">
          {header({ back: () => go('enquiryForm'), cancelLabel: submitLabel })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <H1 className="mh-rise">Check your details</H1>
          <div className="grid flex-1 gap-7 lg:grid-cols-[1fr_330px]">
            <ReviewGrid rows={enquiryReviewRows(cfg, s.enquiry)} onEdit={() => go('enquiryForm')} />
            <aside className="mh-rise flex flex-col gap-4 self-start" style={{ animationDelay: '.2s' }}>
              {plan && (
                <div className="flex flex-col gap-2.5 rounded-3xl border border-accent/35 bg-gradient-to-br from-[#1E2416] to-[#121410] p-6">
                  <div className="text-[13px] font-bold tracking-[0.1em] text-accent">YOU’RE INTERESTED IN</div>
                  <div className="font-display text-[34px] font-extrabold leading-none">{plan.name}</div>
                  <div className="font-display text-[44px] font-extrabold leading-none">{formatINR(plan.breakdown.payableAmountPaise)}</div>
                  {s.enquiry.wantsPersonalTraining === 'YES' && cfg.ptPlans[0] && <div className="text-[15px] text-fog-300">+ {cfg.ptPlans[0].name} · {formatINR(cfg.ptPlans[0].breakdown.payableAmountPaise)} (interested)</div>}
                </div>
              )}
              <p className="text-[15px] leading-relaxed text-fog-500">No payment now. Our team will contact you about your plan.</p>
              <button type="button" onClick={submitEnquiry} disabled={busy}
                className="relative flex h-[70px] items-center justify-center gap-3 overflow-hidden rounded-[20px] bg-accent text-[22px] font-extrabold text-ink-950 shadow-[0_18px_50px_-18px_rgb(var(--accent)/.6)] disabled:opacity-60">
                <span className="mh-shine-sweep" aria-hidden="true" /><span className="relative">{busy ? <Spinner /> : 'Submit enquiry'}</span>
              </button>
            </aside>
          </div>
        </Screen>
      );
      break;
    }

    case 'enquiryDone':
      body = <EnquiryDone key="done" r={s.enquiryResult!} onDone={reset} seconds={cfg.kiosk.completionResetSeconds} />;
      break;

    case 'continueSummary': {
      const c = s.continuation!;
      const changed = c.previousPrice && c.currentPrice && c.previousPrice.payablePaise !== c.currentPrice.payablePaise;
      body = (
        <Screen key="cs">
          {header({ back: () => go('lookup'), showProgress: false })}
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6">
            <H1 className="mh-rise">Welcome back, {c.firstName}</H1>
            <p className="mh-rise text-xl text-fog-400" style={{ animationDelay: '.1s' }}>Here’s what you enquired about on <strong className="text-fog-100">{formatDate(c.enquiredOn.slice(0, 10))}</strong>.</p>
            <div className="mh-rise card flex flex-col gap-3.5 p-6 text-lg" style={{ animationDelay: '.15s' }}>
              {c.currentPrice ? (
                <div className="flex justify-between gap-4"><span className="text-fog-500">Membership</span><strong>{c.currentPrice.planName} · {formatINR(c.currentPrice.payablePaise)}</strong></div>
              ) : c.planNoLongerAvailable ? (
                <div className="text-[#F2D36B]">The plan you enquired about is no longer offered. Please choose from the current plans.</div>
              ) : <div className="flex justify-between gap-4"><span className="text-fog-500">Membership</span><strong>Not decided yet</strong></div>}
              <div className="flex justify-between gap-4"><span className="text-fog-500">Personal training</span><strong>{c.wantsPersonalTraining ? 'Interested' : 'Not interested'}</strong></div>
              {c.comments && <div className="flex justify-between gap-4"><span className="text-fog-500">Your notes</span><strong className="text-right">{c.comments}</strong></div>}
              {changed && (
                <div className="rounded-xl bg-[#2A2410] p-4 text-[17px] text-[#F2D36B]">
                  Price update: when you enquired, {c.previousPrice!.planName} was {formatINR(c.previousPrice!.payablePaise)}. It is now {formatINR(c.currentPrice!.payablePaise)}.
                </div>
              )}
              {c.termsAcceptanceRequired && c.termsReason === 'UPDATED' && <div className="text-[17px] text-fog-300">Our terms and conditions have been updated — you’ll be asked to review them.</div>}
            </div>
            <div className="mh-rise flex flex-wrap gap-4" style={{ animationDelay: '.2s' }}>
              {s.plan && <BigButton onClick={() => go('details')}>Continue with {s.plan.name}</BigButton>}
              <BigButton variant={s.plan ? 'secondary' : 'primary'} onClick={() => go('plans')}>{s.plan ? 'Choose a different plan' : 'Choose a plan'}</BigButton>
            </div>
          </div>
        </Screen>
      );
      break;
    }

    case 'details':
      body = (
        <Screen key="details" className="!gap-4">
          {header({ back: () => go(s.flow === 'continue' ? 'continueSummary' : 'plans'), cancelLabel: submitLabel })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="mh-rise flex flex-wrap items-end justify-between gap-5">
            <div className="flex flex-col gap-1">
              <H1>{s.flow === 'continue' ? 'Complete your details' : 'Join the gym'}</H1>
              <p className="text-base text-fog-500">Personal details · fields marked * are required. Your information stays at the gym.</p>
            </div>
            {s.plan && (
              <div className="flex items-center gap-3 rounded-2xl border border-accent/35 bg-accent/[0.06] px-4 py-2.5">
                <span className="text-[13px] text-fog-500">Plan</span>
                <strong className="font-display text-2xl">{s.plan.name} · {formatINR(s.plan.breakdown.payableAmountPaise + (s.pt?.breakdown.payableAmountPaise ?? 0))}</strong>
                <button type="button" onClick={() => go('plans')} className="text-sm font-bold text-accent">Change</button>
              </div>
            )}
          </div>
          <form className="flex flex-1 flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submitDetails(); }} noValidate>
            <DetailsForm cfg={cfg} details={s.details} startDate={s.startDate} guardian={s.guardian} errors={errors}
              setDetails={(d) => {
                setErrors((errs) => { const next = { ...errs }; for (const k of Object.keys(d) as (keyof Details)[]) if (d[k] !== s.details[k]) delete next[k]; return next; });
                setS((p) => ({ ...p, details: d }));
              }}
              setStartDate={(v) => { setErrors((errs) => { const { startDate: _drop, ...rest } = errs; void _drop; return rest; }); setS((p) => ({ ...p, startDate: v })); }}
              setGuardian={(g) => { setErrors((errs) => { const { guardianName: _a, guardianPhone: _b, guardianConsent: _c, ...rest } = errs; void _a; void _b; void _c; return rest; }); setS((p) => ({ ...p, guardian: g })); }} />
            <div className="mt-auto flex justify-end">
              <BigButton type="submit" className="shadow-[0_18px_50px_-18px_rgb(var(--accent)/.6)]">Continue to check details <Icon name="next" className="h-6 w-6" stroke={2.6} /></BigButton>
            </div>
          </form>
        </Screen>
      );
      break;

    case 'review':
      body = (
        <Screen key="review">
          {header({ back: () => go('details'), cancelLabel: submitLabel })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="grid flex-1 gap-8 lg:grid-cols-[340px_1fr]">
            <PlanSummary plan={s.plan} pt={s.pt} onChange={() => go('plans')} />
            <div className="flex flex-col gap-5">
              <H1 className="mh-rise">Check your details</H1>
              <ReviewGrid rows={joinReviewRows(cfg, s.details, s.startDate, s.guardian)} onEdit={() => go('details')} />
              <div className="mt-auto flex justify-end">
                <BigButton onClick={continueFromReview} disabled={busy} className="shadow-[0_18px_50px_-18px_rgb(var(--accent)/.6)]">{busy ? <Spinner /> : <>Looks good — continue <Icon name="next" className="h-6 w-6" stroke={2.6} /></>}</BigButton>
              </div>
            </div>
          </div>
        </Screen>
      );
      break;

    case 'terms':
      body = (
        <Screen key="terms" className="!gap-4">
          {header({ back: () => go('review'), cancelLabel: submitLabel })}
          <div className="mh-rise flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-col gap-1">
              <H1>{terms?.title ?? 'Terms and conditions'}</H1>
              <p className="text-[17px] text-fog-500">Please read all the terms &amp; conditions and accept to continue.</p>
            </div>
            {terms && (
              <div className="flex gap-2.5 text-sm text-fog-300">
                <span className="rounded-[10px] border border-ink-700 bg-ink-850 px-3 py-2">Version {terms.version}</span>
                <span className="rounded-[10px] border border-ink-700 bg-ink-850 px-3 py-2">Effective {formatDate(terms.effectiveDate)}</span>
              </div>
            )}
          </div>
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          {!terms ? (
            <div className="flex flex-1 flex-col gap-5">
              <TermsPending />
              <p className="text-lg text-fog-400">Registration is locked until the gym publishes its official terms. Please ask at reception — you can also leave an enquiry.</p>
              <div className="flex justify-end"><BigButton variant="secondary" onClick={reset}>Back to start</BigButton></div>
            </div>
          ) : (
            <>
              <div ref={scrollTerms.ref} onScroll={scrollTerms.onScroll} className="card min-h-0 flex-1 overflow-y-auto px-8 py-7" style={{ maxHeight: 'calc(100dvh - 320px)' }} tabIndex={0} aria-label="Terms and conditions text">
                <TermsBody terms={terms} />
              </div>
              <div className="flex flex-wrap items-center gap-5">
                <label key={termsReminder} className={`flex flex-1 cursor-pointer items-center gap-4 rounded-[18px] py-3.5 pl-3.5 pr-5 text-lg transition ${termsReminder && !s.accepted ? 'mh-shake border-2 border-[#F0786A] bg-[#2A1714]' : s.accepted ? 'border-2 border-accent bg-accent/[0.06]' : 'border border-ink-700'}`}>
                  <input type="checkbox" checked={s.accepted} aria-invalid={!!termsReminder && !s.accepted} aria-describedby={termsReminder && !s.accepted ? 'terms-reminder' : undefined}
                    onChange={(e) => { setS((p) => ({ ...p, accepted: e.target.checked })); if (e.target.checked) setTermsReminder(0); }} className="h-8 w-8 flex-none accent-[rgb(var(--accent))]" />
                  I have read and accept the {cfg.branding.gymName} terms and conditions (v{terms.version}){guardianNeeded(cfg, s.details.dateOfBirth) === 'required' ? ', with my guardian’s consent' : ''}
                </label>
                <BigButton disabled={busy} className="px-11 shadow-[0_18px_50px_-18px_rgb(var(--accent)/.6)]" onClick={() => { if (!s.accepted) { setTermsReminder((n) => n + 1); return; } submitRegistration(); }}>
                  {busy ? <Spinner /> : 'Accept'}
                </BigButton>
              </div>
              {termsReminder > 0 && !s.accepted && (
                <p id="terms-reminder" role="alert" className="-mt-1 flex items-center gap-2 text-[17px] font-semibold text-[#F59A8F]">
                  <Icon name="alert" className="h-5 w-5" /> You missed this step — please tick the box to accept the terms and conditions before continuing.
                </p>
              )}
              {!scrollTerms.reachedEnd && <p className="-mt-1 text-sm text-fog-600">Scroll to read all terms.</p>}
            </>
          )}
        </Screen>
      );
      break;

    case 'payment':
      body = <PaymentScreen key="payment" token={s.paymentToken!} header={header({ cancelLabel: 'Finish' })} onDone={reset} resetSeconds={cfg.kiosk.completionResetSeconds} />;
      break;

    case 'lookup':
      body = <LookupScreen key="lookup" prefix={cfg.referencePrefix} header={header({ back: reset, showProgress: false })} onFound={onLookupFound} />;
      break;
  }

  return (
    <div className="kiosk relative min-h-[100dvh]">
      <Backdrop />
      <div className="relative">
        <AnimatePresence mode="wait">{body}</AnimatePresence>
      </div>
      <AnimatePresence>
        {confirmCancel && (
          <Modal labelledBy="cx-title">
            <h2 id="cx-title" className="font-display text-[40px] font-extrabold uppercase leading-none">Discard your details?</h2>
            <p className="text-lg text-fog-400">Everything you entered will be cleared from this screen.</p>
            <div className="flex w-full gap-3.5">
              <button type="button" onClick={() => setConfirmCancel(false)} className="h-[68px] flex-1 rounded-[18px] border border-ink-700 text-lg font-semibold">Keep going</button>
              <button type="button" onClick={reset} className="h-[68px] flex-1 rounded-[18px] bg-[#F0786A] text-lg font-bold text-ink-950">Discard</button>
            </div>
          </Modal>
        )}
        {idleLeft !== null && (
          <Modal labelledBy="idle-title">
            <div className="flex h-32 w-32 items-center justify-center rounded-full border-[6px] border-accent font-display text-[56px] font-extrabold">{idleLeft}</div>
            <h2 id="idle-title" className="font-display text-[44px] font-extrabold uppercase leading-none">Still there?</h2>
            <p className="text-lg leading-relaxed text-fog-400">For your privacy, this form will be cleared and the kiosk will return to the welcome screen.</p>
            <div className="flex w-full gap-3.5">
              <button type="button" onClick={reset} className="h-[68px] flex-1 rounded-[18px] border border-ink-700 text-lg font-semibold">Start over</button>
              <button type="button" onClick={() => { lastActivity.current = Date.now(); setIdleLeft(null); }} className="h-[68px] flex-[1.4] rounded-[18px] bg-accent text-lg font-bold text-ink-950">I’m still here</button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

function EnquiryDone({ r, onDone, seconds }: { r: EnquiryResult; onDone: () => void; seconds: number }) {
  const [left, setLeft] = useState(seconds);
  const [showRef, setShowRef] = useState(false);
  useEffect(() => { const t = setInterval(() => setLeft((v) => v - 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (left <= 0) onDone(); }, [left, onDone]);
  const confetti = Array.from({ length: 14 }, (_, i) => ({ left: 200 + i * 62, top: 60 + ((i * 37) % 120), w: 6 + (i % 3) * 3, h: 10 + (i % 2) * 6, c: ['rgb(var(--accent))', '#E8C46A', '#F5F6F7', '#7FA82A'][i % 4], d: (i % 7) * 0.35 }));
  return (
    <Screen className="relative items-center justify-center overflow-hidden">
      {confetti.map((c, i) => <span key={i} aria-hidden="true" className="mh-confetti absolute rounded-sm" style={{ left: c.left, top: c.top, width: c.w, height: c.h, background: c.c, animationDelay: `${c.d}s` }} />)}
      <motion.div initial={{ opacity: 0, scale: 0.86, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        role="dialog" aria-labelledby="enq-ty" className="relative flex w-full max-w-[720px] flex-col items-center gap-4 rounded-[32px] border border-ink-700 bg-[#1A1D1F]/95 px-12 pb-8 pt-10 text-center shadow-[0_40px_120px_-30px_rgba(0,0,0,.8)]">
        <div className="relative flex h-[112px] w-[112px] items-center justify-center">
          <span className="mh-burst absolute inset-0 rounded-full border-[3px] border-accent" aria-hidden="true" />
          <span className="mh-burst absolute inset-0 rounded-full border-[3px] border-[#E8C46A]" style={{ animationDelay: '1.2s' }} aria-hidden="true" />
          <div className="flex h-[112px] w-[112px] items-center justify-center rounded-full bg-accent text-ink-950 shadow-[0_0_60px_rgb(var(--accent)/.45)]"><Icon name="check" className="h-14 w-14" stroke={3} /></div>
        </div>
        <h1 id="enq-ty" className="font-display text-[72px] font-extrabold uppercase leading-[0.95]">Thanks, {r.firstName}!</h1>
        <p className="max-w-[520px] text-[22px] leading-snug text-fog-300">We will get back to you very soon. See you in the gym!</p>
        <p className="text-base text-fog-500">Next time, just tap <strong className="text-fog-100">Already enquired?</strong> and enter your mobile number.</p>
        {!showRef ? (
          <button type="button" onClick={() => setShowRef(true)} className="h-[50px] rounded-[14px] border border-dashed border-ink-600 px-6 text-base font-semibold text-fog-300">Want a reference number too? (optional)</button>
        ) : (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`grid w-full items-center gap-5 rounded-[20px] border border-[#E8C46A]/40 bg-[#E8C46A]/[0.06] px-6 py-4 text-left ${r.whatsappQr ? 'grid-cols-[1fr_150px]' : 'grid-cols-1'}`}>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold tracking-[0.1em] text-[#E8C46A]">YOUR REFERENCE</span>
              <span className="font-display text-[40px] font-extrabold leading-none tracking-wide">{r.enquiryReference}</span>
              <span className="text-sm leading-snug text-fog-300">{r.whatsappQr ? 'Scan with your phone to save it in WhatsApp — it opens a chat with us with your reference typed in.' : 'Take a photo of it, or just use your mobile number next time.'}</span>
            </div>
            {r.whatsappQr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.whatsappQr} alt="QR code to save your reference on WhatsApp" className="h-[150px] w-[150px] rounded-2xl bg-white p-2" />
            )}
          </motion.div>
        )}
        <BigButton onClick={onDone} className="!h-16 px-14">Done</BigButton>
        <div className="flex items-center gap-2.5 text-[13px] text-fog-600">
          <span className="inline-block h-1 w-[140px] overflow-hidden rounded-sm bg-ink-700"><span className="block h-full bg-fog-600 transition-all duration-1000" style={{ width: `${Math.max(0, (left / seconds) * 100)}%` }} /></span>
          Back to the welcome screen in {Math.max(0, left)} s
        </div>
      </motion.div>
    </Screen>
  );
}

function hasEnteredData(s: State) {
  return !!(s.details.fullName || s.details.phone || s.enquiry.fullName || s.enquiry.phone || s.plan || s.continuation);
}

function payloadDetails(d: Details) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) if (v && String(v).trim()) out[k] = String(v).trim();
  return out;
}
