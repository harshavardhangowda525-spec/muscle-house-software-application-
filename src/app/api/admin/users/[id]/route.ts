import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { resetPasswordByOwner, setUserActive } from '@/server/services/users';

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('active'), isActive: z.boolean() }),
  z.object({ action: z.literal('reset-password'), password: z.string() }),
]);

export const POST = adminRoute('OWNER', async (req, admin, { params }) => {
  const b = body.parse(await readJson(req));
  if (b.action === 'active') await setUserActive(params.id, b.isActive, admin.id);
  else await resetPasswordByOwner(params.id, b.password, admin.id);
  return ok({ saved: true });
});

export const dynamic = 'force-dynamic';
