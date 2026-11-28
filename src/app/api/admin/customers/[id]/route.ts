import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { markDistinct, mergeCustomers } from '@/server/services/customers';
import { addNote } from '@/server/services/enquiries';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('distinct') }),
  z.object({ action: z.literal('merge'), intoId: z.string(), confirm: z.literal(true) }),
  z.object({ action: z.literal('note'), note: z.string() }),
]);

export const POST = adminRoute(undefined, async (req, admin, { params }) => {
  const b = body.parse(await readJson(req));
  if (b.action === 'distinct') await markDistinct(params.id, admin.id);
  else if (b.action === 'merge') await mergeCustomers(params.id, b.intoId, admin.id);
  else await addNote({ customerId: params.id }, b.note, admin.id);
  return ok({ saved: true });
});

export const dynamic = 'force-dynamic';
