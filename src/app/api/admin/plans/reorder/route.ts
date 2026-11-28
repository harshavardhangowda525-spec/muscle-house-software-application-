import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { reorderPlans } from '@/server/services/plans';

export const POST = adminRoute('OWNER', async (req, admin) => {
  const body = (await readJson(req)) as { ids?: string[] };
  await reorderPlans(body.ids ?? [], admin.id);
  return ok({ saved: true });
});

export const dynamic = 'force-dynamic';
