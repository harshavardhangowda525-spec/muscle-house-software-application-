'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { api, ApiError, hexToRgbTriplet, newSubmissionKey } from '@/lib/api-client';
import { formatINR } from '@/lib/money';
import { todayISO } from '@/lib/dates';
import type { PlanDTO } from '@/lib/plan';
import {
  EMPTY_DETAILS, EMPTY_REQUIREMENT, isPT, type Continuation, type Details, type Flow, type Guardian, type KioskConfig, type Requirement, type Screen as ScreenName,
} from './types';
import { Backdrop, BigButton, Confetti, ErrorBanner, Eyebrow, H1, Icon, Modal, Progress, Screen, Spinner } from './ui';
import {
  DetailsForm, PlanSummary, PlansScreen, PriceListModal, RequirementForm, ReviewList, TermsBody, TermsPending, WelcomeScreen, guardianNeeded, useTermsScroll, validateDetails, validateRequirement, type FieldErrors,
} from './screens';
import { PaymentScreen } from './payment';
import { LookupScreen, type LookupResult } from './lookup';

const EMPTY_GUARDIAN: Guardian = { name: '', phone: '', consent: false };

interface State {
  screen: ScreenName;
  flow: Flow;
  /** Join: the gym membership chosen (null if only personal training). */
  plan: PlanDTO | null;
  /** Join: a personal-training package, on its own or together with the membership. */
  ptPlan: PlanDTO | null;
  ptInterested: boolean;
  details: Details;
  requirement: Requirement;
  startDate: string;
  guardian: Guardian;
  accepted: boolean;
  submissionKey: string;
  continuation: Continuation | null;
  paymentToken: string | null;
  enquiryResult: { enquiryReference: string; firstName: string } | null;
}

const fresh = (): State => ({
  screen: 'welcome', flow: 'join', plan: null, ptPlan: null, ptInterested: false, details: { ...EMPTY_DETAILS }, requirement: { ...EMPTY_REQUIREMENT }, startDate: todayISO(),
  guardian: { ...EMPTY_GUARDIAN }, accepted: false, submissionKey: newSubmissionKey(), continuation: null, paymentToken: null, enquiryResult: null,
});

export default function KioskApp() {
  const [cfg, setCfg] = useState<KioskConfig | null>(null);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [s, setS] = useState<State>(fresh);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [priceList, setPriceList] = useState(false);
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
    setErrors({}); setError(null); setBusy(false); setConfirmCancel(false); setPriceList(false); setIdleLeft(null); setTermsReminder(false);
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

  const go = (screen: ScreenName, patch: Partial<State> = {}) => { setError(null); setTermsReminder(false); setS((p) => ({ ...p, ...patch, screen })); window.scrollTo(0, 0); };

  if (!cfg) {
    return (
      <div className="kiosk flex min-h-[100dvh] flex-col items-center justify-center gap-6 p-10 text-center">
        <Backdrop />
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
  const isEnquiry = s.flow === 'enquiry';
  // Enquiries have no terms step (the gym's choice); terms are accepted when the customer joins.
  const termsNeeded = s.flow === 'continue' ? !!s.continuation?.termsAcceptanceRequired : true;
  const chosen = [s.plan, s.ptPlan].filter(Boolean) as PlanDTO[];
  const mainPlan = s.plan ?? s.ptPlan;
  const steps = isEnquiry
    ? ['Your requirement']
    : ['Plan', 'Personal details', 'Check details', ...(termsNeeded ? ['Terms'] : []), 'Payment'];
  const stepIndex: Record<string, number> = isEnquiry
    ? { requirement: 1 }
    : { plans: 1, details: 2, review: 3, terms: 4, payment: steps.length };
  const cancelLabel = isEnquiry ? 'Cancel enquiry' : 'Cancel registration';

  const header = (opts: { back?: () => void; showProgress?: boolean; cancelLabel?: string } = {}) => (
    <header className="relative z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
      <div>
        {opts.back && (
          <motion.button type="button" onClick={opts.back} whileTap={{ scale: 0.95 }} className="glass inline-flex h-14 items-center gap-2.5 rounded-2xl px-5 text-lg font-semibold">
            <Icon name="back" className="h-[22px] w-[22px]" stroke={2.5} /> Back
          </motion.button>
        )}
      </div>
      {opts.showProgress !== false && stepIndex[s.screen] ? <Progress step={stepIndex[s.screen]} total={steps.length} label={steps[stepIndex[s.screen] - 1]} /> : <span />}
      <div className="flex justify-end">
        <button type="button" onClick={() => (hasEnteredData(s) ? setConfirmCancel(true) : reset())} className="inline-flex h-14 items-center rounded-2xl px-5 text-lg font-semibold text-fog-400">
          {opts.cancelLabel ?? 'Cancel'}
        </button>
      </div>
    </header>
  );

  // ---------------- Actions
  function continueFromPlans() {
    if (isEnquiry) {
      go('requirement', {
        requirement: { ...s.requirement, planId: s.plan && !isPT(s.plan) ? s.plan.id : s.requirement.planId, wantsPT: s.ptInterested ? 'yes' : s.requirement.wantsPT },
      });
      return;
    }
    if (s.plan || s.ptPlan) go('details');
  }

  /** Bring the first field that needs attention into view, so a tap on Continue never seems to do nothing. */
  function showFieldErrors(e: FieldErrors) {
    setErrors(e);
    const n = Object.keys(e).length;
    if (!n) return false;
    setError(n === 1 ? 'Please check the highlighted field.' : `Please check the ${n} highlighted fields.`);
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>('[aria-invalid="true"]');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus({ preventScroll: true });
    }, 60);
    return true;
  }

  function submitRequirement() {
    if (showFieldErrors(validateRequirement(s.details, s.requirement))) return;
    setError(null);
    submitEnquiry();
  }

  function submitDetails() {
    const e = validateDetails(cfg!, s.details, { startDate: s.startDate, requireStart: cfg!.formFields.preferredStartDate.enabled && cfg!.formFields.preferredStartDate.required, guardian: s.guardian });
    const g = guardianNeeded(cfg!, s.details.dateOfBirth);
    if (showFieldErrors(e)) return;
    if (g === 'not-allowed' || g === 'too-young') { setError('Please ask at reception — see the note below the form.'); return; }
    go('review');
  }

  async function continueFromReview() {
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
        const k = i.path.replace(/^details\./, '').replace(/^wantsPersonalTraining$/, 'wantsPT') as keyof FieldErrors;
        fe[k] = i.message;
      }
      setErrors(fe);
      go(isEnquiry ? 'requirement' : 'details');
    }
    setError(err.message);
    if (err.code === 'TERMS_CHANGED' || err.code === 'PLAN_UNAVAILABLE') loadConfig();
  }

  async function submitEnquiry() {
    if (busy) return;
    setBusy(true); setError(null);
    const r0 = s.requirement;
    try {
      const r = await api<{ enquiryReference: string; firstName: string }>('/api/kiosk/enquiries', {
        body: {
          details: { fullName: s.details.fullName.trim(), phone: s.details.phone.trim(), gender: s.details.gender || undefined },
          planId: r0.planId || null, wantsPersonalTraining: r0.wantsPT === 'yes', leadSource: r0.leadSource || undefined, comments: r0.comments.trim() || undefined,
          submissionKey: s.submissionKey,
        },
      });
      go('enquiryDone', { enquiryResult: r });
    } catch (e) { handleError(e); }
    finally { setBusy(false); }
  }

  async function submitRegistration() {
    if (busy || !mainPlan) return;
    setBusy(true); setError(null);
    try {
      const needGuardian = guardianNeeded(cfg!, s.details.dateOfBirth) === 'required';
      const r = await api<{ membershipReference: string; token: string }>('/api/kiosk/registrations', {
        body: {
          details: payloadDetails(s.details), planId: mainPlan.id, addOnPlanIds: s.plan && s.ptPlan ? [s.ptPlan.id] : [], startDate: s.startDate,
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
    const c = r as unknown as Continuation & { details: Record<string, string | null> };
    const plan = cfg!.plans.find((p) => p.id === c.interestedPlanId) ?? null;
    const details = { ...EMPTY_DETAILS, ...Object.fromEntries(Object.entries(c.details).map(([k, v]) => [k, v ?? ''])) } as Details;
    // Straight into the JOIN THE GYM flow, with their details already filled in.
    go('plans', { flow: 'continue', continuation: c, plan: plan && !isPT(plan) ? plan : null, ptPlan: plan && isPT(plan) ? plan : null, details, startDate: todayISO() });
  }

  // ---------------- Render
  let body: React.ReactNode;
  switch (s.screen) {
    case 'welcome':
      body = <WelcomeScreen key="welcome" cfg={cfg} onJoin={() => go('plans', { flow: 'join', startDate: todayISO() })} onEnquire={() => go('requirement', { flow: 'enquiry' })} onReturning={() => go('lookup', { flow: 'continue' })} />;
      break;

    case 'plans':
      body = (
        <PlansScreen key="plans" cfg={cfg} mode={s.flow} selectedId={s.plan?.id ?? null} ptId={s.ptPlan?.id ?? null} ptInterested={s.ptInterested}
          onSelect={(p) => setS((prev) => ({ ...prev, plan: p }))} onSelectPT={(p) => setS((prev) => ({ ...prev, ptPlan: p }))} onTogglePT={() => setS((prev) => ({ ...prev, ptInterested: !prev.ptInterested }))} onContinue={continueFromPlans}
          header={header({ back: s.flow === 'continue' ? () => go('lookup') : reset, cancelLabel: s.flow === 'join' ? 'Cancel' : isEnquiry ? cancelLabel : 'Cancel' })}
          notice={<>
            {s.flow === 'continue' && s.continuation && <WelcomeBack c={s.continuation} />}
            {!isEnquiry && !terms && <TermsPending />}
          </>} />
      );
      break;

    case 'requirement':
      body = (
        <Screen key="requirement">
          {header({ back: reset, cancelLabel })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <form className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-6" onSubmit={(e) => { e.preventDefault(); submitRequirement(); }} noValidate>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-col gap-1.5">
                <H1>Tell us about your <span className="lime-text">requirement</span></H1>
                <p className="text-[17px] text-fog-500">Fields marked <span className="text-accent">*</span> are required. Your information stays on this gym’s computer.</p>
              </div>
              {cfg.plans.length > 0 && (
                <motion.button type="button" onClick={() => setPriceList(true)} whileTap={{ scale: 0.96 }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                  className="sheen ring-gold glass inline-flex h-16 flex-none items-center gap-3 rounded-2xl px-6 text-lg font-bold text-gold">
                  <Icon name="doc" className="h-6 w-6" /> View price list
                </motion.button>
              )}
            </div>
            <RequirementForm cfg={cfg} details={s.details} setDetails={(d) => setS((p) => ({ ...p, details: d }))} req={s.requirement} setReq={(r) => setS((p) => ({ ...p, requirement: r }))} errors={errors} />
            <div className="mt-auto flex justify-end">
              <BigButton type="submit" disabled={busy}>{busy ? <Spinner /> : <><Icon name="check" className="h-6 w-6" stroke={3} /> Submit enquiry</>}</BigButton>
            </div>
          </form>
          <AnimatePresence>
            {priceList && (
              <PriceListModal key="prices" cfg={cfg} selectedPlanId={s.requirement.planId} wantsPT={s.requirement.wantsPT === 'yes'} onClose={() => setPriceList(false)}
                onPick={(p) => setS((prev) => ({ ...prev, requirement: isPT(p)
                  ? { ...prev.requirement, wantsPT: prev.requirement.wantsPT === 'yes' ? '' : 'yes' }
                  : { ...prev.requirement, planId: prev.requirement.planId === p.id ? '' : p.id } }))} />
            )}
          </AnimatePresence>
        </Screen>
      );
      break;

    case 'details':
      body = (
        <Screen key="details">
          {header({ back: () => go('plans'), cancelLabel })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <form className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-6" onSubmit={(e) => { e.preventDefault(); submitDetails(); }} noValidate>
            <div className="flex flex-col gap-1.5">
              <Eyebrow className="!text-accent">Join the gym</Eyebrow>
              <H1>{s.flow === 'continue' ? <>Confirm your <span className="lime-text">details</span></> : <>Your personal <span className="lime-text">details</span></>}</H1>
              <p className="text-[17px] text-fog-500">Fields marked <span className="text-accent">*</span> are required. Your information stays on this gym’s computer.</p>
            </div>
            <DetailsForm cfg={cfg} details={s.details} setDetails={(d) => setS((p) => ({ ...p, details: d }))} startDate={s.startDate}
              setStartDate={(v) => setS((p) => ({ ...p, startDate: v }))} guardian={s.guardian} setGuardian={(g) => setS((p) => ({ ...p, guardian: g }))} errors={errors} />
            <div className="mt-auto flex justify-end">
              <BigButton type="submit">Continue <Icon name="next" className="h-[22px] w-[22px]" stroke={2.5} /></BigButton>
            </div>
          </form>
        </Screen>
      );
      break;

    case 'review':
      body = (
        <Screen key="review">
          {header({ back: () => go('details'), cancelLabel })}
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="grid flex-1 gap-10 lg:grid-cols-[380px_1fr]">
            <PlanSummary plans={chosen} onChange={() => go('plans')} />
            <div className="flex flex-col gap-6">
              <H1>Check your <span className="lime-text">details</span></H1>
              <ReviewList cfg={cfg} details={s.details} startDate={s.startDate} guardian={s.guardian} onEdit={() => go('details')} />
              <div className="mt-auto flex justify-end">
                <BigButton onClick={continueFromReview} disabled={busy}>{busy ? <Spinner /> : <>Looks good — continue <Icon name="next" className="h-[22px] w-[22px]" stroke={2.5} /></>}</BigButton>
              </div>
            </div>
          </div>
        </Screen>
      );
      break;

    case 'terms': {
      const blocked = !terms;
      body = (
        <Screen key="terms" className="!gap-5">
          {header({ back: () => go('review'), cancelLabel })}
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-col gap-1.5">
              <H1>Terms &amp; <span className="lime-text">conditions</span></H1>
              <p className="text-[17px] text-fog-400">Please read all the terms &amp; conditions and accept them to continue.</p>
            </div>
            {terms && (
              <div className="flex gap-2.5 text-sm text-fog-300">
                <span className="glass rounded-[10px] px-3 py-2">Version {terms.version}</span>
                <span className="glass rounded-[10px] px-3 py-2">Effective {terms.effectiveDate}</span>
              </div>
            )}
          </div>
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          {!terms ? (
            <div className="flex flex-1 flex-col gap-5">
              <TermsPending />
              <p className="text-lg text-fog-400">{blocked ? 'Registration is locked until the gym owner publishes the official terms. Please ask at reception — staff can save your interest as an enquiry.' : ''}</p>
              {blocked && <div className="flex justify-end"><BigButton variant="secondary" onClick={reset}>Back to start</BigButton></div>}
            </div>
          ) : (
            <>
              <div className="relative min-h-0 flex-1">
                <div ref={scrollTerms.ref} onScroll={scrollTerms.onScroll} className="glass h-full overflow-y-auto rounded-[28px] px-8 py-7" style={{ maxHeight: 'calc(100dvh - 350px)' }} tabIndex={0} aria-label="Terms and conditions text">
                  <TermsBody terms={terms} plans={chosen} />
                </div>
                {!scrollTerms.reachedEnd && <div aria-hidden="true" className="pointer-events-none absolute inset-x-px bottom-px h-20 rounded-b-[28px] bg-gradient-to-t from-ink-950/90 to-transparent" />}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-6">
                <motion.label animate={termsReminder && !s.accepted ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.45 }}
                  className={`flex flex-1 cursor-pointer items-center gap-4 rounded-2xl py-3.5 pl-3.5 pr-5 text-lg transition-colors ${termsReminder && !s.accepted ? 'border-2 border-[#F0786A] bg-[#2A1714]' : s.accepted ? 'border border-accent/50 bg-accent/[0.07]' : 'glass'}`}>
                  <input type="checkbox" checked={s.accepted} aria-invalid={termsReminder && !s.accepted} aria-describedby={termsReminder && !s.accepted ? 'terms-reminder' : undefined}
                    onChange={(e) => { setS((p) => ({ ...p, accepted: e.target.checked })); if (e.target.checked) setTermsReminder(false); }} className="h-8 w-8 flex-none accent-[rgb(var(--accent))]" />
                  I have read and accept the gym terms and conditions (v{terms.version}){chosen.some((p) => p.conditions.length) ? ' and the package terms' : ''}{guardianNeeded(cfg, s.details.dateOfBirth) === 'required' ? ', with my guardian’s consent' : ''}
                </motion.label>
                <BigButton disabled={busy} onClick={() => {
                  // Terms must be accepted to continue; remind the customer instead of silently blocking.
                  if (!s.accepted) { setTermsReminder(true); return; }
                  submitRegistration();
                }}>{busy ? <Spinner /> : <><Icon name="check" className="h-6 w-6" stroke={3} /> Accept &amp; continue</>}</BigButton>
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
    <MotionConfig reducedMotion="user">
      <div className="kiosk min-h-[100dvh]">
        <Backdrop />
        <AnimatePresence mode="wait">{body}</AnimatePresence>
        <AnimatePresence>
          {confirmCancel && (
            <Modal labelledBy="cx-title">
              <h2 id="cx-title" className="font-display text-[40px] font-extrabold uppercase leading-none">Discard your details?</h2>
              <p className="text-lg text-fog-400">Everything you entered will be cleared from this screen.</p>
              <div className="flex w-full gap-3.5">
                <button type="button" onClick={() => setConfirmCancel(false)} className="h-[68px] flex-1 rounded-[18px] border border-white/10 text-lg font-semibold">Keep going</button>
                <button type="button" onClick={reset} className="h-[68px] flex-1 rounded-[18px] bg-[#F0786A] text-lg font-bold text-ink-950">Discard</button>
              </div>
            </Modal>
          )}
          {idleLeft !== null && (
            <Modal labelledBy="idle-title">
              <div className="relative flex h-32 w-32 items-center justify-center">
                <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
                  <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="6" />
                  <circle cx="50" cy="50" r="45" fill="none" stroke="rgb(var(--accent))" strokeWidth="6" strokeLinecap="round" strokeDasharray={282.7}
                    strokeDashoffset={282.7 * (1 - idleLeft / cfg.kiosk.warningSeconds)} style={{ transition: 'stroke-dashoffset 1s linear' }} />
                </svg>
                <span className="font-display text-[56px] font-extrabold">{idleLeft}</span>
              </div>
              <h2 id="idle-title" className="font-display text-[44px] font-extrabold uppercase leading-none">Still there?</h2>
              <p className="text-lg leading-relaxed text-fog-400">For your privacy, this form will be cleared and the kiosk will return to the welcome screen.</p>
              <div className="flex w-full gap-3.5">
                <button type="button" onClick={reset} className="h-[68px] flex-1 rounded-[18px] border border-white/10 text-lg font-semibold">Start over</button>
                <button type="button" onClick={() => { lastActivity.current = Date.now(); setIdleLeft(null); }} className="h-[68px] flex-[1.4] rounded-[18px] bg-accent text-lg font-bold text-ink-950">I’m still here</button>
              </div>
            </Modal>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

function WelcomeBack({ c }: { c: Continuation }) {
  const changed = c.previousPrice && c.currentPrice && c.previousPrice.payablePaise !== c.currentPrice.payablePaise;
  return (
    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="glass ring-lime flex flex-col gap-2 rounded-[24px] px-6 py-5">
      <div className="flex flex-wrap items-center gap-3 text-xl">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-ink-950"><Icon name="user" className="h-5 w-5" stroke={2.6} /></span>
        <span>Welcome back, <strong className="text-accent">{c.firstName}</strong>! We found your enquiry <strong>{c.enquiryReference}</strong> — your details are already filled in.</span>
      </div>
      <div className="pl-[52px] text-[17px] text-fog-400">
        {c.currentPrice ? <>You were interested in <strong className="text-fog-100">{c.currentPrice.planName} · {formatINR(c.currentPrice.payablePaise)}</strong>. It’s selected below — tap Continue, or choose another plan.</>
          : c.planNoLongerAvailable ? <span className="text-[#F2D36B]">The plan you enquired about is no longer offered. Please choose from the current plans.</span>
          : 'Choose your plan below to join.'}
        {c.wantsPersonalTraining && <> You also asked about <strong className="text-fog-100">personal training</strong>.</>}
      </div>
      {changed && (
        <div className="ml-[52px] rounded-xl bg-[#2A2410] p-3.5 text-[16px] text-[#F2D36B]">
          Price update: when you enquired, {c.previousPrice!.planName} was {formatINR(c.previousPrice!.payablePaise)}. The current price is {formatINR(c.currentPrice!.payablePaise)}.
        </div>
      )}
      {c.termsAcceptanceRequired && c.termsReason === 'UPDATED' && <div className="pl-[52px] text-[16px] text-fog-300">Our terms and conditions have been updated since your visit — you’ll be asked to review them.</div>}
    </motion.div>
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
      <Confetti count={36} />
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }}
        className="flex h-[124px] w-[124px] items-center justify-center rounded-full bg-accent text-ink-950 shadow-[0_0_80px_rgb(var(--accent)/0.55)]">
        <Icon name="check" className="h-[62px] w-[62px]" stroke={3} />
      </motion.div>
      <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="font-display text-[84px] font-extrabold uppercase leading-[0.95]">
        Thank you, <span className="lime-text">{r.firstName}!</span>
      </motion.h1>
      <p className="max-w-[720px] text-[21px] leading-relaxed text-fog-400">Your enquiry has been saved — our team will get in touch with you. When you are ready to join, come back to this screen, tap <strong className="text-fog-100">Already enquired?</strong> and enter your mobile number.</p>
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }} className="glass ring-lime flex flex-col items-center gap-2.5 rounded-3xl px-14 py-7">
        <Eyebrow>Your reference ID · optional</Eyebrow>
        <div className="font-display text-[56px] font-extrabold leading-none tracking-wide text-accent md:text-[64px]">{r.enquiryReference}</div>
        <div className="text-[15px] text-fog-500">No need to remember it — your mobile number is enough to continue.</div>
      </motion.div>
      <BigButton onClick={onDone} className="min-w-[240px]">Done</BigButton>
      <div className="flex items-center gap-2.5 text-sm text-fog-600">
        <span className="inline-block h-1 w-[120px] overflow-hidden rounded-sm bg-white/10"><span className="block h-full bg-fog-600 transition-all" style={{ width: `${Math.max(0, (left / seconds) * 100)}%` }} /></span>
        Returning to welcome screen in {Math.max(0, left)}s
      </div>
    </Screen>
  );
}

function hasEnteredData(s: State) {
  return !!(s.details.fullName || s.details.phone || s.details.email || s.plan || s.ptPlan || s.ptInterested || s.continuation);
}

function payloadDetails(d: Details) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) if (v && v.trim()) out[k] = v.trim();
  return out;
}
