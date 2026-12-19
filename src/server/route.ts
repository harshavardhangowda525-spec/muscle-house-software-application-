import { handle, assertSameOrigin } from './http';
import { requireAdmin, type AdminContext, type Role } from './auth';

type Ctx = { params: Record<string, string> };
/** Next 15 passes route params as a Promise; handlers receive them already resolved. */
type NextCtx = { params: Promise<Record<string, string>> };
const resolve = async (ctx: NextCtx | undefined): Promise<Ctx> => ({ params: (await ctx?.params) ?? {} });

/** Admin API route: same-origin check + server-side session/role authorization. */
export function adminRoute(role: Role | undefined, fn: (req: Request, admin: AdminContext, ctx: Ctx) => Promise<Response>) {
  return handle(async (req: Request, ctx: NextCtx) => {
    assertSameOrigin(req);
    const admin = await requireAdmin(role);
    return fn(req, admin, await resolve(ctx));
  });
}

/** Public kiosk API route (no admin rights; same-origin enforced for writes). */
export function kioskRoute(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return handle(async (req: Request, ctx: NextCtx) => {
    assertSameOrigin(req);
    return fn(req, await resolve(ctx));
  });
}
