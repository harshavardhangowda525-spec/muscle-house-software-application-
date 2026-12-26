import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { prisma, writeBatch } from './db';
import { AppError } from './errors';
import { rateLimit } from './rateLimit';
import { audit } from './audit';

export const SESSION_COOKIE = 'gymos_admin';
const IDLE_MS = 30 * 60 * 1000;
const ABSOLUTE_MS = 12 * 60 * 60 * 1000;
const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;

export type Role = 'OWNER' | 'STAFF';
export interface AdminContext { id: string; username: string; displayName: string; role: Role; sessionId: string }

export function validatePasswordStrength(pw: string): string | null {
  if (pw.length < 10) return 'Password must be at least 10 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain letters and numbers.';
  if (/^(password|admin|gym)/i.test(pw)) return 'Choose a less predictable password.';
  return null;
}

export async function hashPassword(pw: string): Promise<string> {
  return bcrypt.hash(pw, 12);
}

const hashToken = (t: string) => crypto.createHash('sha256').update(t).digest('hex');

/** Dummy hash so unknown usernames take as long as known ones (no enumeration by timing). */
let dummyHash: string | null = null;
function getDummyHash(): string {
  if (!dummyHash) dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 12);
  return dummyHash;
}

export async function login(username: string, password: string, ip: string): Promise<{ token: string; expiresAt: Date }> {
  const ipLimit = rateLimit(`login-ip:${ip}`, 20, 15 * 60 * 1000);
  if (!ipLimit.ok) throw new AppError(`Too many sign-in attempts. Try again in ${Math.ceil(ipLimit.retryAfterSec / 60)} minutes.`, 429, 'RATE_LIMITED');

  const user = await prisma.adminUser.findUnique({ where: { username: username.trim().toLowerCase() } });
  const now = new Date();
  if (user?.lockedUntil && user.lockedUntil > now) {
    throw new AppError('This account is temporarily locked after repeated failed sign-ins. Try again later.', 423, 'LOCKED');
  }
  const ok = await bcrypt.compare(password, user?.passwordHash ?? getDummyHash());
  if (!user || !ok || !user.isActive) {
    if (user) {
      const failed = user.failedLogins + 1;
      await prisma.adminUser.update({
        where: { id: user.id },
        data: { failedLogins: failed >= MAX_FAILED ? 0 : failed, lockedUntil: failed >= MAX_FAILED ? new Date(now.getTime() + LOCK_MS) : null },
      });
      await audit({ adminId: user.id, action: 'LOGIN_FAILED', entityType: 'AdminUser', entityId: user.id, summary: failed >= MAX_FAILED ? 'Account locked for 15 minutes' : `Failed attempt ${failed}` });
      const left = MAX_FAILED - failed;
      if (left > 0) throw new AppError(`Incorrect username or password. ${left} attempt${left === 1 ? '' : 's'} left before a 15-minute lock.`, 401, 'BAD_CREDENTIALS');
      throw new AppError('Too many failed attempts. This account is locked for 15 minutes.', 423, 'LOCKED');
    }
    throw new AppError('Incorrect username or password.', 401, 'BAD_CREDENTIALS');
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + ABSOLUTE_MS);
  await writeBatch([
    prisma.adminSession.create({ data: { tokenHash: hashToken(token), adminUserId: user.id, expiresAt } }),
    prisma.adminUser.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: now } }),
    prisma.adminSession.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  await audit({ adminId: user.id, action: 'LOGIN', entityType: 'AdminUser', entityId: user.id });
  return { token, expiresAt };
}

export async function sessionFromToken(token: string | undefined): Promise<AdminContext | null> {
  if (!token) return null;
  const s = await prisma.adminSession.findUnique({ where: { tokenHash: hashToken(token) }, include: { adminUser: true } });
  if (!s) return null;
  const now = Date.now();
  if (s.expiresAt.getTime() < now || now - s.lastSeenAt.getTime() > IDLE_MS || !s.adminUser.isActive) {
    await prisma.adminSession.delete({ where: { id: s.id } }).catch(() => undefined);
    return null;
  }
  if (now - s.lastSeenAt.getTime() > 60 * 1000) {
    await prisma.adminSession.update({ where: { id: s.id }, data: { lastSeenAt: new Date() } }).catch(() => undefined);
  }
  return { id: s.adminUser.id, username: s.adminUser.username, displayName: s.adminUser.displayName, role: s.adminUser.role as Role, sessionId: s.id };
}

export async function currentAdmin(): Promise<AdminContext | null> {
  return sessionFromToken((await cookies()).get(SESSION_COOKIE)?.value);
}

/** Server-side authorization guard for every admin API route and page. */
export async function requireAdmin(role?: Role): Promise<AdminContext> {
  const admin = await currentAdmin();
  if (!admin) throw new AppError('Please sign in', 401, 'UNAUTHENTICATED');
  if (role === 'OWNER' && admin.role !== 'OWNER') throw new AppError('Only the owner account can do that', 403, 'FORBIDDEN');
  return admin;
}

export async function logout(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) await prisma.adminSession.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export function sessionCookieOptions(expiresAt: Date) {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.GYM_OS_HTTPS === 'true',
    path: '/',
    expires: expiresAt,
  };
}
