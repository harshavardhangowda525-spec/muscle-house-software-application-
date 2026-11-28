import { NextResponse } from 'next/server';
import { handle, assertSameOrigin } from '@/server/http';
import { logout, SESSION_COOKIE } from '@/server/auth';

export const POST = handle(async (req: Request) => {
  assertSameOrigin(req);
  await logout();
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'strict', path: '/', expires: new Date(0) });
  return res;
});

export const dynamic = 'force-dynamic';
