import { kioskRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { verifyKioskToken } from '@/server/tokens';
import { AppError } from '@/server/errors';
import { getPaymentScreen } from '@/server/services/memberships';

export const POST = kioskRoute(async (req) => {
  const body = (await readJson(req)) as { token?: string };
  const claim = verifyKioskToken(body.token, 'membership');
  if (!claim) throw new AppError('This payment session has expired. Use "Already Enquired" with your registration reference to continue.', 401, 'TOKEN_EXPIRED');
  return ok(await getPaymentScreen(claim.id));
});

export const dynamic = 'force-dynamic';
