import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { createAdminUser, listAdminUsers, changePassword } from '@/server/services/users';

export const GET = adminRoute('OWNER', async () => ok(await listAdminUsers()));
export const POST = adminRoute('OWNER', async (req, admin) => {
  const v = z.object({ username: z.string(), displayName: z.string(), password: z.string(), role: z.enum(['OWNER', 'STAFF']) }).parse(await readJson(req));
  return ok(await createAdminUser(v, admin.id));
});
/** Any signed-in user may change their own password. */
export const PUT = adminRoute(undefined, async (req, admin) => {
  const v = z.object({ currentPassword: z.string(), newPassword: z.string() }).parse(await readJson(req));
  await changePassword(admin.id, v.currentPassword, v.newPassword);
  return ok({ saved: true });
});

export const dynamic = 'force-dynamic';
