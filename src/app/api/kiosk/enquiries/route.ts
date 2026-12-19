import { kioskRoute } from '@/server/route';
import { ok, readJson, clientIp, fail } from '@/server/http';
import { rateLimit } from '@/server/rateLimit';
import { createKioskEnquiry } from '@/server/services/enquiries';
import { generateInBackground } from '@/server/services/documents';

export const POST = kioskRoute(async (req) => {
  const rl = rateLimit(`kiosk-write:${await clientIp()}`, 30, 10 * 60 * 1000);
  if (!rl.ok) return fail('Too many submissions from this device. Please ask reception.', 429);
  const res = await createKioskEnquiry(await readJson(req));
  if (!res.duplicateSubmission) generateInBackground('enquiry', res.enquiryId);
  return ok({ enquiryReference: res.enquiryReference, firstName: res.firstName, whatsappQr: res.whatsappQr });
});

export const dynamic = 'force-dynamic';
