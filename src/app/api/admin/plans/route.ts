import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { createPlan, listAllPlans } from '@/server/services/plans';

export const GET = adminRoute(undefined, async () => ok(await listAllPlans()));
export const POST = adminRoute('OWNER', async (req, admin) => ok(await createPlan(await readJson(req), admin.id)));

export const dynamic = 'force-dynamic';
