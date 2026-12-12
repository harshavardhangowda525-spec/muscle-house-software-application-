'use client';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { formatDateTime } from '@/lib/dates';
import { FIELD_LABELS, type AppSettings, type FieldKey } from '@/lib/settings-schema';
import { FormError, useApiForm } from '@/components/admin/client';

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card flex flex-col gap-4 p-6">
      <div><h2 className="text-lg font-bold">{title}</h2>{sub && <p className="mt-1 text-sm text-fog-500">{sub}</p>}</div>
      {children}
    </section>
  );
}
function F({ label, children, wide, hint }: { label: string; children: React.ReactNode; wide?: boolean; hint?: string }) {
  return <label className={`flex flex-col gap-1.5 ${wide ? 'md:col-span-2' : ''}`}><span className="label">{label}</span>{children}{hint && <span className="text-xs text-fog-600">{hint}</span>}</label>;
}
function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--accent))]" />{label}</label>;
}

export function SettingsForm({ initial }: { initial: AppSettings }) {
  const [s, setS] = useState<AppSettings>(initial);
  const f = useApiForm();
  const up = useApiForm();
  const [test, setTest] = useState<{ dataUrl: string; uri: string } | null>(null);
  const testF = useApiForm();
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setS((p) => ({ ...p, [k]: v }));

  async function upload(target: 'logo' | 'payment-qr', file: File | null, remove = false) {
    const fd = new FormData();
    fd.append('target', target);
    if (remove) fd.append('remove', '1'); else if (file) fd.append('file', file); else return;
    const r = await up.run(() => api<{ file: string | null }>('/api/admin/settings/upload', { form: fd }));
    if (r) {
      if (target === 'logo') set('logoFile', r.file); else set('payment', { ...s.payment, merchantQrFile: r.file });
    }
  }

  async function homeImage(file: File | null, removeName?: string) {
    const fd = new FormData();
    fd.append('target', 'home-image');
    if (removeName) { fd.append('remove', '1'); fd.append('name', removeName); } else if (file) fd.append('file', file); else return;
    const r = await up.run(() => api<{ homeImages: string[] }>('/api/admin/settings/upload', { form: fd }));
    if (r) set('homeImages', r.homeImages);
  }

  return (
    <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); f.run(() => api('/api/admin/settings', { method: 'PUT', body: s })); }}>
      <Section title="Gym branding" sub="Shown on the kiosk, the admin dashboard and every PDF. Nothing here is hard-coded.">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <F label="Gym name"><input className="field h-11" value={s.gymName} onChange={(e) => set('gymName', e.target.value)} required maxLength={80} /></F>
          <F label="Reference prefix" hint="Used in GYM-ENQ-2026-0001. Changing it affects new records only."><input className="field h-11 uppercase" value={s.referencePrefix} onChange={(e) => set('referencePrefix', e.target.value.toUpperCase())} maxLength={6} /></F>
          <F label="Primary brand colour"><div className="flex gap-2"><input type="color" value={s.primaryColor} onChange={(e) => set('primaryColor', e.target.value.toUpperCase())} className="h-11 w-14 rounded border border-ink-700 bg-ink-950" aria-label="Pick primary colour" /><input className="field h-11" value={s.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} /></div></F>
          <F label="Secondary brand colour"><div className="flex gap-2"><input type="color" value={s.secondaryColor} onChange={(e) => set('secondaryColor', e.target.value.toUpperCase())} className="h-11 w-14 rounded border border-ink-700 bg-ink-950" aria-label="Pick secondary colour" /><input className="field h-11" value={s.secondaryColor} onChange={(e) => set('secondaryColor', e.target.value)} /></div></F>
          <F label="Welcome headline" hint="The last word is highlighted in the brand colour."><input className="field h-11" value={s.welcomeHeadline} onChange={(e) => set('welcomeHeadline', e.target.value)} maxLength={80} /></F>
          <F label="Welcome message"><input className="field h-11" value={s.welcomeMessage} onChange={(e) => set('welcomeMessage', e.target.value)} maxLength={240} /></F>
          <F label="Contact phone"><input className="field h-11" value={s.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} maxLength={40} /></F>
          <F label="Contact email"><input className="field h-11" value={s.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} maxLength={120} /></F>
          <F label="Gym address" wide><input className="field h-11" value={s.address} onChange={(e) => set('address', e.target.value)} maxLength={300} /></F>
          <F label="Membership card note (under the plan heading)"><input className="field h-11" value={s.membershipCardNote} onChange={(e) => set('membershipCardNote', e.target.value)} maxLength={160} /></F>
          <F label="PDF footer note (e.g. GSTIN, registered name)"><input className="field h-11" value={s.pdfFooterNote} onChange={(e) => set('pdfFooterNote', e.target.value)} maxLength={300} /></F>
          <F label="Offer title (shown on the welcome and plans screens)" hint="e.g. New Year Fitness Offer. Leave blank when no offer is running."><input className="field h-11" value={s.offerTitle} onChange={(e) => set('offerTitle', e.target.value)} maxLength={60} /></F>
          <F label="WhatsApp number for references" hint="With country code, e.g. 919845012345. Customers can scan a QR to save their reference in a chat with this number."><input className="field h-11" value={s.whatsappNumber} onChange={(e) => set('whatsappNumber', e.target.value)} maxLength={20} /></F>

        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-ink-750 pt-4">
          {s.logoFile
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={`/api/files/branding/${s.logoFile}`} alt="Current logo" className="h-16 w-16 rounded-xl bg-ink-950 object-contain" />
            : <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-dashed border-ink-600 text-xs text-fog-600">No logo</div>}
          <label className="btn-secondary h-10 cursor-pointer px-4 text-sm">Upload logo (PNG/JPEG)<input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => upload('logo', e.target.files?.[0] ?? null)} /></label>
          {s.logoFile && <button type="button" className="btn-ghost h-10 px-4 text-sm" onClick={() => upload('logo', null, true)}>Remove logo</button>}
        </div>
        <div className="flex flex-col gap-3 border-t border-ink-750 pt-4">
          <div><span className="label">Home screen background photos</span><p className="mt-1 text-xs text-fog-600">They cross-fade slowly behind the welcome screen (darkened so text stays readable). Landscape photos of the gym work best. Up to 8.</p></div>
          <div className="flex flex-wrap items-center gap-3">
            {s.homeImages.map((n) => (
              <div key={n} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/files/branding/${n}`} alt="Home background" className="h-24 w-40 rounded-xl object-cover" />
                <button type="button" onClick={() => homeImage(null, n)} className="absolute right-1.5 top-1.5 rounded-lg bg-black/70 px-2 py-1 text-xs font-semibold" aria-label="Remove photo">Remove</button>
              </div>
            ))}
            {s.homeImages.length < 8 && <label className="btn-secondary h-10 cursor-pointer px-4 text-sm">Add photo (PNG/JPEG)<input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => homeImage(e.target.files?.[0] ?? null)} /></label>}
          </div>
        </div>
        <FormError error={up.error} />
      </Section>

      <Section title="UPI payments" sub="No payment gateway is used. Customers scan a QR and staff verify receipt manually. Never enter UPI PINs or bank passwords here.">
        <div className="flex flex-wrap gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="radio" name="pm" checked={s.payment.mode === 'UPI_ID'} onChange={() => set('payment', { ...s.payment, mode: 'UPI_ID' })} className="h-5 w-5 accent-[rgb(var(--accent))]" />Generate an amount-specific QR from our UPI ID (recommended)</label>
          <label className="flex items-center gap-2"><input type="radio" name="pm" checked={s.payment.mode === 'MERCHANT_QR'} onChange={() => set('payment', { ...s.payment, mode: 'MERCHANT_QR' })} className="h-5 w-5 accent-[rgb(var(--accent))]" />Show our existing printed merchant QR image</label>
        </div>
        {s.payment.mode === 'UPI_ID' ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <F label="Verified UPI ID" hint="e.g. yourgym@okhdfcbank — copy it exactly from your merchant app."><input className="field h-11" value={s.payment.upiId} onChange={(e) => set('payment', { ...s.payment, upiId: e.target.value.trim() })} /></F>
            <F label="Payee name (as registered with the bank)"><input className="field h-11" value={s.payment.payeeName} onChange={(e) => set('payment', { ...s.payment, payeeName: e.target.value })} maxLength={60} /></F>
            <div className="md:col-span-2 flex flex-wrap items-start gap-4">
              <button type="button" className="btn-secondary h-10 px-4 text-sm" disabled={testF.busy} onClick={async () => { const r = await testF.run(() => api<{ dataUrl: string; uri: string }>('/api/admin/settings/test-upi', { body: { upiId: s.payment.upiId, payeeName: s.payment.payeeName, amount: '1' } }), { refresh: false }); if (r) setTest(r); }}>Generate ₹1 test QR</button>
              {test && (
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={test.dataUrl} alt="Test UPI QR for ₹1" className="h-40 w-40 rounded-lg bg-white p-2" />
                  <p className="max-w-sm text-xs leading-relaxed text-fog-500">Scan with GPay, PhonePe, Paytm and BHIM during installation. Each should show the correct payee and ₹1.00. Generating a QR does not confirm any payment.<br /><code className="break-all text-fog-600">{test.uri}</code></p>
                </div>
              )}
            </div>
            <FormError error={testF.error} />
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            {s.payment.merchantQrFile
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={`/api/files/payment-qr/${s.payment.merchantQrFile}`} alt="Merchant QR" className="h-40 w-40 rounded-lg bg-white object-contain p-2" />
              : <div className="flex h-40 w-40 items-center justify-center rounded-lg border border-dashed border-ink-600 text-xs text-fog-600">No QR uploaded</div>}
            <div className="flex flex-col gap-2">
              <label className="btn-secondary h-10 cursor-pointer px-4 text-sm">Upload merchant QR (PNG/JPEG)<input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => upload('payment-qr', e.target.files?.[0] ?? null)} /></label>
              <p className="max-w-sm text-xs text-fog-500">Most printed merchant QRs do not contain an amount; customers will be told to enter the displayed amount manually.</p>
              <F label="Payee name shown to customers"><input className="field h-10" value={s.payment.payeeName} onChange={(e) => set('payment', { ...s.payment, payeeName: e.target.value })} maxLength={60} /></F>
            </div>
          </div>
        )}
        <F label="Extra payment instructions"><input className="field h-11" value={s.payment.instructions} onChange={(e) => set('payment', { ...s.payment, instructions: e.target.value })} maxLength={400} /></F>
      </Section>

      <Section title="Registration form fields" sub="Collect only what the gym genuinely needs. Full name and mobile number are always required.">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {(Object.keys(FIELD_LABELS) as FieldKey[]).map((k) => (
            <div key={k} className="flex items-center justify-between gap-3 rounded-xl border border-ink-750 px-4 py-3">
              <span className="text-sm font-medium">{FIELD_LABELS[k]}</span>
              <span className="flex gap-4">
                <Toggle label="Show" checked={s.formFields[k].enabled} onChange={(v) => set('formFields', { ...s.formFields, [k]: { enabled: v, required: v ? s.formFields[k].required : false } })} />
                <Toggle label="Required" checked={s.formFields[k].required} onChange={(v) => set('formFields', { ...s.formFields, [k]: { enabled: s.formFields[k].enabled || v, required: v } })} />
              </span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Kiosk behaviour">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <F label="Reset after inactivity (seconds, including the warning)"><input type="number" min={30} max={900} className="field h-11" value={s.kiosk.inactivitySeconds} onChange={(e) => set('kiosk', { ...s.kiosk, inactivitySeconds: Number(e.target.value) })} /></F>
          <F label="Warning shown for (seconds)"><input type="number" min={5} max={60} className="field h-11" value={s.kiosk.warningSeconds} onChange={(e) => set('kiosk', { ...s.kiosk, warningSeconds: Number(e.target.value) })} /></F>
          <F label="Return to welcome after finishing (seconds)"><input type="number" min={10} max={300} className="field h-11" value={s.kiosk.completionResetSeconds} onChange={(e) => set('kiosk', { ...s.kiosk, completionResetSeconds: Number(e.target.value) })} /></F>
        </div>
        <p className="text-xs text-fog-500">The “Still there?” warning appears after {Math.max(0, s.kiosk.inactivitySeconds - s.kiosk.warningSeconds)} seconds without a touch, then counts down {s.kiosk.warningSeconds} seconds. Enquiries never ask for terms; only joining the gym does.</p>
      </Section>

      <Section title="Minors" sub="Only enable if the gym accepts members under the age below. Date of birth must be shown on the form for age checks to work.">
        <Toggle label="Allow minors with parent or guardian consent" checked={s.minors.allowMinors} onChange={(v) => set('minors', { ...s.minors, allowMinors: v })} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <F label="Guardian consent required under age"><input type="number" min={10} max={21} className="field h-11" value={s.minors.guardianRequiredUnder} onChange={(e) => set('minors', { ...s.minors, guardianRequiredUnder: Number(e.target.value) })} /></F>
          <F label="Minimum age (with consent)"><input type="number" min={5} max={18} className="field h-11" value={s.minors.minimumAge} onChange={(e) => set('minors', { ...s.minors, minimumAge: Number(e.target.value) })} /></F>
        </div>
      </Section>

      <Section title="Backups">
        <Toggle label="Create an automatic backup every day while the server is running" checked={s.backup.autoDailyEnabled} onChange={(v) => set('backup', { ...s.backup, autoDailyEnabled: v })} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <F label="After this hour (0–23)"><input type="number" min={0} max={23} className="field h-11" value={s.backup.autoHour} onChange={(e) => set('backup', { ...s.backup, autoHour: Number(e.target.value) })} /></F>
          <F label="Keep this many automatic backups"><input type="number" min={3} max={365} className="field h-11" value={s.backup.retainCount} onChange={(e) => set('backup', { ...s.backup, retainCount: Number(e.target.value) })} /></F>
          <F label="External copy folder" hint="e.g. E:\GymBackups (USB) or \\NAS\gym — every backup is also copied here."><input className="field h-11" value={s.backup.externalDir} onChange={(e) => set('backup', { ...s.backup, externalDir: e.target.value })} /></F>
        </div>
      </Section>

      <Section title="Data retention">
        <F label="Anonymise enquiry-only customers inactive for (days)" hint="Applies only to closed or archived enquiries with no membership, and only when you run it below."><input type="number" min={30} max={3650} className="field h-11 max-w-xs" value={s.retention.closedEnquiryRetentionDays} onChange={(e) => set('retention', { closedEnquiryRetentionDays: Number(e.target.value) })} /></F>
      </Section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-ink-700 bg-ink-900/95 p-3 backdrop-blur">
        <FormError error={f.error} />
        {f.saved && !f.error && <span className="text-sm text-accent">Settings saved.</span>}
        <button type="submit" disabled={f.busy} className="btn-primary h-11 px-6 text-sm">{f.busy ? 'Saving…' : 'Save settings'}</button>
      </div>
    </form>
  );
}

export function PasswordForm() {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const f = useApiForm();
  return (
    <Section title="Change my password" sub="At least 10 characters with letters and numbers. You will be signed out everywhere after changing it.">
      <form className="grid max-w-3xl grid-cols-1 gap-3 md:grid-cols-3" onSubmit={async (e) => {
        e.preventDefault();
        if (next !== again) { f.setError('The new passwords do not match.'); return; }
        const r = await f.run(() => api('/api/admin/users', { method: 'PUT', body: { currentPassword: cur, newPassword: next } }), { refresh: false });
        if (r) window.location.assign('/admin/login');
      }}>
        <F label="Current password"><input type="password" autoComplete="current-password" className="field h-11" value={cur} onChange={(e) => setCur(e.target.value)} required /></F>
        <F label="New password"><input type="password" autoComplete="new-password" className="field h-11" value={next} onChange={(e) => setNext(e.target.value)} required minLength={10} /></F>
        <F label="Repeat new password"><input type="password" autoComplete="new-password" className="field h-11" value={again} onChange={(e) => setAgain(e.target.value)} required /></F>
        <div className="md:col-span-3"><FormError error={f.error} /></div>
        <div><button disabled={f.busy} className="btn-secondary h-10 px-4 text-sm">Change password</button></div>
      </form>
    </Section>
  );
}

interface U { id: string; username: string; displayName: string; role: string; isActive: boolean; lastLoginAt: string | null }
export function UsersPanel({ users, selfId }: { users: U[]; selfId: string }) {
  const [n, setN] = useState({ username: '', displayName: '', password: '', role: 'STAFF' });
  const f = useApiForm();
  return (
    <Section title="Staff accounts" sub="Staff can manage enquiries, members, payments and documents. Only owners can change plans, terms, settings and backups.">
      <ul className="flex flex-col gap-2">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink-750 px-4 py-3 text-sm">
            <span><strong>{u.displayName}</strong> <span className="text-fog-500">@{u.username} · {u.role === 'OWNER' ? 'Owner' : 'Staff'} · last sign-in {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'never'}</span>{!u.isActive && <span className="ml-2 text-[#F59A8F]">disabled</span>}</span>
            {u.id !== selfId && (
              <span className="flex gap-2">
                <button type="button" className="btn-secondary h-8 px-3 text-xs" onClick={() => { const pw = window.prompt(`New password for ${u.username} (min 10 characters, letters and numbers):`); if (pw) f.run(() => api(`/api/admin/users/${u.id}`, { body: { action: 'reset-password', password: pw } })); }}>Reset password</button>
                <button type="button" className="btn-ghost h-8 px-3 text-xs" onClick={() => f.run(() => api(`/api/admin/users/${u.id}`, { body: { action: 'active', isActive: !u.isActive } }))}>{u.isActive ? 'Disable' : 'Enable'}</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      <form className="grid grid-cols-1 gap-3 border-t border-ink-750 pt-4 md:grid-cols-5" onSubmit={async (e) => { e.preventDefault(); const r = await f.run(() => api('/api/admin/users', { body: n })); if (r) setN({ username: '', displayName: '', password: '', role: 'STAFF' }); }}>
        <F label="Display name"><input className="field h-10" value={n.displayName} onChange={(e) => setN({ ...n, displayName: e.target.value })} required /></F>
        <F label="Username"><input className="field h-10" value={n.username} onChange={(e) => setN({ ...n, username: e.target.value })} required autoComplete="off" /></F>
        <F label="Password"><input type="password" className="field h-10" value={n.password} onChange={(e) => setN({ ...n, password: e.target.value })} required autoComplete="new-password" /></F>
        <F label="Role"><select className="field h-10" value={n.role} onChange={(e) => setN({ ...n, role: e.target.value })}><option value="STAFF">Staff</option><option value="OWNER">Owner</option></select></F>
        <div className="flex items-end"><button disabled={f.busy} className="btn-secondary h-10 w-full px-4 text-sm">Add account</button></div>
        <div className="md:col-span-5"><FormError error={f.error} /></div>
      </form>
    </Section>
  );
}

export function RetentionPanel({ days }: { days: number }) {
  const f = useApiForm();
  const [preview, setPreview] = useState<{ count: number; cutoff: string } | null>(null);
  const [done, setDone] = useState<number | null>(null);
  return (
    <Section title="Run data retention" sub={`Anonymises customers whose only records are closed or archived enquiries not updated in ${days} days. Customers with any membership are never affected. Save settings first if you changed the period.`}>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-secondary h-10 px-4 text-sm" disabled={f.busy} onClick={async () => { setDone(null); const r = await f.run(() => api<{ count: number; cutoff: string }>('/api/admin/retention', { body: { action: 'preview' } }), { refresh: false }); if (r) setPreview(r); }}>Preview</button>
        {preview && <span className="text-sm text-fog-400">{preview.count} customer(s) would be anonymised (inactive before {preview.cutoff.slice(0, 10)}).</span>}
        {preview && preview.count > 0 && <button type="button" className="btn-danger h-10 px-4 text-sm" disabled={f.busy} onClick={async () => {
          if (window.prompt(`This permanently removes personal details from ${preview.count} customer record(s). Create a backup first. Type ANONYMISE to continue.`) !== 'ANONYMISE') return;
          const r = await f.run(() => api<{ anonymised: number }>('/api/admin/retention', { body: { action: 'apply', confirm: 'ANONYMISE' } }));
          if (r) { setDone(r.anonymised); setPreview(null); }
        }}>Anonymise now</button>}
        {done !== null && <span className="text-sm text-accent">{done} record(s) anonymised.</span>}
      </div>
      <FormError error={f.error} />
    </Section>
  );
}
