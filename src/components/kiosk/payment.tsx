'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api-client';
import { formatINR } from '@/lib/money';
import { durationLabel } from '@/lib/dates';
import { BigButton, ErrorBanner, H1, Icon, Screen, Spinner } from './ui';

interface PaymentInfo {
  membershipReference: string; firstName: string; planName: string; duration: { n: number; unit: string } | null; payablePaise: number;
  gymName: string; payeeName: string; instructions: string; status: string; paymentStatus: string;
  qr: { kind: 'GENERATED'; dataUrl: string; uri: string } | { kind: 'MERCHANT'; imageUrl: string } | { kind: 'UNAVAILABLE' };
}

export function PaymentScreen({ token, header, onDone, resetSeconds }: { token: string; header: React.ReactNode; onDone: () => void; resetSeconds: number }) {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<'pay' | 'declared' | 'later'>('pay');
  const [busy, setBusy] = useState(false);
  const [txn, setTxn] = useState('');
  const [txnSaved, setTxnSaved] = useState(false);
  const [txnError, setTxnError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<PaymentInfo>('/api/kiosk/payment/screen', { body: { token } })
      .then((d) => { if (!alive) return; setInfo(d); if (d.status === 'AWAITING_VERIFICATION') setStage('declared'); })
      .catch((e: ApiError) => alive && setError(e.message));
    return () => { alive = false; };
  }, [token]);

  useEffect(() => {
    if (stage === 'pay') return;
    const t = setTimeout(onDone, resetSeconds * 1000);
    return () => clearTimeout(t);
  }, [stage, onDone, resetSeconds, txnSaved]);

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

  if (stage !== 'pay') {
    const later = stage === 'later';
    return (
      <Screen className="items-center justify-center text-center">
        <div className="flex h-28 w-28 items-center justify-center rounded-full border-[3px] border-accent text-accent"><Icon name={later ? 'history' : 'clock'} className="h-14 w-14" stroke={2} /></div>
        <H1 className="!text-6xl">{later ? `Registration saved, ${info.firstName}` : `Thanks, ${info.firstName} — awaiting verification`}</H1>
        <p className="max-w-[720px] text-[19px] leading-relaxed text-fog-400">
          {later
            ? <>Your registration is saved as <strong className="text-fog-100">pending payment</strong>. Pay at reception, or return to this kiosk, choose <strong className="text-fog-100">Already Enquired</strong> and enter reference <strong className="text-fog-100">{info.membershipReference}</strong>.</>
            : <>Our staff will confirm your {formatINR(info.payablePaise)} payment shortly. Your membership activates once it is verified. Show reference <strong className="text-fog-100">{info.membershipReference}</strong> at reception if asked.</>}
        </p>
        {!later && (
          <div className="flex w-full max-w-[560px] flex-col gap-2 text-left">
            <label htmlFor="txn" className="text-base font-semibold">UPI transaction ID <span className="font-medium text-fog-600">(optional — helps us verify faster)</span></label>
            {txnSaved ? (
              <div className="flex h-16 items-center gap-3 rounded-[14px] bg-ink-850 px-5 text-lg text-accent"><Icon name="check" stroke={3} /> Transaction ID saved</div>
            ) : (
              <div className="flex gap-3">
                <input id="txn" value={txn} onChange={(e) => setTxn(e.target.value.toUpperCase().slice(0, 40))} inputMode="text" placeholder="e.g. 12-digit UTR number" className="kfield flex-1" />
                <button type="button" onClick={saveTxn} disabled={busy || !txn} className="h-16 rounded-[14px] bg-ink-750 px-6 text-lg font-semibold disabled:opacity-50">Save</button>
              </div>
            )}
            {txnError && <span className="text-[15px] text-[#F59A8F]">{txnError}</span>}
          </div>
        )}
        <BigButton onClick={onDone}>Done</BigButton>
        <div className="text-sm text-fog-600">This screen returns to the welcome page automatically.</div>
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      {error && <ErrorBanner message={error} onClose={() => setError(null)} />}
      <div className="grid flex-1 items-center gap-12 lg:grid-cols-[440px_1fr]">
        <div className="flex flex-col items-center gap-4 rounded-[28px] bg-fog-100 p-8 text-ink-950">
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
          <div className="text-[15px] font-semibold text-[#3A3F45]">Scan with any UPI app</div>
        </div>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <div className="text-[15px] font-semibold tracking-[0.08em] text-fog-500">AMOUNT TO PAY</div>
            <div className="font-display text-[96px] font-extrabold leading-[0.95] text-accent">{formatINR(info.payablePaise)}</div>
            <div className="text-lg text-fog-300">{info.planName}{info.duration ? ` · ${durationLabel(info.duration.n, info.duration.unit)}` : ''} · paying to <strong className="text-fog-100">{info.payeeName}</strong></div>
            <div className="text-[15px] text-fog-500">Reference <strong className="text-fog-200">{info.membershipReference}</strong></div>
          </div>
          <ol className="card flex list-decimal flex-col gap-2 py-5 pl-11 pr-6 text-base leading-relaxed text-fog-200">
            <li>Open your UPI app and scan the QR code.</li>
            <li>Check the amount is <strong className="text-fog-100">{formatINR(info.payablePaise)}</strong>{info.qr.kind === 'MERCHANT' ? ' — enter it manually if your app asks.' : '.'}</li>
            <li>Complete the payment, then tap <strong className="text-fog-100">I have paid</strong>.</li>
          </ol>
          <div className="text-[15px] text-fog-500">Your membership activates after our staff confirm the payment. {info.instructions}</div>
          <div className="flex flex-wrap gap-4">
            <BigButton onClick={declare} disabled={busy || info.qr.kind === 'UNAVAILABLE'} className="flex-1">{busy ? <Spinner /> : 'I have paid'}</BigButton>
            <BigButton variant="secondary" onClick={() => setStage('later')} disabled={busy}>Pay later</BigButton>
          </div>
        </div>
      </div>
    </Screen>
  );
}
