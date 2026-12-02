import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { ZodError } from 'zod';
import { AppError } from './errors';
import { ensureDbReady } from './db';
import { logError } from './log';

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error: message, ...extra }, { status });
}

export function clientIp(): string {
  const h = headers();
  // Set by server.mjs from the real socket address (not client-controlled headers).
  if (process.env.VERCEL) return (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  return h.get('x-gymos-client-ip') || '127.0.0.1';
}

/** Wrap a route handler: DB readiness, safe error messages, no PII in logs. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      await ensureDbReady();
      return await fn(...args);
    } catch (e) {
      if (e instanceof AppError) return fail(e.message, e.status, { code: e.code });
      if (e instanceof ZodError) {
        const first = e.issues[0];
        return fail(first ? `${first.path.join('.') || 'Input'}: ${first.message}` : 'Invalid input', 422, {
          code: 'VALIDATION',
          issues: e.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        });
      }
      logError(e);
      return fail('Something went wrong. Please try again or ask staff for help.', 500, { code: 'SERVER_ERROR' });
    }
  };
}

export async function readJson(req: Request, maxBytes = 256 * 1024): Promise<unknown> {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > maxBytes) throw new AppError('Request too large', 413);
  const text = await req.text();
  if (text.length > maxBytes) throw new AppError('Request too large', 413);
  try { return text ? JSON.parse(text) : {}; } catch { throw new AppError('Invalid request body', 400); }
}

/** CSRF defence for cookie-authenticated mutations: Origin (or Referer) must match Host. */
export function assertSameOrigin(req: Request): void {
  if (req.method === 'GET' || req.method === 'HEAD') return;
  const host = req.headers.get('host');
  const origin = req.headers.get('origin') || req.headers.get('referer');
  if (!host || !origin) throw new AppError('Request blocked', 403, 'CSRF');
  try {
    if (new URL(origin).host !== host) throw new Error();
  } catch {
    throw new AppError('Request blocked', 403, 'CSRF');
  }
}
