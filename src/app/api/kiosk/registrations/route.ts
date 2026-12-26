import { kioskRoute } from '@/server/route';
import { ok, readJson, clientIp, fail } from '@/server/http';
import { rateLimit } from '@/server/rateLimit';
import { verifyKioskToken } from '@/server/tokens';
import { AppError } from '@/server/errors';
import { createKioskRegistration } from '@/server/services/memberships';
import { updateDetailsFromKiosk } from '@/server/services/enquiries';
import { generateInBackground } from '@/server/services/documents';

export const POST = kioskRoute(async (req) => {
  const rl = rateLimit(`kiosk-write:${await clientIp()}`, 30, 10 * 60 * 1000);
  if (!rl.ok) return fail('Too many submissions from this device. Please ask reception.', 429);
  const body = (await readJson(req)) as Record<string, unknown>;
  let enquiryId: string | null = null;
  if (body.continuationToken) {
    const claim = verifyKioskToken(String(body.continuationToken), 'enquiry');
    if (!claim) throw new AppError('Your session has expired. Please start again with "Already Enquired".', 401, 'TOKEN_EXPIRED');
    enquiryId = claim.id;
  }
  const res = await createKioskRegistration(body, enquiryId);
  generateInBackground('membership', res.membershipId);
  if (enquiryId) generateInBackground('enquiry', enquiryId);
  return ok({ membershipReference: res.membershipReference, token: res.token });
});

/** Continuing customer confirms/updates their details before choosing a plan. */
export const PUT = kioskRoute(async (req) => {
  const body = (await readJson(req)) as Record<string, unknown>;
  const claim = verifyKioskToken(String(body.continuationToken ?? ''), 'enquiry');
  if (!claim) throw new AppError('Your session has expired. Please start again with "Already Enquired".', 401, 'TOKEN_EXPIRED');
  await updateDetailsFromKiosk(claim.id, body.details);
  return ok({ saved: true });
});

export const dynamic = 'force-dynamic';
