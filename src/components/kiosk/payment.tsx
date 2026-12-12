'use client';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, ApiError } from '@/lib/api-client';
import { formatINR } from '@/lib/money';
import { durationLabel } from '@/lib/dates';
import { BigButton, ErrorBanner, H1, Icon, Screen, Spinner } from './ui';

interface PaymentInfo {
  membershipReference: string; firstName: string; planName: string; addOnName: string | null; duration: { n: number; unit: string } | null; payablePaise: number;
  gymName: string; payeeName: string; instructions: string; status: string; paymentStatus: string;
  qr: { kind: 'GENERATED'; dataUrl: string; uri: string } | { kind: 'MERCHANT'; imageUrl: string } | { kind: 'UNAVAILABLE' };
}
type Method = 'UPI' | 'CARD' | 'CASH';

export function PaymentScreen({ token, header, onDone, resetSeconds }: { token: string; header: React.ReactNode; onDone: () => void; resetSeconds: number }) {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Method | null>(null);
  const [done, setDone] = useState<null | Method | 'LATER'>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api<PaymentInfo>('/api/kiosk/payment/screen', { body: { token } })
      .then((d) => { if (!alive) return; setInfo(d); if (d.status === 'AWAITING_VERIFICATION') setDone('UPI'); })
      .catch((e: ApiError) => alive && setError(e.message));
    return () => { alive = false; };
  }, [token]);

  async function declare(method: Method) {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await api('/api/kiosk/payment/declare', { body: { token, method } });
      setOpen(null); setDone(method);
    } catch (e) { setError((e as ApiError).message); }
    finally { setBusy(false); }
  }

  if (!info) {
    return (
      <Screen>
        {header}
        <div className="flex flex-1 flex-col items-center justify-center gap-6">
          {error ? <><ErrorBanner message={error} /><BigButton onClick={onDone}>Back to start</BigButton></> : <Spinner className="h-12 w-12 text-accent" />}
        </div>
      </Screen>
    );
  }

  if (done) return <ThankYou info={info} method={done} token={token} onDone={onDone} seconds={resetSeconds} />;

  const options: { id: Method; title: string; sub: string; tag: string; hot?: boolean }[] = [
    { id: 'UPI', title: 'UPI', sub: 'GPay, PhonePe, Paytm, BHIM — scan a QR code right here.', tag: 'Fastest · scan & pay', hot: true },
    { id: 'CARD', title: 'Credit / Debit card', sub: 'Pay by card at the reception desk and collect your receipt.', tag: 'At reception' },
    { id: 'CASH', title: 'Cash', sub: 'Pay in cash at the reception desk and collect your receipt.', tag: 'At reception' },
  ];
  return (
    <Screen className="!gap-6">
      {header}
      {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
      <div className="mh-rise flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-1.5">
          <H1>How would you like to pay?</H1>
          <p className="text-[17px] text-fog-500">{info.planName}{info.addOnName ? ` + ${info.addOnName}` : ''} · {info.firstName} · Ref {info.membershipReference}</p>
        </div>
        <div className="text-right">
          <div className="text-sm font-bold tracking-[0.1em] text-fog-500">TOTAL</div>
          <div className="font-display text-[72px] font-extrabold leading-[0.95] text-accent">{formatINR(info.payablePaise)}</div>
        </div>
      </div>
      <div className="grid flex-1 grid-cols-1 gap-5 pb-4 md:grid-cols-3">
        {options.map((o, i) => (
          <button key={o.id} type="button" onClick={() => setOpen(o.id)} style={{ animationDelay: `${0.1 + i * 0.1}s` }}
            className={`mh-rise mh-card flex flex-col gap-3.5 rounded-[28px] p-7 text-left hover:-translate-y-1 ${o.hot ? 'border-2 border-accent/60 bg-gradient-to-br from-[#222914] to-[#131510]' : 'border border-ink-700 bg-ink-850/90'}`}>
            <span className={`flex h-[88px] w-[88px] items-center justify-center rounded-3xl ${o.hot ? 'bg-accent text-ink-950' : 'bg-ink-750 text-[#E8C46A]'}`}>
              <PayIcon kind={o.id} />
            </span>
            <span className="font-display text-[40px] font-extrabold uppercase leading-none">{o.title}</span>
            <span className="text-[17px] leading-relaxed text-fog-400">{o.sub}</span>
            <span className="flex-1" />
            <span className={`self-start rounded-[10px] px-3.5 py-2 text-[15px] font-bold ${o.hot ? 'bg-accent/15 text-accent' : 'bg-[#E8C46A]/[0.12] text-[#E8C46A]'}`}>{o.tag}</span>
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setDone('LATER')} className="-mt-2 self-center text-base font-semibold text-fog-500 underline-offset-4 hover:underline">I’ll pay later</button>

      <AnimatePresence>
        {open === 'UPI' && (
          <Overlay onClose={() => setOpen(null)}>
            <div role="dialog" aria-modal="true" aria-labelledby="upi-title" className="grid w-full max-w-[880px] grid-cols-1 items-center gap-9 rounded-[32px] border border-ink-700 bg-gradient-to-b from-[#1A1D1F] to-[#131517] p-9 md:grid-cols-[340px_1fr]">
              <div className="relative mx-auto h-[340px] w-[340px] rounded-[26px] bg-fog-100 p-6">
                <span className="mh-pulse-ring absolute -inset-1.5 rounded-[30px] border-[3px] border-accent" aria-hidden="true" />
                {info.qr.kind === 'GENERATED' && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={info.qr.dataUrl} alt={`UPI QR code to pay ${formatINR(info.payablePaise)} to ${info.payeeName}`} className="h-full w-full" />
                )}
                {info.qr.kind === 'MERCHANT' && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={info.qr.imageUrl} alt={`UPI QR code for ${info.payeeName}`} className="h-full w-full object-contain" />
                )}
                {info.qr.kind === 'UNAVAILABLE' && (
                  <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-lg text-[#3A3F45]"><Icon name="alert" className="h-10 w-10" />UPI isn’t set up yet. Please pay at reception.</div>
                )}
                {info.qr.kind !== 'UNAVAILABLE' && <span className="mh-scan absolute left-5 right-5 h-[3px] rounded bg-accent shadow-[0_0_18px_4px_rgb(var(--accent)/.55)]" aria-hidden="true" />}
              </div>
              <div className="flex flex-col gap-3.5">
                <div className="text-sm font-bold tracking-[0.1em] text-accent">PAY WITH UPI</div>
                <h2 id="upi-title" className="font-display text-[54px] font-extrabold uppercase leading-[0.95]">Scan to pay {formatINR(info.payablePaise)}</h2>
                <p className="text-lg leading-relaxed text-fog-300">
                  Open GPay, PhonePe, Paytm or any UPI app and scan this code. Paying to <strong className="text-fog-100">{info.payeeName}</strong>.
                  {info.qr.kind === 'MERCHANT' && <> Enter <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong> if your app asks for the amount.</>}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-3">
                  <BigButton onClick={() => declare('UPI')} disabled={busy || info.qr.kind === 'UNAVAILABLE'} className="flex-1">{busy ? <Spinner /> : 'I have paid'}</BigButton>
                  <BigButton variant="secondary" onClick={() => setOpen(null)}>Change method</BigButton>
                </div>
                <p className="text-sm text-fog-600">Your membership activates once our staff confirm the payment. {info.instructions}</p>
              </div>
            </div>
          </Overlay>
        )}
        {(open === 'CARD' || open === 'CASH') && (
          <Overlay onClose={() => setOpen(null)}>
            <div role="dialog" aria-modal="true" aria-labelledby="desk-title" className="flex w-full max-w-[680px] flex-col items-center gap-4 rounded-[32px] border border-ink-700 bg-gradient-to-b from-[#1A1D1F] to-[#131517] px-11 py-10 text-center">
              <div className="mh-float flex h-[92px] w-[140px] items-end rounded-2xl bg-gradient-to-br from-[#E8C46A] to-[#B88A2E] p-3.5 shadow-[0_24px_50px_-18px_rgba(232,196,106,.6)]">
                <span className="font-display text-[22px] font-extrabold text-[#1A1407]">{open === 'CASH' ? '₹ CASH' : 'CARD'}</span>
              </div>
              <h2 id="desk-title" className="font-display text-[50px] font-extrabold uppercase leading-none">Please proceed to reception</h2>
              <p className="max-w-[520px] text-lg leading-relaxed text-fog-300">
                {open === 'CASH'
                  ? 'Our receptionist will take your cash payment, give you a receipt and activate your membership.'
                  : 'For your security, card details are never typed into this kiosk. Our receptionist will take your card payment, give you a receipt and activate your membership.'}
              </p>
              <div className="flex items-center gap-3 rounded-2xl border border-dashed border-[#E8C46A]/50 bg-[#E8C46A]/[0.06] px-5 py-3.5">
                <span className="text-sm text-fog-500">Show this reference</span>
                <strong className="font-display text-[30px] tracking-wide">{info.membershipReference}</strong>
                <Icon name="next" className="mh-nudge h-6 w-6 text-[#E8C46A]" stroke={2.4} />
              </div>
              <div className="mt-1.5 flex flex-wrap justify-center gap-3">
                <BigButton onClick={() => declare(open)} disabled={busy}>{busy ? <Spinner /> : 'OK, going to reception'}</BigButton>
                <BigButton variant="secondary" onClick={() => setOpen(null)}>Change method</BigButton>
              </div>
            </div>
          </Overlay>
        )}
      </AnimatePresence>
    </Screen>
  );
}

function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-6 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.92, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} className="flex w-full justify-center">
        {children}
      </motion.div>
    </motion.div>
  );
}

function PayIcon({ kind }: { kind: Method }) {
  const common = { width: 52, height: 52, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (kind === 'UPI') return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" /></svg>;
  if (kind === 'CARD') return <svg {...common}><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></svg>;
  return <svg {...common}><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9.5v.01M18 14.5v.01" /></svg>;
}

function ThankYou({ info, method, token, onDone, seconds }: { info: PaymentInfo; method: Method | 'LATER'; token: string; onDone: () => void; seconds: number }) {
  const [left, setLeft] = useState(seconds);
  const [txn, setTxn] = useState('');
  const [txnState, setTxnState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [txnError, setTxnError] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setLeft((v) => v - 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (left <= 0) onDone(); }, [left, onDone]);
  const confetti = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ left: 120 + i * 66, top: 40 + ((i * 41) % 140), w: 6 + (i % 3) * 3, h: 10 + (i % 2) * 7, c: ['rgb(var(--accent))', '#E8C46A', '#F5F6F7', '#7FA82A'][i % 4], d: (i % 8) * 0.37 })), []);
  async function saveTxn() {
    const v = txn.replace(/\s/g, '');
    if (!/^[A-Za-z0-9]{6,35}$/.test(v)) { setTxnError('Enter the transaction ID from your UPI app (6–35 letters or digits).'); return; }
    setTxnState('saving'); setTxnError(null);
    try { await api('/api/kiosk/payment/declare', { body: { token, transactionReference: v, method: 'UPI' } }); setTxnState('saved'); }
    catch (e) { setTxnError((e as ApiError).message); setTxnState('idle'); }
  }
  const later = method === 'LATER';
  const desk = method === 'CARD' || method === 'CASH';
  return (
    <Screen className="relative items-center justify-center overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -ml-[800px] -mt-[800px] h-[1600px] w-[1600px] animate-[spin_18s_linear_infinite]" style={{ background: 'repeating-conic-gradient(from 0deg, rgb(var(--accent) / .05) 0deg 8deg, transparent 8deg 20deg)' }} />
      {!later && confetti.map((c, i) => <span key={i} aria-hidden="true" className="mh-confetti absolute rounded-sm" style={{ left: c.left, top: c.top, width: c.w, height: c.h, background: c.c, animationDelay: `${c.d}s` }} />)}
      <motion.div initial={{ opacity: 0, scale: 0.86, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 18 }}
        role="dialog" aria-labelledby="ty-title" className="relative flex w-full max-w-[760px] flex-col items-center gap-4 rounded-[32px] border border-ink-700 bg-[#1A1D1F]/95 px-12 pb-8 pt-10 text-center shadow-[0_40px_120px_-30px_rgba(0,0,0,.8)]">
        <div className="relative flex h-[108px] w-[108px] items-center justify-center">
          <span className="mh-burst absolute inset-0 rounded-full border-[3px] border-accent" aria-hidden="true" />
          <div className="flex h-[108px] w-[108px] items-center justify-center rounded-full bg-accent text-ink-950 shadow-[0_0_70px_rgb(var(--accent)/.5)]"><Icon name={later ? 'clock' : 'check'} className="h-14 w-14" stroke={3} /></div>
        </div>
        <h1 id="ty-title" className="font-display text-[72px] font-extrabold uppercase leading-[0.95]">Thank you, {info.firstName}!</h1>
        <p className="text-xl leading-relaxed text-fog-300">
          {later ? <>Your registration is saved. Pay at reception any time, or come back to this kiosk and tap <strong className="text-fog-100">Already enquired?</strong> with your mobile number.</>
            : desk ? <>Please go to <strong className="text-fog-100">reception</strong> to pay {formatINR(info.payablePaise)} by {method === 'CASH' ? 'cash' : 'card'}. Your membership is activated as soon as you’ve paid.</>
            : <>Welcome to <strong className="text-fog-100">{info.gymName}</strong>. Your {info.duration ? durationLabel(info.duration.n, info.duration.unit).replace(/s$/, '').replace(' ', '-') : ''} membership will be activated as soon as our team confirms your payment.</>}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <span className="rounded-xl bg-[#F2D36B]/[0.12] px-4 py-2.5 text-[15px] font-bold text-[#F2D36B]">{later ? 'Payment · pending' : desk ? `Pay at reception · ${method === 'CASH' ? 'cash' : 'card'}` : 'Payment · awaiting confirmation'}</span>
          <span className="rounded-xl bg-ink-750 px-4 py-2.5 text-[15px] font-bold text-fog-300">Reference {info.membershipReference}</span>
        </div>
        {method === 'UPI' && (
          txnState === 'saved'
            ? <div className="flex items-center gap-2 text-base font-semibold text-accent"><Icon name="check" className="h-5 w-5" stroke={3} /> Transaction ID saved — thank you</div>
            : (
              <div className="flex w-full max-w-[560px] flex-col gap-2 text-left">
                <label htmlFor="txn" className="text-[15px] font-semibold">UPI transaction ID <span className="font-medium text-fog-600">(optional — helps us confirm faster)</span></label>
                <div className="flex gap-3">
                  <input id="txn" value={txn} onChange={(e) => setTxn(e.target.value.toUpperCase().slice(0, 40))} placeholder="e.g. 12-digit UTR number" className="kfield h-14 flex-1 text-lg" />
                  <button type="button" onClick={saveTxn} disabled={!txn || txnState === 'saving'} className="h-14 rounded-[14px] bg-ink-750 px-6 text-lg font-semibold disabled:opacity-50">Save</button>
                </div>
                {txnError && <span className="text-sm text-[#F59A8F]">{txnError}</span>}
              </div>
            )
        )}
        <BigButton onClick={onDone} className="mt-1 !h-16 px-14">Done</BigButton>
        <div className="flex items-center gap-2.5 text-[13px] text-fog-600">
          <span className="inline-block h-1 w-[140px] overflow-hidden rounded-sm bg-ink-700"><span className="block h-full bg-fog-600 transition-all duration-1000" style={{ width: `${Math.max(0, (left / seconds) * 100)}%` }} /></span>
          Back to the welcome screen in {Math.max(0, left)} s
        </div>
      </motion.div>
    </Screen>
  );
}
