'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, ApiError } from '@/lib/api-client';
import { BigButton, ErrorBanner, H1, Icon, Screen, Spinner, rise, stagger } from './ui';

export type LookupResult =
  | ({ kind: 'enquiry'; token: string; enquiryReference: string; firstName: string; details: Record<string, string> } & Record<string, unknown>)
  | { kind: 'membership'; token: string; membershipReference: string; firstName: string; status: string };

/**
 * "Already enquired?" — the customer just enters their mobile number and taps Find.
 * The reference ID is optional: only needed if they prefer it, or share a number with someone else.
 */
export function LookupScreen({ prefix, header, onFound }: { prefix: string; header: React.ReactNode; onFound: (r: LookupResult) => void }) {
  const [phone, setPhone] = useState('');
  const [refKind, setRefKind] = useState<'ENQ' | 'MEM'>('ENQ');
  const [ref, setRef] = useState('');
  const [focus, setFocus] = useState<'phone' | 'ref'>('phone');
  const [showRef, setShowRef] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fmtRef = (digits: string) => (digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4, 10)}` : digits);
  const press = (k: string) => {
    setError(null);
    if (focus === 'phone') {
      setPhone((p) => (k === 'del' ? p.slice(0, -1) : k === 'clear' ? '' : (p + k).slice(0, 10)));
    } else {
      setRef((r) => {
        const d = r.replace(/\D/g, '');
        const nd = k === 'del' ? d.slice(0, -1) : k === 'clear' ? '' : (d + k).slice(0, 10);
        return fmtRef(nd);
      });
    }
  };

  async function submit() {
    setError(null);
    const hasPhone = phone.length > 0;
    const hasRef = showRef && ref.length > 0;
    if (!hasPhone && !hasRef) { setError('Enter the mobile number you gave us.'); setFocus('phone'); return; }
    if (hasPhone && phone.length !== 10) { setError('Enter your 10-digit mobile number.'); setFocus('phone'); return; }
    if (hasRef && !/^\d{4}-\d{4,6}$/.test(ref)) { setError('Enter the reference ID, for example 2026-0018.'); setFocus('ref'); return; }
    setBusy(true);
    try {
      const r = await api<LookupResult>('/api/kiosk/lookup', {
        body: { phone: hasPhone ? phone : undefined, reference: hasRef ? `${prefix}-${refKind}-${ref}` : undefined },
      });
      onFound(r);
    } catch (e) {
      setError((e as ApiError).message);
    } finally { setBusy(false); }
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'];
  const box = (on: boolean) => `flex h-[76px] overflow-hidden rounded-2xl bg-black/30 transition-shadow ${on ? 'border-2 border-accent shadow-[0_0_0_5px_rgb(var(--accent)/0.14)]' : 'border border-white/10'}`;
  return (
    <Screen>
      {header}
      <div className="grid flex-1 items-center gap-14 lg:grid-cols-[1fr_440px]">
        <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-6">
          <motion.div variants={rise} className="flex flex-col gap-2.5">
            <H1 className="md:!text-7xl">Already <span className="lime-text">enquired?</span></H1>
            <p className="text-[19px] leading-relaxed text-fog-400">Just enter the <strong className="text-fog-100">mobile number</strong> you gave us and tap Find — your enquiry comes right up and we’ll take you straight to joining.</p>
          </motion.div>
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <motion.div variants={rise} className="flex flex-col gap-2">
            <label htmlFor="lk-phone" className="flex items-center gap-2 text-base font-semibold"><Icon name="phone" className="h-[18px] w-[18px] text-accent" /> Mobile number</label>
            <div className={box(focus === 'phone')} onClick={() => setFocus('phone')}>
              <span className="flex items-center border-r border-white/10 px-[18px] text-[22px] text-fog-500">+91</span>
              <input id="lk-phone" value={phone} inputMode="numeric" placeholder="98450 12345" onFocus={() => setFocus('phone')} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="min-w-0 flex-1 bg-transparent px-[18px] text-[26px] tracking-[0.08em] outline-none placeholder:text-fog-700" autoComplete="off" />
            </div>
          </motion.div>
          <motion.div variants={rise} className="flex flex-col gap-2">
            <button type="button" aria-expanded={showRef} aria-controls="lk-ref-panel"
              onClick={() => { setShowRef((v) => { if (v) { setRef(''); setFocus('phone'); } else setFocus('ref'); return !v; }); setError(null); }}
              className="flex w-fit items-center gap-2 rounded-full border border-white/10 px-4 py-2.5 text-[15px] font-semibold text-fog-300 transition-colors hover:border-white/25">
              <Icon name={showRef ? 'x' : 'hash'} className="h-4 w-4 text-accent" /> {showRef ? 'Use mobile number only' : 'Have a reference ID?'} <span className="font-medium text-fog-600">(optional)</span>
            </button>
            <AnimatePresence initial={false}>
              {showRef && (
                <motion.div id="lk-ref-panel" key="ref" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                  <div className="flex flex-col gap-2 pt-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="lk-ref" className="flex items-center gap-2 text-base font-semibold">Reference ID <span className="font-medium text-fog-600">(optional)</span></label>
                      <div className="flex rounded-xl border border-white/10 p-1 text-sm" role="radiogroup" aria-label="Reference type">
                        {(['ENQ', 'MEM'] as const).map((k) => (
                          <button key={k} type="button" role="radio" aria-checked={refKind === k} onClick={() => setRefKind(k)}
                            className={`relative rounded-lg px-3 py-2 font-semibold ${refKind === k ? 'text-fog-100' : 'text-fog-500'}`}>
                            {refKind === k && <motion.span layoutId="refkind" className="absolute inset-0 -z-[1] rounded-lg bg-white/10" />}
                            {k === 'ENQ' ? 'Enquiry' : 'Registration'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className={box(focus === 'ref')} onClick={() => setFocus('ref')}>
                      <span className="flex items-center border-r border-white/10 px-[18px] text-[20px] text-fog-500">{prefix}-{refKind}-</span>
                      <input id="lk-ref" value={ref} inputMode="numeric" placeholder="2026-0018" onFocus={() => setFocus('ref')} onChange={(e) => setRef(fmtRef(e.target.value.replace(/\D/g, '').slice(0, 10)))}
                        className="min-w-0 flex-1 bg-transparent px-[18px] text-[26px] tracking-[0.08em] outline-none placeholder:text-fog-700" autoComplete="off" />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
          <motion.div variants={rise} className="flex flex-wrap items-center gap-5">
            <BigButton onClick={submit} disabled={busy} className="min-w-[220px]">{busy ? <Spinner /> : <><Icon name="search" className="h-6 w-6" stroke={2.6} /> Find</>}</BigButton>
            <span className="text-[15px] text-fog-500">Can’t find it? <strong className="text-fog-100">Ask reception</strong> — staff can look it up for you.</span>
          </motion.div>
        </motion.div>
        <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.5, delay: 0.15 }} className="glass flex flex-col gap-4 rounded-[32px] p-6">
          <div className="flex items-center justify-between px-1 text-sm font-semibold uppercase tracking-[0.14em] text-fog-500">
            <span>Keypad</span><span className="text-accent">{focus === 'phone' ? 'Mobile number' : 'Reference ID'}</span>
          </div>
          <div className="grid grid-cols-3 gap-3.5">
            {keys.map((k) => (
              <motion.button key={k} type="button" onClick={() => press(k)} whileTap={{ scale: 0.92 }} aria-label={k === 'del' ? 'Delete last digit' : k === 'clear' ? 'Clear field' : k}
                className="flex h-[84px] items-center justify-center rounded-[20px] border border-white/[0.06] bg-white/[0.05] text-[34px] font-semibold active:bg-accent active:text-ink-950">
                {k === 'del' ? <Icon name="backspace" className="h-8 w-8" /> : k === 'clear' ? <span className="text-xl">Clear</span> : k}
              </motion.button>
            ))}
          </div>
        </motion.div>
      </div>
      <div className="flex items-center gap-2 text-[15px] text-fog-500"><Icon name="lock" className="h-[18px] w-[18px]" /> Only the details needed to continue are shown. Too many attempts lock this screen for your security.</div>
    </Screen>
  );
}
