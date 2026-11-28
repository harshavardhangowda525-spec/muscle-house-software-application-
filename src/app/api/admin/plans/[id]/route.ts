import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { setPlanActive, updatePlan } from '@/server/services/plans';

export const PUT = adminRoute('OWNER', async (req, admin, { params }) => ok(await updatePlan(params.id, await readJson(req), admin.id)));
export const PATCH = adminRoute('OWNER', async (req, admin, { params }) => {
  const body = (await readJson(req)) as { isActive?: boolean };
  return ok(await setPlanActive(params.id, !!body.isActive, admin.id));
});

export const dynamic = 'force-dynamic';
