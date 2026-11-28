import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { rejectPayment, verifyPayment } from '@/server/services/memberships';
import { generateMembershipPdf } from '@/server/services/documents';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('verify'), method: z.string().optional(), transactionReference: z.string().optional(), note: z.string().optional(), confirmReceived: z.boolean() }),
  z.object({ action: z.literal('reject'), reason: z.string() }),
]);

export const POST = adminRoute(undefined, async (req, admin, { params }) => {
  const b = body.parse(await readJson(req));
  const res = b.action === 'verify' ? await verifyPayment(params.id, b, admin.id) : await rejectPayment(params.id, b.reason, admin.id);
  await generateMembershipPdf(res.membershipId, admin.id).catch(() => undefined);
  return ok(res);
});

export const dynamic = 'force-dynamic';
