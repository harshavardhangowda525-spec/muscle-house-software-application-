import crypto from 'node:crypto';
import { sessionSecret } from './env';

/**
 * Short-lived signed tokens that let ONE kiosk session continue ONE record
 * (e.g. pay for the registration it just created, or continue a verified enquiry).
 * They are held only in browser memory and expire quickly.
 */
export interface KioskClaim { kind: 'enquiry' | 'membership' | 'customer'; id: string; exp: number }

function sign(data: string): string {
  return crypto.createHmac('sha256', sessionSecret()).update(data).digest('base64url');
}

export function issueKioskToken(kind: KioskClaim['kind'], id: string, ttlSeconds = 30 * 60): string {
  const claim: KioskClaim = { kind, id, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const body = Buffer.from(JSON.stringify(claim)).toString('base64url');
  return body + '.' + sign(body);
}

export function verifyKioskToken(token: string | null | undefined, kind: KioskClaim['kind']): KioskClaim | null {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const claim = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as KioskClaim;
    if (claim.kind !== kind || typeof claim.id !== 'string') return null;
    if (claim.exp < Math.floor(Date.now() / 1000)) return null;
    return claim;
  } catch {
    return null;
  }
}
