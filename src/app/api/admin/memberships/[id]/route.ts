import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { cancelMembership, correctMembership } from '@/server/services/memberships';
import { addNote } from '@/server/services/enquiries';
import { generateMembershipPdf } from '@/server/services/documents';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('cancel'), reason: z.string() }),
  z.object({ action: z.literal('correct'), startDate: z.string().optional(), details: z.unknown().optional() }),
  z.object({ action: z.literal('note'), note: z.string() }),
  z.object({ action: z.literal('pdf') }),
]);

export const PATCH = adminRoute(undefined, async (req, admin, { params }) => {
  const b = body.parse(await readJson(req));
  switch (b.action) {
    case 'cancel': await cancelMembership(params.id, b.reason, admin.id); await generateMembershipPdf(params.id, admin.id).catch(() => undefined); break;
    case 'correct': await correctMembership(params.id, { startDate: b.startDate, details: b.details }, admin.id); await generateMembershipPdf(params.id, admin.id).catch(() => undefined); break;
    case 'note': await addNote({ membershipId: params.id }, b.note, admin.id); break;
    case 'pdf': { const d = await generateMembershipPdf(params.id, admin.id); return ok({ documentId: d.id }); }
  }
  return ok({ saved: true });
});

export const dynamic = 'force-dynamic';
