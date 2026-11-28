'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api-client';
import { BigButton, ErrorBanner, H1, Icon, Screen, Spinner } from './ui';

export type LookupResult =
  | ({ kind: 'enquiry'; token: string; enquiryReference: string; firstName: string; details: Record<string, string> } & Record<string, unknown>)
  | { kind: 'membership'; token: string; membershipReference: string; firstName: string; status: string };

export function LookupScreen({ prefix, header, onFound }: { prefix: string; header: React.ReactNode; onFound: (r: LookupResult) => void }) {
  const [phone, setPhone] = useState('');
  const [refKind, setRefKind] = useState<'ENQ' | 'MEM'>('ENQ');
  const [ref, setRef] = useState('');
  const [focus, setFocus] = useState<'phone' | 'ref'>('phone');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fmtRef = (digits: string) => (digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4, 10)}` : digits);
  const press = (k: string) => {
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
    if (phone.length !== 10) { setError('Enter your 10-digit mobile number.'); setFocus('phone'); return; }
    if (!/^\d{4}-\d{4,6}$/.test(ref)) { setError('Enter the reference number, for example 2026-0018.'); setFocus('ref'); return; }
    setBusy(true);
    try {
      const r = await api<LookupResult>('/api/kiosk/lookup', { body: { phone, reference: `${prefix}-${refKind}-${ref}` } });
      onFound(r);
    } catch (e) {
      setError((e as ApiError).message);
    } finally { setBusy(false); }
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'];
  return (
    <Screen>
      {header}
      <div className="grid flex-1 items-center gap-14 lg:grid-cols-[1fr_420px]">
        <div className="flex flex-col gap-7">
          <div className="flex flex-col gap-2.5">
            <H1 className="md:!text-7xl">Welcome back</H1>
            <p className="text-[19px] leading-relaxed text-fog-400">Enter the mobile number you used and the reference from your confirmation screen.</p>
          </div>
          {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
          <div className="flex flex-col gap-2">
            <label htmlFor="lk-phone" className="text-base font-semibold">Mobile number</label>
            <div className={`flex h-[72px] overflow-hidden rounded-2xl bg-ink-850 ${focus === 'phone' ? 'border-2 border-accent' : 'border border-ink-700'}`}>
              <span className="flex items-center border-r border-ink-700 px-[18px] text-[22px] text-fog-500">+91</span>
              <input id="lk-phone" value={phone} inputMode="numeric" onFocus={() => setFocus('phone')} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                className="min-w-0 flex-1 bg-transparent px-[18px] text-2xl tracking-wider outline-none" autoComplete="off" />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label htmlFor="lk-ref" className="text-base font-semibold">Reference</label>
              <div className="flex rounded-xl border border-ink-700 p-1 text-sm" role="radiogroup" aria-label="Reference type">
                {(['ENQ', 'MEM'] as const).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={refKind === k} onClick={() => setRefKind(k)}
                    className={`rounded-lg px-3 py-2 font-semibold ${refKind === k ? 'bg-ink-750 text-fog-100' : 'text-fog-500'}`}>{k === 'ENQ' ? 'Enquiry' : 'Registration'}</button>
                ))}
              </div>
            </div>
            <div className={`flex h-[72px] overflow-hidden rounded-2xl bg-ink-850 ${focus === 'ref' ? 'border-2 border-accent' : 'border border-ink-700'}`}>
              <span className="flex items-center border-r border-ink-700 px-[18px] text-[22px] text-fog-500">{prefix}-{refKind}-</span>
              <input id="lk-ref" value={ref} inputMode="numeric" placeholder="2026-0018" onFocus={() => setFocus('ref')} onChange={(e) => setRef(fmtRef(e.target.value.replace(/\D/g, '').slice(0, 10)))}
                className="min-w-0 flex-1 bg-transparent px-[18px] text-2xl tracking-wider outline-none" autoComplete="off" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <BigButton onClick={submit} disabled={busy}>{busy ? <Spinner /> : 'Find my enquiry'}</BigButton>
            <span className="text-[15px] text-fog-500">Lost your reference? <strong className="text-fog-100">Ask reception</strong> — staff can look it up for you.</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3.5 rounded-[28px] border border-ink-700 bg-ink-850 p-6">
          {keys.map((k) => (
            <button key={k} type="button" onClick={() => press(k)} aria-label={k === 'del' ? 'Delete last digit' : k === 'clear' ? 'Clear field' : k}
              className="flex h-[84px] items-center justify-center rounded-[18px] bg-ink-750 text-[32px] font-semibold active:bg-ink-700">
              {k === 'del' ? <Icon name="backspace" className="h-8 w-8" /> : k === 'clear' ? <span className="text-xl">Clear</span> : k}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2 text-[15px] text-fog-500"><Icon name="lock" className="h-[18px] w-[18px]" /> Your details are only shown after both the mobile number and reference match.</div>
    </Screen>
  );
}
