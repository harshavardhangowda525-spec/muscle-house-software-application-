import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { applyRetention, previewRetention } from '@/server/services/retention';

export const POST = adminRoute('OWNER', async (req, admin) => {
  const b = z.object({ action: z.enum(['preview', 'apply']), confirm: z.string().optional() }).parse(await readJson(req));
  if (b.action === 'preview') { const p = await previewRetention(); return ok({ count: p.count, cutoff: p.cutoff }); }
  if (b.confirm !== 'ANONYMISE') return ok({ count: 0, skipped: true });
  return ok({ anonymised: await applyRetention(admin.id) });
});

export const dynamic = 'force-dynamic';
