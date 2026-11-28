import { handle, assertSameOrigin } from './http';
import { requireAdmin, type AdminContext, type Role } from './auth';

type Ctx = { params: Record<string, string> };

/** Admin API route: same-origin check + server-side session/role authorization. */
export function adminRoute(role: Role | undefined, fn: (req: Request, admin: AdminContext, ctx: Ctx) => Promise<Response>) {
  return handle(async (req: Request, ctx: Ctx) => {
    assertSameOrigin(req);
    const admin = await requireAdmin(role);
    return fn(req, admin, ctx);
  });
}

/** Public kiosk API route (no admin rights; same-origin enforced for writes). */
export function kioskRoute(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return handle(async (req: Request, ctx: Ctx) => {
    assertSameOrigin(req);
    return fn(req, ctx);
  });
}
