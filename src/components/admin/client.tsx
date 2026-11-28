'use client';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api-client';

/** Button that calls an admin API, then refreshes the server-rendered page. */
export function ActionButton({ url, method = 'POST', body, children, className = 'btn-secondary h-10 px-4 text-sm', confirm, onDone, redirectTo, disabled }: {
  url: string; method?: string; body?: unknown; children: ReactNode; className?: string; confirm?: string; onDone?: (data: unknown) => void; redirectTo?: string; disabled?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button type="button" disabled={busy || disabled} className={className}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true); setErr(null);
          try {
            const d = await api(url, { method, body: body ?? {} });
            onDone?.(d);
            if (redirectTo) router.push(redirectTo); else router.refresh();
          } catch (e) { setErr((e as ApiError).message); }
          finally { setBusy(false); }
        }}>
        {busy ? 'Working…' : children}
      </button>
      {err && <span role="alert" className="max-w-xs text-xs text-[#F59A8F]">{err}</span>}
    </span>
  );
}

export function useApiForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  async function run<T>(fn: () => Promise<T>, opts: { refresh?: boolean } = {}): Promise<T | undefined> {
    setBusy(true); setError(null); setSaved(false);
    try {
      const r = await fn();
      setSaved(true);
      if (opts.refresh !== false) router.refresh();
      return r;
    } catch (e) {
      setError((e as ApiError).message);
      return undefined;
    } finally { setBusy(false); }
  }
  return { busy, error, saved, run, setError, router };
}

export function FormError({ error }: { error: string | null }) {
  if (!error) return null;
  return <div role="alert" className="rounded-lg bg-[#2A1714] px-3.5 py-2.5 text-sm text-[#F59A8F]">{error}</div>;
}

export function NoteForm({ url }: { url: string }) {
  const [note, setNote] = useState('');
  const f = useApiForm();
  return (
    <form className="flex flex-col gap-2" onSubmit={async (e) => { e.preventDefault(); if (!note.trim()) return; const r = await f.run(() => api(url, { method: url.includes('/customers/') ? 'POST' : 'PATCH', body: { action: 'note', note } })); if (r !== undefined) setNote(''); }}>
      <label htmlFor="note" className="label">Add internal note</label>
      <textarea id="note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} className="field py-2.5" placeholder="Visible to staff only" />
      <FormError error={f.error} />
      <div><button type="submit" disabled={f.busy || !note.trim()} className="btn-secondary h-10 px-4 text-sm">{f.busy ? 'Saving…' : 'Save note'}</button></div>
    </form>
  );
}

export function PdfButtons({ documentId, regenerateUrl, label = 'PDF' }: { documentId?: string | null; regenerateUrl: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function regenerate(): Promise<string | null> {
    setBusy(true); setErr(null);
    try {
      const d = await api<{ documentId: string }>(regenerateUrl, { method: 'PATCH', body: { action: 'pdf' } });
      router.refresh();
      return d.documentId;
    } catch (e) { setErr((e as ApiError).message); return null; }
    finally { setBusy(false); }
  }
  const open = (id: string, download = false) => window.open(`/api/admin/documents/${id}${download ? '?download=1' : ''}`, '_blank', 'noopener');
  const print = (id: string) => {
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed'; frame.style.width = '0'; frame.style.height = '0'; frame.style.border = '0';
    frame.src = `/api/admin/documents/${id}`;
    frame.onload = () => { try { frame.contentWindow?.focus(); frame.contentWindow?.print(); } catch { open(id); } setTimeout(() => frame.remove(), 60_000); };
    document.body.appendChild(frame);
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-secondary h-10 px-4 text-sm" disabled={busy} onClick={async () => { const id = documentId ?? (await regenerate()); if (id) open(id); }}>Preview {label}</button>
        <button type="button" className="btn-secondary h-10 px-4 text-sm" disabled={busy} onClick={async () => { const id = documentId ?? (await regenerate()); if (id) open(id, true); }}>Download</button>
        <button type="button" className="btn-secondary h-10 px-4 text-sm" disabled={busy} onClick={async () => { const id = documentId ?? (await regenerate()); if (id) print(id); }}>Print</button>
        <button type="button" className="btn-ghost h-10 px-4 text-sm" disabled={busy} onClick={() => regenerate()}>{busy ? 'Generating…' : 'Regenerate'}</button>
      </div>
      {err && <span className="text-xs text-[#F59A8F]">{err}</span>}
    </div>
  );
}
