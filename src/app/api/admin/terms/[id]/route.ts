import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { deleteDraft, publishTerms, updateDraft } from '@/server/services/terms';

export const PUT = adminRoute('OWNER', async (req, admin, { params }) => ok(await updateDraft(params.id, await readJson(req, 512 * 1024), admin.id)));
export const POST = adminRoute('OWNER', async (_req, admin, { params }) => ok(await publishTerms(params.id, admin.id)));
export const DELETE = adminRoute('OWNER', async (_req, admin, { params }) => { await deleteDraft(params.id, admin.id); return ok({ deleted: true }); });

export const dynamic = 'force-dynamic';
