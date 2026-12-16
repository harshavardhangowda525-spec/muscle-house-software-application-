'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, ApiError } from '@/lib/api-client';
import { formatINR } from '@/lib/money';
import { durationLabel } from '@/lib/dates';
import { BigButton, Confetti, CountUp, ErrorBanner, Eyebrow, H1, Icon, Modal, Screen, Spinner } from './ui';

interface PaymentInfo {
  membershipReference: string; firstName: string; planName: string; duration: { n: number; unit: string } | null; payablePaise: number;
  gymName: string; contactPhone: string; payeeName: string; instructions: string; status: string; paymentStatus: string; paymentMethod: string;
  qr: { kind: 'GENERATED'; dataUrl: string; uri: string } | { kind: 'MERCHANT'; imageUrl: string } | { kind: 'UNAVAILABLE' };
}

type Method = 'UPI' | 'CARD' | 'CASH';
const METHODS: { id: Method; label: string; sub: string; icon: string }[] = [
  { id: 'UPI', label: 'UPI', sub: 'Scan & pay now', icon: 'qr' },
  { id: 'CARD', label: 'Card', sub: 'At the front desk', icon: 'card' },
  { id: 'CASH', label: 'Cash', sub: 'At the front desk', icon: 'cash' },
];

/**
 * Payment: the customer chooses UPI (scan the QR now), Card or Cash (pay at the front desk).
 * Card payments go through the desk's card machine — the kiosk never asks for card details.
 * Then a "Thank you" pop-up.
 */
export function PaymentScreen({ token, header, onDone, resetSeconds }: { token: string; header: React.ReactNode; onDone: () => void; resetSeconds: number }) {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<'pay' | 'declared' | 'later'>('pay');
  const [busy, setBusy] = useState(false);
  const [txn, setTxn] = useState('');
  const [txnSaved, setTxnSaved] = useState(false);
  const [txnError, setTxnError] = useState<string | null>(null);
  const [left, setLeft] = useState(resetSeconds);
  const [method, setMethod] = useState<Method>('UPI');

  useEffect(() => {
    let alive = true;
    api<PaymentInfo>('/api/kiosk/payment/screen', { body: { token } })
      .then((d) => {
        if (!alive) return;
        setInfo(d);
        if (d.qr.kind === 'UNAVAILABLE') setMethod('CARD');
        if (d.status === 'AWAITING_VERIFICATION') { setMethod((['UPI', 'CARD', 'CASH'].includes(d.paymentMethod) ? d.paymentMethod : 'UPI') as Method); setStage('declared'); }
      })
      .catch((e: ApiError) => alive && setError(e.message));
    return () => { alive = false; };
  }, [token]);

  // Once finished, count down and return to the welcome screen. Typing a transaction ID restarts the timer.
  useEffect(() => {
    if (stage === 'pay') return;
    setLeft(resetSeconds);
    const t = setInterval(() => setLeft((v) => v - 1), 1000);
    return () => clearInterval(t);
  }, [stage, resetSeconds, txnSaved, txn]);
  useEffect(() => { if (stage !== 'pay' && left <= 0) onDone(); }, [left, stage, onDone]);

  async function declare() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      await api('/api/kiosk/payment/declare', { body: { token, method } });
      setStage('declared');
    } catch (e) { setError((e as ApiError).message); }
    finally { setBusy(false); }
  }

  async function saveTxn() {
    setTxnError(null);
    const v = txn.replace(/\s/g, '');
    if (!/^[A-Za-z0-9]{6,35}$/.test(v)) { setTxnError('Enter the transaction ID shown in your UPI app (6–35 letters or digits).'); return; }
    setBusy(true);
    try { await api('/api/kiosk/payment/declare', { body: { token, transactionReference: v, method: 'UPI' } }); setTxnSaved(true); }
    catch (e) { setTxnError((e as ApiError).message); }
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

  const later = stage === 'later';
  const desk = !later && method !== 'UPI';
  return (
    <Screen>
      {header}
      {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
      <div className="flex flex-col gap-3">
        <Eyebrow>How would you like to pay?</Eyebrow>
        <div role="radiogroup" aria-label="Payment method" className="glass grid grid-cols-3 gap-2 rounded-[24px] p-2">
          {METHODS.map((m) => {
            const on = method === m.id;
            const off = m.id === 'UPI' && info.qr.kind === 'UNAVAILABLE';
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} disabled={off || busy} onClick={() => setMethod(m.id)}
                className={`relative flex h-[84px] items-center justify-center gap-4 rounded-[18px] px-4 text-left transition-colors disabled:opacity-40 ${on ? 'text-ink-950' : 'text-fog-200'}`}>
                {on && <motion.span layoutId="paymethod" transition={{ type: 'spring', stiffness: 420, damping: 34 }} className="absolute inset-0 -z-[1] rounded-[18px] bg-accent shadow-[0_12px_40px_-10px_rgb(var(--accent)/0.7)]" />}
                <span className={`flex h-12 w-12 flex-none items-center justify-center rounded-2xl ${on ? 'bg-ink-950/10' : 'bg-white/[0.06]'}`}><Icon name={m.icon} className="h-7 w-7" /></span>
                <span className="flex flex-col">
                  <span className="font-display text-[28px] font-extrabold uppercase leading-none">{m.label}</span>
                  <span className={`text-sm font-medium ${on ? 'text-ink-950/70' : 'text-fog-500'}`}>{off ? 'Not set up' : m.sub}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid flex-1 items-center gap-12 lg:grid-cols-[440px_1fr]">
        <AnimatePresence mode="wait">
          {method === 'UPI' ? (
            <motion.div key="upi" initial={{ opacity: 0, scale: 0.92, rotateX: 12 }} animate={{ opacity: 1, scale: 1, rotateX: 0 }} exit={{ opacity: 0, scale: 0.94, filter: 'blur(6px)' }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
              className="relative flex flex-col items-center gap-4 rounded-[32px] bg-fog-100 p-7 text-ink-950 shadow-[0_40px_90px_-30px_rgb(var(--accent)/0.55)]">
              <div className="pointer-events-none absolute -inset-[3px] -z-[1] rounded-[35px] bg-[conic-gradient(from_0deg,rgb(var(--accent)),#E8C46A,rgb(var(--accent2)),rgb(var(--accent)))] opacity-80 blur-[2px]" />
              <div className="text-sm font-bold uppercase tracking-[0.18em] text-[#3A3F45]">Scan the QR code</div>
              <div className="relative overflow-hidden rounded-2xl">
                {info.qr.kind === 'GENERATED' && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={info.qr.dataUrl} alt={`UPI QR code to pay ${formatINR(info.payablePaise)} to ${info.payeeName}`} className="h-72 w-72" />
                )}
                {info.qr.kind === 'MERCHANT' && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={info.qr.imageUrl} alt={`UPI QR code for ${info.payeeName}`} className="max-h-[320px] w-72 object-contain" />
                )}
                {info.qr.kind !== 'UNAVAILABLE' && (
                  <motion.div aria-hidden="true" className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-[rgb(var(--accent)/0.35)] to-transparent"
                    initial={{ top: '-20%' }} animate={{ top: ['-20%', '100%'] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.6 }} />
                )}
              </div>
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#3A3F45]"><Icon name="qr" className="h-5 w-5" /> Any UPI app · GPay · PhonePe · Paytm · BHIM</div>
            </motion.div>
          ) : (
            <motion.div key={method} initial={{ opacity: 0, scale: 0.92, rotateY: -14 }} animate={{ opacity: 1, scale: 1, rotateY: 0 }} exit={{ opacity: 0, scale: 0.94, filter: 'blur(6px)' }} transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
              className="glass-strong ring-gold relative flex h-[420px] flex-col items-center justify-center gap-6 overflow-hidden rounded-[32px] p-8 text-center">
              <div aria-hidden="true" className="pointer-events-none absolute -top-24 left-1/2 h-56 w-80 -translate-x-1/2 rounded-full bg-gold/20 blur-3xl" />
              {method === 'CARD' ? (
                <motion.div aria-hidden="true" initial={{ rotate: -8, y: 10 }} animate={{ rotate: [-8, -4, -8], y: [10, 0, 10] }} transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
                  className="relative h-[150px] w-[240px] overflow-hidden rounded-[20px] bg-[linear-gradient(135deg,#F5DE9A,#E8C46A_40%,#B88A2E)] p-5 text-left text-ink-950 shadow-[0_30px_60px_-20px_rgba(232,196,106,0.6)]">
                  <span className="sheen absolute inset-0" />
                  <div className="h-8 w-11 rounded-md bg-[linear-gradient(135deg,#fff8,#0002)]" />
                  <div className="mt-5 whitespace-nowrap font-mono text-base tracking-[0.12em]">•••• •••• •••• 4242</div>
                  <div className="mt-2 text-xs font-bold uppercase tracking-[0.2em] opacity-70">{info.gymName}</div>
                </motion.div>
              ) : (
                <div aria-hidden="true" className="relative h-[150px] w-[240px]">
                  {[0, 1, 2].map((i) => (
                    <motion.div key={i} initial={{ y: 40, opacity: 0, rotate: 0 }} animate={{ y: -i * 12, opacity: 1, rotate: (i - 1) * 6 }} transition={{ delay: 0.15 + i * 0.12, type: 'spring', stiffness: 200, damping: 16 }}
                      className="absolute inset-x-0 bottom-0 flex h-[110px] items-center justify-center rounded-2xl border-2 border-accent/50 bg-[linear-gradient(135deg,rgb(var(--accent)/0.28),rgb(var(--accent)/0.08))] backdrop-blur">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-accent/60 font-display text-3xl font-extrabold text-accent">₹</span>
                    </motion.div>
                  ))}
                </div>
              )}
              <div className="relative flex flex-col items-center gap-2">
                <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.18em] text-gold"><Icon name="desk" className="h-5 w-5" /> Pay at the front desk</div>
                <div className="max-w-[320px] text-[16px] leading-relaxed text-fog-400">
                  {method === 'CARD' ? 'Our staff will take your card on the card machine at reception. Visa · Mastercard · RuPay · debit & credit.' : 'Hand the exact amount to our staff at reception and collect your receipt.'}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <Eyebrow>Payment · amount to pay</Eyebrow>
            <div className="font-display text-[96px] font-extrabold leading-[0.92] lime-text"><CountUp paise={info.payablePaise} /></div>
            <div className="text-lg text-fog-300">{info.planName}{info.duration ? ` · ${durationLabel(info.duration.n, info.duration.unit)}` : ''} · paying to <strong className="text-fog-100">{info.payeeName}</strong></div>
            <div className="text-[15px] text-fog-500">Reference <strong className="text-fog-200">{info.membershipReference}</strong></div>
          </div>
          <AnimatePresence mode="wait">
            <motion.ol key={method} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.3 }}
              className="glass flex flex-col gap-3 rounded-[24px] p-6 text-[17px] leading-relaxed text-fog-200">
              {(method === 'UPI' ? [
                'Open your UPI app and scan the QR code.',
                <>Check the amount is <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong>{info.qr.kind === 'MERCHANT' ? ' — enter it manually if your app asks.' : '.'}</>,
                <>Complete the payment, then tap <strong className="text-fog-100">I have paid</strong>.</>,
              ] : [
                <>Tap <strong className="text-fog-100">Pay at front desk</strong> — reception gets your registration straight away.</>,
                <>Show your reference <strong className="text-fog-100">{info.membershipReference}</strong> or tell them your mobile number.</>,
                <>Pay <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong> by {method === 'CARD' ? 'card' : 'cash'} — staff activate your membership on the spot.</>,
              ]).map((t, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-accent/15 font-bold text-accent">{i + 1}</span><span className="pt-0.5">{t}</span>
                </li>
              ))}
            </motion.ol>
          </AnimatePresence>
          <div className="text-[15px] text-fog-500">
            {method === 'UPI' ? <>Your membership activates after our staff confirm the payment. {info.instructions}</>
              : method === 'CARD' ? <>Have a RuPay credit card linked to your UPI app? You can also pay with it using the <strong className="text-fog-300">UPI</strong> option.</>
              : <>Your membership activates as soon as our staff record your payment.</>}
          </div>
          <div className="flex flex-wrap gap-4">
            {method === 'UPI'
              ? <BigButton onClick={declare} disabled={busy || info.qr.kind === 'UNAVAILABLE'} className="flex-1">{busy ? <Spinner /> : <><Icon name="check" className="h-6 w-6" stroke={3} /> I have paid</>}</BigButton>
              : <BigButton variant="gold" onClick={declare} disabled={busy} className="flex-1">{busy ? <Spinner /> : <><Icon name="desk" className="h-6 w-6" /> Pay at front desk</>}</BigButton>}
            <BigButton variant="secondary" onClick={() => setStage('later')} disabled={busy}>Pay later</BigButton>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {stage !== 'pay' && (
          <>
            {!later && <Confetti />}
            <Modal labelledBy="thanks-title" wide>
              <div aria-hidden="true" className="pointer-events-none absolute -top-32 left-1/2 h-64 w-[520px] -translate-x-1/2 rounded-full bg-accent/20 blur-3xl" />
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.1 }}
                className={`relative flex h-28 w-28 items-center justify-center rounded-full ${later ? 'border-[3px] border-gold text-gold' : 'bg-accent text-ink-950 shadow-[0_0_60px_rgb(var(--accent)/0.6)]'}`}>
                <Icon name={later ? 'history' : 'check'} className="h-14 w-14" stroke={later ? 2 : 3.2} />
              </motion.div>
              <H1 className="relative !text-[64px]"><span id="thanks-title">{later ? 'Saved' : 'Thank you'}, <span className={later ? 'gold-text' : 'lime-text'}>{info.firstName}!</span></span></H1>
              <p className="relative max-w-[600px] text-[19px] leading-relaxed text-fog-400">
                {later
                  ? <>Your registration is saved as <strong className="text-fog-100">pending payment</strong>. Pay at reception, or come back and tap <strong className="text-fog-100">Already enquired?</strong> with your mobile number.</>
                  : desk
                  ? <>Please head to the <strong className="text-fog-100">front desk</strong> and pay <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong> by {method === 'CARD' ? 'card' : 'cash'}. Our staff already have your registration — your membership is activated as soon as you pay. Welcome to {info.gymName}!</>
                  : <>We’ve received your payment request of <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong>. Our staff will confirm it shortly and your membership will be activated. Welcome to {info.gymName}!</>}
              </p>
              {!later && (
                <div data-testid="thanks-note" className="relative w-full rounded-2xl border border-accent/40 bg-accent/[0.08] px-6 py-4 text-center text-[19px] leading-relaxed text-fog-100">
                  <strong className="text-accent">Thank you for taking the gym membership at {info.gymName}!</strong><br />
                  Please show a screenshot of this screen at the front desk
                  {/\d{10}/.test(info.contactPhone.replace(/\D/g, '')) ? <> or send it to <strong className="whitespace-nowrap text-accent">{info.contactPhone}</strong></> : null}.
                </div>
              )}
              <div className="relative rounded-2xl border border-dashed border-white/20 px-8 py-3 text-center">
                <Eyebrow>Your reference</Eyebrow>
                <div className="font-display text-[40px] font-extrabold tracking-wide text-accent">{info.membershipReference}</div>
              </div>
              {!later && !desk && (
                <div className="relative flex w-full flex-col gap-2 text-left">
                  <label htmlFor="txn" className="text-base font-semibold">UPI transaction ID <span className="font-medium text-fog-600">(optional — helps us verify faster)</span></label>
                  {txnSaved ? (
                    <div className="flex h-16 items-center gap-3 rounded-[14px] bg-black/30 px-5 text-lg text-accent"><Icon name="check" stroke={3} /> Transaction ID saved</div>
                  ) : (
                    <div className="flex gap-3">
                      <input id="txn" value={txn} onChange={(e) => setTxn(e.target.value.toUpperCase().slice(0, 40))} inputMode="text" placeholder="e.g. 12-digit UTR number"
                        className="h-16 min-w-0 flex-1 rounded-[14px] border border-white/10 bg-black/30 px-5 text-xl outline-none focus:border-accent" />
                      <button type="button" onClick={saveTxn} disabled={busy || !txn} className="h-16 rounded-[14px] bg-white/10 px-6 text-lg font-semibold disabled:opacity-50">Save</button>
                    </div>
                  )}
                  {txnError && <span className="text-[15px] text-[#F59A8F]">{txnError}</span>}
                </div>
              )}
              <BigButton onClick={onDone} className="relative w-full">Done</BigButton>
              <div className="relative flex items-center gap-2.5 text-sm text-fog-600">
                <span className="inline-block h-1 w-[120px] overflow-hidden rounded-sm bg-white/10"><span className="block h-full bg-fog-600 transition-all" style={{ width: `${Math.max(0, (left / resetSeconds) * 100)}%` }} /></span>
                Returning to the welcome screen in {Math.max(0, left)}s
              </div>
            </Modal>
          </>
        )}
      </AnimatePresence>
    </Screen>
  );
}
