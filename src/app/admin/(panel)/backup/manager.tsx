'use client';
import { useState } from 'react';
import { api } from '@/lib/api-client';
import { formatDateTime } from '@/lib/dates';
import { FormError, useApiForm } from '@/components/admin/client';

interface B { fileName: string; size: number; createdAt: string; kind: string }

export function BackupManager({ backups, auto, autoHour, retain }: { backups: B[]; auto: boolean; autoHour: number; retain: number }) {
  const f = useApiForm();
  const [msg, setMsg] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const mb = (n: number) => (n / 1024 / 1024).toFixed(1) + ' MB';
  return (
    <div className="flex flex-col gap-5">
      <section className="card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">Create a backup now</h2>
          <p className="text-sm text-fog-500">Includes the database (consistent snapshot), uploaded logo and QR images, all generated PDFs and configuration. Automatic daily backup: {auto ? `on, after ${autoHour}:00 while the server is running (keeps last ${retain})` : 'off'}.</p>
        </div>
        <button className="btn-primary h-11 px-5 text-sm" disabled={f.busy} onClick={async () => { setMsg(null); const r = await f.run(() => api<{ fileName: string; externalCopy: string | null }>('/api/admin/backups', { method: 'POST' })); if (r) setMsg(`Created ${r.fileName}${r.externalCopy ? ` and copied to ${r.externalCopy}` : ''}.`); }}>{f.busy ? 'Working…' : 'Create backup'}</button>
      </section>
      <FormError error={f.error} />
      {msg && <div className="rounded-lg bg-[#24300F] px-3.5 py-2.5 text-sm text-accent">{msg}</div>}
      <section className="card overflow-x-auto p-0">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="text-left text-xs uppercase tracking-wider text-fog-500"><th className="px-4 py-3">Backup</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Size</th><th className="px-4 py-3" /></tr></thead>
          <tbody>
            {backups.map((b) => (
              <tr key={b.fileName} className="border-t border-ink-750">
                <td className="px-4 py-3 font-medium">{b.fileName}</td>
                <td className="px-4 py-3 capitalize">{b.kind}</td>
                <td className="px-4 py-3 text-fog-400">{formatDateTime(b.createdAt)}</td>
                <td className="px-4 py-3 text-fog-400">{mb(b.size)}</td>
                <td className="flex flex-wrap justify-end gap-1.5 px-4 py-2.5">
                  <a className="btn-secondary h-8 px-3 text-xs" href={`/api/admin/backups/${b.fileName}`}>Download</a>
                  <button className="btn-secondary h-8 px-3 text-xs" disabled={f.busy} onClick={async () => { setMsg(null); const r = await f.run(() => api<{ files: number; createdAt: string }>(`/api/admin/backups/${b.fileName}`, { body: { action: 'validate' } }), { refresh: false }); if (r) setMsg(`${b.fileName} is valid: ${r.files} files, all checksums and the database integrity check passed.`); }}>Validate</button>
                  <button className="btn-danger h-8 px-3 text-xs" disabled={f.busy} onClick={async () => {
                    const typed = window.prompt(`Restore ${b.fileName}?\n\nThis REPLACES all current customers, registrations, documents and uploads with the backup's contents. A safety backup of the current data is created first.\n\nType RESTORE to continue.`);
                    if (typed !== 'RESTORE') return;
                    setMsg(null);
                    const r = await f.run(() => api<{ safetyBackup: string }>(`/api/admin/backups/${b.fileName}`, { body: { action: 'restore', confirm: 'RESTORE' } }), { refresh: false });
                    if (r) { setMsg(`Restored. Your previous data was saved as ${r.safetyBackup}. You will need to sign in again.`); setTimeout(() => window.location.assign('/admin/login'), 3000); }
                  }}>Restore</button>
                  <button className="btn-ghost h-8 px-3 text-xs" disabled={f.busy} onClick={async () => { if (window.confirm(`Delete ${b.fileName} permanently?`)) await f.run(() => api(`/api/admin/backups/${b.fileName}`, { body: { action: 'delete', confirm: true } })); }}>Delete</button>
                </td>
              </tr>
            ))}
            {backups.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-fog-500">No backups yet. Create one now.</td></tr>}
          </tbody>
        </table>
      </section>
      <section className="card flex flex-col gap-3 p-6">
        <h2 className="text-base font-semibold">Bring in a backup from another location</h2>
        <p className="text-sm text-fog-500">Upload a Gym OS backup ZIP (for example from a USB drive). It is validated before it appears in the list above, where you can restore it.</p>
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept=".zip,application/zip" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" aria-label="Backup file" />
          <button className="btn-secondary h-10 px-4 text-sm" disabled={!file || f.busy} onClick={async () => { const fd = new FormData(); fd.append('file', file!); const r = await f.run(() => api<{ fileName: string }>('/api/admin/backups/upload', { form: fd })); if (r) setMsg(`Uploaded and validated as ${r.fileName}.`); }}>Upload &amp; validate</button>
        </div>
      </section>
    </div>
  );
}
