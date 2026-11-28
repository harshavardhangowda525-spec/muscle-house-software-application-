import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { addNote, setEnquiryArchived, setEnquiryStatus, setInterestedPlan, updateEnquiryCustomer } from '@/server/services/enquiries';
import { convertEnquiryByStaff } from '@/server/services/memberships';
import { generateEnquiryPdf, generateInBackground } from '@/server/services/documents';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status'), status: z.string() }),
  z.object({ action: z.literal('archive') }),
  z.object({ action: z.literal('unarchive') }),
  z.object({ action: z.literal('note'), note: z.string() }),
  z.object({ action: z.literal('details'), details: z.unknown() }),
  z.object({ action: z.literal('plan'), planId: z.string().nullable() }),
  z.object({ action: z.literal('convert'), planId: z.string(), startDate: z.string() }),
  z.object({ action: z.literal('pdf') }),
]);

export const PATCH = adminRoute(undefined, async (req, admin, { params }) => {
  const b = body.parse(await readJson(req));
  const id = params.id;
  switch (b.action) {
    case 'status': await setEnquiryStatus(id, b.status, admin.id); break;
    case 'archive': await setEnquiryArchived(id, true, admin.id); break;
    case 'unarchive': await setEnquiryArchived(id, false, admin.id); break;
    case 'note': await addNote({ enquiryId: id }, b.note, admin.id); break;
    case 'details': await updateEnquiryCustomer(id, b.details, admin.id); break;
    case 'plan': await setInterestedPlan(id, b.planId, admin.id); break;
    case 'convert': {
      const m = await convertEnquiryByStaff(id, { planId: b.planId, startDate: b.startDate }, admin.id);
      generateInBackground('membership', m.id);
      return ok({ membershipId: m.id, membershipReference: m.membershipReference });
    }
    case 'pdf': { const d = await generateEnquiryPdf(id, admin.id); return ok({ documentId: d.id }); }
  }
  return ok({ saved: true });
});

export const dynamic = 'force-dynamic';
