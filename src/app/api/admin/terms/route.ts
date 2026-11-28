import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { createDraft } from '@/server/services/terms';

export const POST = adminRoute('OWNER', async (req, admin) => ok(await createDraft(await readJson(req, 512 * 1024), admin.id)));

export const dynamic = 'force-dynamic';
