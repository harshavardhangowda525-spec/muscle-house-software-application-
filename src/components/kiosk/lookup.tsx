'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api-client';
import { BigButton, ErrorBanner, H1, Icon, Screen, Spinner } from './ui';

export type LookupResult =
  | ({ kind: 'enquiry'; token: string; enquiryReference: string; firstName: string; details: Record<string, string> } & Record<string, unknown>)
  | { kind: 'membership'; token: string; membershipReference: string; firstName: string; status: string };

/** Returning customers: mobile number OR reference (reference is optional). */
export function LookupScreen({ prefix, header, onFound }: { prefix: string; header: React.ReactNode; onFound: (r: LookupResult) => void }) {
  const [phone, setPhone] = useState('');
  const [refKind, setRefKind] = useState<'ENQ' | 'MEM'>('ENQ');
  const [ref, setRef] = useState('');
  const [focus, setFocus] = useState<'phone' | 'ref'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fmtRef = (digits: string) => (digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4, 10)}` : digits);
  const press = (k: string) => {
    setError(null);
    if (focus === 'phone') setPhone((p) => (k === 'del' ? p.slice(0, -1) : k === 'clear' ? '' : (p + k).slice(0, 10)));
    else setRef((r) => { const d = r.replace(/\D/g, ''); return fmtRef(k === 'del' ? d.slice(0, -1) : k === 'clear' ? '' : (d + k).slice(0, 10)); });
  };

  async function submit() {
    setError(null);
    const hasRef = /^\d{4}-\d{4,6}$/.test(ref);
    if (!hasRef && phone.length !== 10) { setError('Enter your 10-digit mobile number, or your reference ID.'); setFocus('phone'); return; }
    setBusy(true);
    try {
      const body = hasRef ? { reference: `${prefix}-${refKind}-${ref}`, ...(phone.length === 10 ? { phone } : {}) } : { phone };
      onFound(await api<LookupResult>('/api/kiosk/lookup', { body }));
    } catch (e) { setError((e as ApiError).message); }
    finally { setBusy(false); }
  }

  const box = (on: boolean) => `flex h-[74px] w-full overflow-hidden rounded-[18px] bg-ink-850 text-left transition ${on ? 'border-2 border-accent shadow-[0_0_0_5px_rgb(var(--accent)/.1)]' : 'border border-ink-700'}`;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'];
  return (
    <Screen>
      {header}
      <div className="grid flex-1 items-center gap-14 lg:grid-cols-[1fr_400px]">
        <div className="flex flex-col gap-5">
          <div className="mh-rise flex flex-col gap-2">
            <H1 className="md:!text-[76px]">Welcome back</H1>
            <p className="text-[19px] text-fog-400">Enter your mobile number — or your reference ID if you have one.</p>
          </div>
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="mh-rise flex flex-col gap-2" style={{ animationDelay: '.1s' }}>
            <label htmlFor="lk-phone" className="text-base font-semibold">Mobile number</label>
            <div className={box(focus === 'phone')}>
              <span className="flex items-center border-r border-ink-700 px-[18px] text-[22px] text-fog-500">+91</span>
              <input id="lk-phone" value={phone.length > 5 ? `${phone.slice(0, 5)} ${phone.slice(5)}` : phone} inputMode="numeric" onFocus={() => setFocus('phone')}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} autoComplete="off"
                className="min-w-0 flex-1 bg-transparent px-[18px] text-[26px] tracking-wider outline-none" />
            </div>
          </div>
          <div className="mh-rise flex items-center gap-4 text-[15px] font-bold tracking-[0.1em] text-fog-600" style={{ animationDelay: '.15s' }}>
            <span className="h-px flex-1 bg-ink-700" />OR<span className="h-px flex-1 bg-ink-700" />
          </div>
          <div className="mh-rise flex flex-col gap-2" style={{ animationDelay: '.2s' }}>
            <div className="flex items-center justify-between">
              <label htmlFor="lk-ref" className="text-base font-semibold">Reference ID <span className="font-medium text-fog-600">(optional)</span></label>
              <div className="flex rounded-xl border border-ink-700 p-1 text-sm" role="radiogroup" aria-label="Reference type">
                {(['ENQ', 'MEM'] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={refKind === k} onClick={() => setRefKind(k)}
                    className={`rounded-lg px-3 py-2 font-semibold ${refKind === k ? 'bg-ink-750 text-fog-100' : 'text-fog-500'}`}>{k === 'ENQ' ? 'Enquiry' : 'Registration'}</button>
                ))}
              </div>
            </div>
            <div className={box(focus === 'ref')}>
              <span className="flex items-center border-r border-ink-700 px-[18px] text-[22px] text-fog-500">{prefix}-{refKind}-</span>
              <input id="lk-ref" value={ref} inputMode="numeric" placeholder="2026-0018" onFocus={() => setFocus('ref')}
                onChange={(e) => setRef(fmtRef(e.target.value.replace(/\D/g, '').slice(0, 10)))} autoComplete="off"
                className="min-w-0 flex-1 bg-transparent px-[18px] text-[26px] tracking-wider outline-none" />
            </div>
          </div>
          <div className="mh-rise flex flex-wrap items-center gap-5" style={{ animationDelay: '.25s' }}>
            <BigButton onClick={submit} disabled={busy} className="px-12 shadow-[0_18px_50px_-18px_rgb(var(--accent)/.6)]">{busy ? <Spinner /> : <>Find <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg></>}</BigButton>
            <span className="max-w-[380px] text-[15px] leading-snug text-fog-500">We’ll show what you enquired about, then you can continue joining. Need help? <strong className="text-fog-100">Ask reception.</strong></span>
          </div>
        </div>
        <div className="mh-rise grid grid-cols-3 gap-3.5 rounded-[30px] border border-ink-700 bg-ink-850/85 p-6" style={{ animationDelay: '.2s' }}>
          {keys.map((k) => (
            <button key={k} type="button" onClick={() => press(k)} aria-label={k === 'del' ? 'Delete last digit' : k === 'clear' ? 'Clear field' : k}
              className="flex h-[88px] items-center justify-center rounded-[20px] bg-ink-750 text-[34px] font-semibold transition active:scale-95 active:bg-ink-600">
              {k === 'del' ? <Icon name="backspace" className="h-8 w-8" /> : k === 'clear' ? <span className="text-xl">Clear</span> : k}
            </button>
          ))}
        </div>
      </div>
    </Screen>
  );
}
