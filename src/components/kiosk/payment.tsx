'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, ApiError } from '@/lib/api-client';
import { formatINR } from '@/lib/money';
import { durationLabel } from '@/lib/dates';
import { BigButton, Confetti, CountUp, ErrorBanner, Eyebrow, H1, Icon, Modal, Screen, Spinner } from './ui';

interface PaymentInfo {
  membershipReference: string; firstName: string; planName: string; duration: { n: number; unit: string } | null; payablePaise: number;
  gymName: string; payeeName: string; instructions: string; status: string; paymentStatus: string;
  qr: { kind: 'GENERATED'; dataUrl: string; uri: string } | { kind: 'MERCHANT'; imageUrl: string } | { kind: 'UNAVAILABLE' };
}

/** Step 4: scan the QR code and pay. Step 5: "Thank you" pop-up. */
export function PaymentScreen({ token, header, onDone, resetSeconds }: { token: string; header: React.ReactNode; onDone: () => void; resetSeconds: number }) {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<'pay' | 'declared' | 'later'>('pay');
  const [busy, setBusy] = useState(false);
  const [txn, setTxn] = useState('');
  const [txnSaved, setTxnSaved] = useState(false);
  const [txnError, setTxnError] = useState<string | null>(null);
  const [left, setLeft] = useState(resetSeconds);

  useEffect(() => {
    let alive = true;
    api<PaymentInfo>('/api/kiosk/payment/screen', { body: { token } })
      .then((d) => { if (!alive) return; setInfo(d); if (d.status === 'AWAITING_VERIFICATION') setStage('declared'); })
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
      await api('/api/kiosk/payment/declare', { body: { token } });
      setStage('declared');
    } catch (e) { setError((e as ApiError).message); }
    finally { setBusy(false); }
  }

  async function saveTxn() {
    setTxnError(null);
    const v = txn.replace(/\s/g, '');
    if (!/^[A-Za-z0-9]{6,35}$/.test(v)) { setTxnError('Enter the transaction ID shown in your UPI app (6–35 letters or digits).'); return; }
    setBusy(true);
    try { await api('/api/kiosk/payment/declare', { body: { token, transactionReference: v } }); setTxnSaved(true); }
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
  return (
    <Screen>
      {header}
      {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
      <div className="grid flex-1 items-center gap-12 lg:grid-cols-[460px_1fr]">
        <motion.div initial={{ opacity: 0, scale: 0.92, rotateX: 12 }} animate={{ opacity: 1, scale: 1, rotateX: 0 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
          className="relative flex flex-col items-center gap-4 rounded-[32px] bg-fog-100 p-8 text-ink-950 shadow-[0_40px_90px_-30px_rgb(var(--accent)/0.55)]">
          <div className="pointer-events-none absolute -inset-[3px] -z-[1] rounded-[35px] bg-[conic-gradient(from_0deg,rgb(var(--accent)),#E8C46A,rgb(var(--accent2)),rgb(var(--accent)))] opacity-80 blur-[2px]" />
          <div className="text-sm font-bold uppercase tracking-[0.18em] text-[#3A3F45]">Scan the QR code</div>
          <div className="relative overflow-hidden rounded-2xl">
            {info.qr.kind === 'GENERATED' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={info.qr.dataUrl} alt={`UPI QR code to pay ${formatINR(info.payablePaise)} to ${info.payeeName}`} className="h-80 w-80" />
            )}
            {info.qr.kind === 'MERCHANT' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={info.qr.imageUrl} alt={`UPI QR code for ${info.payeeName}`} className="max-h-[360px] w-80 object-contain" />
            )}
            {info.qr.kind === 'UNAVAILABLE' && (
              <div className="flex h-80 w-80 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-fog-500 p-6 text-center text-lg text-[#3A3F45]">
                <Icon name="alert" className="h-10 w-10" /> QR payment is not set up yet. Please pay at reception.
              </div>
            )}
            {info.qr.kind !== 'UNAVAILABLE' && (
              <motion.div aria-hidden="true" className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-[rgb(var(--accent)/0.35)] to-transparent"
                initial={{ top: '-20%' }} animate={{ top: ['-20%', '100%'] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.6 }} />
            )}
          </div>
          <div className="flex items-center gap-2 text-[15px] font-semibold text-[#3A3F45]"><Icon name="qr" className="h-5 w-5" /> Any UPI app · GPay · PhonePe · Paytm · BHIM</div>
        </motion.div>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <Eyebrow>Payment · amount to pay</Eyebrow>
            <div className="font-display text-[104px] font-extrabold leading-[0.92] lime-text"><CountUp paise={info.payablePaise} /></div>
            <div className="text-lg text-fog-300">{info.planName}{info.duration ? ` · ${durationLabel(info.duration.n, info.duration.unit)}` : ''} · paying to <strong className="text-fog-100">{info.payeeName}</strong></div>
            <div className="text-[15px] text-fog-500">Reference <strong className="text-fog-200">{info.membershipReference}</strong></div>
          </div>
          <ol className="glass flex flex-col gap-3 rounded-[24px] p-6 text-[17px] leading-relaxed text-fog-200">
            {[
              'Open your UPI app and scan the QR code.',
              <>Check the amount is <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong>{info.qr.kind === 'MERCHANT' ? ' — enter it manually if your app asks.' : '.'}</>,
              <>Complete the payment, then tap <strong className="text-fog-100">I have paid</strong>.</>,
            ].map((t, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.1 }} className="flex items-start gap-3">
                <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-accent/15 font-bold text-accent">{i + 1}</span><span className="pt-0.5">{t}</span>
              </motion.li>
            ))}
          </ol>
          <div className="text-[15px] text-fog-500">Your membership activates after our staff confirm the payment. {info.instructions}</div>
          <div className="flex flex-wrap gap-4">
            <BigButton onClick={declare} disabled={busy || info.qr.kind === 'UNAVAILABLE'} className="flex-1">{busy ? <Spinner /> : <><Icon name="check" className="h-6 w-6" stroke={3} /> I have paid</>}</BigButton>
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
                  : <>We’ve received your payment request of <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong>. Our staff will confirm it shortly and your membership will be activated. Welcome to {info.gymName}!</>}
              </p>
              <div className="relative rounded-2xl border border-dashed border-white/20 px-8 py-3 text-center">
                <Eyebrow>Your reference</Eyebrow>
                <div className="font-display text-[40px] font-extrabold tracking-wide text-accent">{info.membershipReference}</div>
              </div>
              {!later && (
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
