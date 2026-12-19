import { NextResponse } from 'next/server';
import { z } from 'zod';
import { handle, readJson, clientIp, assertSameOrigin } from '@/server/http';
import { login, SESSION_COOKIE, sessionCookieOptions } from '@/server/auth';

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  const v = z.object({ username: z.string().min(1).max(60), password: z.string().min(1).max(200) }).parse(await readJson(req));
  const { token, expiresAt } = await login(v.username, v.password, (await clientIp()));
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(expiresAt));
  return res;
});

export const dynamic = 'force-dynamic';
