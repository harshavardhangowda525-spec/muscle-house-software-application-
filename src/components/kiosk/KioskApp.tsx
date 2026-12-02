'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { api, ApiError, hexToRgbTriplet, newSubmissionKey } from '@/lib/api-client';
import { formatINR } from '@/lib/money';
import { todayISO } from '@/lib/dates';
import type { PlanDTO } from '@/lib/plan';
import { EMPTY_DETAILS, type Continuation, type Details, type Flow, type Guardian, type KioskConfig, type Screen as ScreenName } from './types';
import { BigButton, ErrorBanner, H1, Icon, Modal, Progress, Screen, Spinner } from './ui';
import {
  DetailsForm, PlanSummary, PlansScreen, ReviewList, TermsBody, TermsPending, WelcomeScreen, guardianNeeded, useTermsScroll, validateDetails, type FieldErrors,
} from './screens';
import { PaymentScreen } from './payment';
import { LookupScreen, type LookupResult } from './lookup';

const EMPTY_GUARDIAN: Guardian = { name: '', phone: '', consent: false };

interface State {
  screen: ScreenName;
  flow: Flow;
  plan: PlanDTO | null;
  details: Details;
  startDate: string;
  guardian: Guardian;
  accepted: boolean;
  submissionKey: string;
  continuation: Continuation | null;
  paymentToken: string | null;
  enquiryResult: { enquiryReference: string; firstName: string } | null;
}

const fresh = (): State => ({
  screen: 'welcome', flow: 'join', plan: null, details: { ...EMPTY_DETAILS }, startDate: todayISO(), guardian: { ...EMPTY_GUARDIAN },
  accepted: false, submissionKey: newSubmissionKey(), continuation: null, paymentToken: null, enquiryResult: null,
});

export default function KioskApp() {
  const [cfg, setCfg] = useState<KioskConfig | null>(null);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [s, setS] = useState<State>(fresh);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [termsReminder, setTermsReminder] = useState(false);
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
    setErrors({}); setError(null); setBusy(false); setConfirmCancel(false); setIdleLeft(null); setTermsReminder(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
    loadConfig(); // pick up price/terms/branding changes made by staff
  }, [loadConfig]);

  // ---- Inactivity: warn, then clear the session.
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

  // Periodically refresh config on the welcome screen.
  useEffect(() => {
    if (s.screen !== 'welcome') return;
    const t = setInterval(loadConfig, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [s.screen, loadConfig]);

  const go = (screen: ScreenName, patch: Partial<State> = {}) => { setError(null); setS((p) => ({ ...p, ...patch, screen })); window.scrollTo(0, 0); };

  if (!cfg) {
    return (
      <div className="kiosk flex min-h-[100dvh] flex-col items-center justify-center gap-6 p-10 text-center">
        {cfgError ? (
          <>
            <ErrorBanner message={cfgError} />
            <BigButton onClick={loadConfig}>Try again</BigButton>
          </>
        ) : <Spinner className="h-12 w-12 text-accent" />}
      </div>
    );
  }

  const terms = cfg.terms;
  const isJoin = s.flow === 'join' || s.flow === 'continue';
  const termsNeeded = s.flow === 'enquiry' ? cfg.enquiryRequiresTerms : s.flow === 'continue' ? !!s.continuation?.termsAcceptanceRequired : true;
  const steps = s.flow === 'enquiry'
    ? ['Plan', 'Your details', 'Review', 'Terms']
    : s.flow === 'continue' ? ['Plan', 'Your details', 'Review', ...(termsNeeded ? ['Terms'] : []), 'Payment'] : ['Plan', 'Your details', 'Review', 'Terms', 'Payment'];
  const stepIndex: Record<string, number> = { plans: 1, details: 2, review: 3, terms: 4, payment: steps.length };

  const header = (opts: { back?: () => void; showProgress?: boolean; cancelLabel?: string } = {}) => (
    <header className="flex items-center justify-between gap-4">
      {opts.back ? (
        <button type="button" onClick={opts.back} className="inline-flex h-14 items-center gap-2.5 rounded-2xl border border-ink-700 px-5 text-lg font-semibold"><Icon name="back" className="h-[22px] w-[22px]" stroke={2.5} /> Back</button>
      ) : <span className="w-24" />}
      {opts.showProgress !== false && stepIndex[s.screen] ? <Progress step={stepIndex[s.screen]} total={steps.length} label={steps[stepIndex[s.screen] - 1]} /> : <span />}
      <button type="button" onClick={() => (hasEnteredData(s) ? setConfirmCancel(true) : reset())} className="inline-flex h-14 items-center rounded-2xl px-5 text-lg font-semibold text-fog-300">
        {opts.cancelLabel ?? 'Cancel'}
      </button>
    </header>
  );

  // ---------------- Actions
  function choosePlan(p: PlanDTO) { go('details', { plan: p }); }

  function submitDetails() {
    const e = validateDetails(cfg!, s.details, { startDate: s.startDate, requireStart: cfg!.formFields.preferredStartDate.enabled && cfg!.formFields.preferredStartDate.required, guardian: s.guardian, flow: s.flow });
    const g = s.flow === 'enquiry' ? 'no' : guardianNeeded(cfg!, s.details.dateOfBirth);
    setErrors(e);
    if (Object.keys(e).length || g === 'not-allowed' || g === 'too-young') return;
    go('review');
  }

  async function continueFromReview() {
    if (s.flow === 'enquiry') {
      if (terms || cfg!.enquiryRequiresTerms) go('terms', { accepted: false });
      else submitEnquiry();
      return;
    }
    if (s.flow === 'continue' && s.continuation) {
      // Save confirmed/updated details on the existing customer record (no duplicate customer).
      setBusy(true);
      try {
        await api('/api/kiosk/registrations', { method: 'PUT', body: { continuationToken: s.continuation.token, details: payloadDetails(s.details) } });
      } catch (e) { setBusy(false); handleError(e); return; }
      setBusy(false);
      if (terms && !s.continuation.termsAcceptanceRequired) { submitRegistration(); return; }
    }
    go('terms', { accepted: false });
  }

  function handleError(e: unknown) {
    const err = e as ApiError;
    if (err.issues?.length) {
      const fe: FieldErrors = {};
      for (const i of err.issues) {
        const k = i.path.replace(/^details\./, '') as keyof FieldErrors;
        fe[k] = i.message;
      }
      setErrors(fe);
      go('details');
    }
    setError(err.message);
    if (err.code === 'TERMS_CHANGED' || err.code === 'PLAN_UNAVAILABLE') loadConfig();
  }

  async function submitEnquiry() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const r = await api<{ enquiryReference: string; firstName: string }>('/api/kiosk/enquiries', {
        body: { details: payloadDetails(s.details), planId: s.plan?.id ?? null, acceptTerms: s.accepted, termsVersionId: s.accepted ? terms?.id ?? null : null, submissionKey: s.submissionKey },
      });
      go('enquiryDone', { enquiryResult: r });
    } catch (e) { handleError(e); }
    finally { setBusy(false); }
  }

  async function submitRegistration() {
    if (busy || !s.plan) return;
    setBusy(true); setError(null);
    try {
      const needGuardian = guardianNeeded(cfg!, s.details.dateOfBirth) === 'required';
      const r = await api<{ membershipReference: string; token: string }>('/api/kiosk/registrations', {
        body: {
          details: payloadDetails(s.details), planId: s.plan.id, startDate: s.startDate,
          acceptTerms: s.accepted, termsVersionId: s.accepted ? terms?.id ?? null : null,
          guardian: needGuardian ? { name: s.guardian.name, phone: s.guardian.phone, consent: s.guardian.consent } : null,
          submissionKey: s.submissionKey, continuationToken: s.continuation?.token,
        },
      });
      go('payment', { paymentToken: r.token });
    } catch (e) { handleError(e); }
    finally { setBusy(false); }
  }

  function onLookupFound(r: LookupResult) {
    if (r.kind === 'membership') { go('payment', { flow: 'continue', paymentToken: r.token }); return; }
    const c = r as unknown as Continuation & { details: Details };
    const plan = cfg!.plans.find((p) => p.id === c.interestedPlanId) ?? null;
    go('continueSummary', {
      flow: 'continue', continuation: c, plan,
      details: { ...EMPTY_DETAILS, ...Object.fromEntries(Object.entries(c.details).map(([k, v]) => [k, v ?? ''])) } as Details,
    });
  }

  // ---------------- Render
  let body: React.ReactNode;
  switch (s.screen) {
    case 'welcome':
      body = <WelcomeScreen key="welcome" cfg={cfg} onJoin={() => go('plans', { flow: 'join' })} onEnquire={() => go('plans', { flow: 'enquiry' })} onReturning={() => go('lookup', { flow: 'continue' })} />;
      break;

    case 'plans':
      body = (
        <PlansScreen key="plans" cfg={cfg} mode={s.flow} selectedId={s.plan?.id ?? null} onSelect={choosePlan} onSkip={() => go('details', { plan: null })}
          header={header({ back: s.flow === 'continue' ? () => go('continueSummary') : reset })}
          notice={s.flow !== 'enquiry' && !terms ? <TermsPending /> : undefined} />
      );
      break;

    case 'continueSummary': {
      const c = s.continuation!;
      const changed = c.previousPrice && c.currentPrice && c.previousPrice.payablePaise !== c.currentPrice.payablePaise;
      body = (
        <Screen key="cs">
          {header({ back: () => go('lookup'), showProgress: false })}
          <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6">
            <H1>Welcome back, {c.firstName}</H1>
            <p className="text-xl text-fog-400">We found your enquiry <strong className="text-fog-100">{c.enquiryReference}</strong>. You won’t need to fill in everything again.</p>
            <div className="card flex flex-col gap-3 p-6 text-lg">
              {c.currentPrice ? (
                <div className="flex justify-between gap-4"><span className="text-fog-500">You were interested in</span><strong>{c.currentPrice.planName} · {formatINR(c.currentPrice.payablePaise)}</strong></div>
              ) : c.planNoLongerAvailable ? (
                <div className="text-[#F2D36B]">The plan you enquired about is no longer offered. Please choose from the current plans.</div>
              ) : <div className="text-fog-500">You did not choose a plan last time.</div>}
              {changed && (
                <div className="rounded-xl bg-[#2A2410] p-4 text-[17px] text-[#F2D36B]">
                  Price update: when you enquired, {c.previousPrice!.planName} was {formatINR(c.previousPrice!.payablePaise)}. The current price is {formatINR(c.currentPrice!.payablePaise)}.
                </div>
              )}
              {c.termsAcceptanceRequired && c.termsReason === 'UPDATED' && <div className="text-[17px] text-fog-300">Our terms and conditions have been updated since your visit — you’ll be asked to review them.</div>}
            </div>
            <div className="flex flex-wrap gap-4">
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
        <Screen key="details">
          {header({ back: () => go(s.flow === 'continue' && !s.plan ? 'continueSummary' : 'plans'), cancelLabel: s.flow === 'enquiry' ? 'Cancel enquiry' : 'Cancel registration' })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="grid flex-1 gap-10 lg:grid-cols-[340px_1fr]">
            <PlanSummary plan={s.plan} onChange={() => go('plans')} />
            <form className="flex min-w-0 flex-col gap-6" onSubmit={(e) => { e.preventDefault(); submitDetails(); }} noValidate>
              <div className="flex flex-col gap-1.5">
                <H1>{s.flow === 'continue' ? 'Confirm your details' : 'Tell us about you'}</H1>
                <p className="text-[17px] text-fog-500">Fields marked * are required. Your information stays on this gym’s computer.</p>
              </div>
              <DetailsForm cfg={cfg} flow={s.flow} details={s.details} setDetails={(d) => setS((p) => ({ ...p, details: d }))} startDate={s.startDate}
                setStartDate={(v) => setS((p) => ({ ...p, startDate: v }))} guardian={s.guardian} setGuardian={(g) => setS((p) => ({ ...p, guardian: g }))} errors={errors} />
              <div className="mt-auto flex justify-end">
                <BigButton type="submit">Continue to review <Icon name="next" className="h-[22px] w-[22px]" stroke={2.5} /></BigButton>
              </div>
            </form>
          </div>
        </Screen>
      );
      break;

    case 'review':
      body = (
        <Screen key="review">
          {header({ back: () => go('details'), cancelLabel: s.flow === 'enquiry' ? 'Cancel enquiry' : 'Cancel registration' })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="grid flex-1 gap-10 lg:grid-cols-[340px_1fr]">
            <PlanSummary plan={s.plan} />
            <div className="flex flex-col gap-6">
              <H1>Check your details</H1>
              <ReviewList cfg={cfg} details={s.details} startDate={s.startDate} plan={s.plan} flow={s.flow} guardian={s.guardian} onEdit={() => go('details')} />
              <div className="mt-auto flex justify-end">
                <BigButton onClick={continueFromReview} disabled={busy}>
                  {busy ? <Spinner /> : s.flow === 'enquiry' && !(cfg.enquiryRequiresTerms || terms) ? 'Submit enquiry' : 'Looks good — continue'}
                </BigButton>
              </div>
            </div>
          </div>
        </Screen>
      );
      break;

    case 'terms': {
      const isEnq = s.flow === 'enquiry';
      const blocked = !terms && (isJoin || cfg.enquiryRequiresTerms);
      body = (
        <Screen key="terms" className="!gap-5">
          {header({ back: () => go('review'), cancelLabel: isEnq ? 'Cancel enquiry' : 'Cancel registration' })}
          <div className="flex flex-wrap items-end justify-between gap-6">
            <H1>{terms?.title ?? 'Gym terms & conditions'}</H1>
            {terms && (
              <div className="flex gap-2.5 text-sm text-fog-300">
                <span className="rounded-[10px] border border-ink-700 bg-ink-850 px-3 py-2">Version {terms.version}</span>
                <span className="rounded-[10px] border border-ink-700 bg-ink-850 px-3 py-2">Effective {terms.effectiveDate}</span>
              </div>
            )}
          </div>
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          {!terms ? (
            <div className="flex flex-1 flex-col gap-5">
              <TermsPending />
              <p className="text-lg text-fog-400">{blocked ? 'Registration is locked until the gym owner publishes the official terms. Please ask at reception — staff can save your interest as an enquiry.' : ''}</p>
              {isEnq && !cfg.enquiryRequiresTerms && <div className="flex justify-end"><BigButton onClick={submitEnquiry} disabled={busy}>{busy ? <Spinner /> : 'Submit enquiry'}</BigButton></div>}
              {blocked && <div className="flex justify-end"><BigButton variant="secondary" onClick={reset}>Back to start</BigButton></div>}
            </div>
          ) : (
            <>
              <div ref={scrollTerms.ref} onScroll={scrollTerms.onScroll} className="card min-h-0 flex-1 overflow-y-auto px-8 py-7" style={{ maxHeight: 'calc(100dvh - 330px)' }} tabIndex={0} aria-label="Terms and conditions text">
                <TermsBody terms={terms} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-6">
                <label className={`flex flex-1 cursor-pointer items-center gap-4 rounded-2xl py-3.5 pl-3.5 pr-5 text-lg transition ${termsReminder && !s.accepted ? 'border-2 border-[#F0786A] bg-[#2A1714]' : 'border border-ink-700'}`}>
                  <input type="checkbox" checked={s.accepted} aria-invalid={termsReminder && !s.accepted} aria-describedby={termsReminder && !s.accepted ? 'terms-reminder' : undefined}
                    onChange={(e) => { setS((p) => ({ ...p, accepted: e.target.checked })); if (e.target.checked) setTermsReminder(false); }} className="h-8 w-8 flex-none accent-[rgb(var(--accent))]" />
                  I have read and accept the gym terms and conditions (v{terms.version}){guardianNeeded(cfg, s.details.dateOfBirth) === 'required' && !isEnq ? ', with my guardian’s consent' : ''}
                </label>
                <BigButton disabled={busy} onClick={() => {
                  // Terms must be accepted to continue; remind the customer instead of silently blocking.
                  if (!s.accepted) { setTermsReminder(true); return; }
                  if (isEnq) submitEnquiry(); else submitRegistration();
                }}>{busy ? <Spinner /> : isEnq ? 'Accept & submit enquiry' : 'Confirm & continue'}</BigButton>
              </div>
              {termsReminder && !s.accepted && (
                <p id="terms-reminder" role="alert" className="-mt-2 flex items-center gap-2 text-[17px] font-semibold text-[#F59A8F]">
                  <Icon name="alert" className="h-5 w-5" /> You missed this step — please tick the box to accept the terms and conditions before continuing.
                </p>
              )}
              {!scrollTerms.reachedEnd && <p className="-mt-2 text-sm text-fog-600">Scroll to read all terms.</p>}
            </>
          )}
        </Screen>
      );
      break;
    }

    case 'payment':
      body = <PaymentScreen key="payment" token={s.paymentToken!} header={header({ cancelLabel: 'Finish' })} onDone={reset} resetSeconds={cfg.kiosk.completionResetSeconds} />;
      break;

    case 'enquiryDone':
      body = <EnquiryDone key="done" r={s.enquiryResult!} onDone={reset} seconds={cfg.kiosk.completionResetSeconds} />;
      break;

    case 'lookup':
      body = <LookupScreen key="lookup" prefix={cfg.referencePrefix} header={header({ back: reset, showProgress: false })} onFound={onLookupFound} />;
      break;
  }

  return (
    <div className="kiosk min-h-[100dvh]">
      <AnimatePresence mode="wait">{body}</AnimatePresence>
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

function EnquiryDone({ r, onDone, seconds }: { r: { enquiryReference: string; firstName: string }; onDone: () => void; seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const t = setInterval(() => setLeft((v) => v - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (left <= 0) onDone(); }, [left, onDone]);
  return (
    <Screen className="items-center justify-center !gap-7 text-center">
      <div className="flex h-[120px] w-[120px] items-center justify-center rounded-full bg-accent text-ink-950"><Icon name="check" className="h-[60px] w-[60px]" stroke={3} /></div>
      <h1 className="font-display text-[80px] font-extrabold uppercase leading-[0.95]">Thanks, {r.firstName}!</h1>
      <p className="max-w-[720px] text-[21px] leading-relaxed text-fog-400">Your enquiry has been saved. When you are ready to join, return to this kiosk and select <strong className="text-fog-100">Already Enquired</strong> to continue.</p>
      <div className="flex flex-col items-center gap-2.5 rounded-3xl border border-dashed border-accent bg-ink-850 px-14 py-7">
        <div className="text-sm font-semibold tracking-[0.1em] text-fog-500">YOUR ENQUIRY REFERENCE</div>
        <div className="font-display text-[56px] font-extrabold leading-none tracking-wide text-accent md:text-[64px]">{r.enquiryReference}</div>
        <div className="text-[15px] text-fog-500">Take a photo of this, or ask reception to note it down.</div>
      </div>
      <BigButton onClick={onDone}>Done</BigButton>
      <div className="flex items-center gap-2.5 text-sm text-fog-600">
        <span className="inline-block h-1 w-[120px] overflow-hidden rounded-sm bg-ink-700"><span className="block h-full bg-fog-600 transition-all" style={{ width: `${Math.max(0, (left / seconds) * 100)}%` }} /></span>
        Returning to welcome screen in {Math.max(0, left)}s
      </div>
    </Screen>
  );
}

function hasEnteredData(s: State) {
  return !!(s.details.fullName || s.details.phone || s.details.email || s.plan || s.continuation);
}

function payloadDetails(d: Details) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) if (v && v.trim()) out[k] = v.trim();
  return out;
}
