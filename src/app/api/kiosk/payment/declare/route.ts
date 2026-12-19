import { kioskRoute } from '@/server/route';
import { ok, readJson, clientIp, fail } from '@/server/http';
import { rateLimit } from '@/server/rateLimit';
import { verifyKioskToken } from '@/server/tokens';
import { AppError } from '@/server/errors';
import { declarePayment } from '@/server/services/memberships';

export const POST = kioskRoute(async (req) => {
  const rl = rateLimit(`kiosk-declare:${await clientIp()}`, 30, 10 * 60 * 1000);
  if (!rl.ok) return fail('Too many attempts. Please ask reception.', 429);
  const body = (await readJson(req)) as { token?: string; transactionReference?: string; method?: 'UPI' | 'CARD' | 'CASH' };
  const claim = verifyKioskToken(body.token, 'membership');
  if (!claim) throw new AppError('This payment session has expired. Please ask reception.', 401, 'TOKEN_EXPIRED');
  return ok(await declarePayment(claim.id, body.transactionReference, body.method ?? 'UPI'));
});

export const dynamic = 'force-dynamic';
