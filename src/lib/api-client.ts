'use client';

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string, public issues?: { path: string; message: string }[]) { super(message); }
}

export async function api<T = unknown>(url: string, opts: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.body || opts.form ? 'POST' : 'GET'),
      headers: opts.form ? undefined : { 'Content-Type': 'application/json' },
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError('Cannot reach the gym server. Check the Wi-Fi connection, or ask reception.', 0, 'NETWORK');
  }
  let json: { ok?: boolean; data?: T; error?: string; code?: string; issues?: { path: string; message: string }[] } = {};
  try { json = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok || json.ok === false) throw new ApiError(json.error || 'Something went wrong. Please try again.', res.status, json.code, json.issues);
  return json.data as T;
}

export function newSubmissionKey(): string {
  // crypto.randomUUID needs HTTPS; getRandomValues works on plain-HTTP LAN tablets too.
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToRgbTriplet(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '198 244 50';
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}
