import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { prisma, writeBatch } from '../db';
import { audit } from '../audit';
import { AppError, notFound } from '../errors';
import { hashPassword, validatePasswordStrength } from '../auth';

export const usernameSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, '3–30 letters, digits, dot, dash or underscore');

export async function createAdminUser(input: { username: string; displayName: string; password: string; role: 'OWNER' | 'STAFF' }, actorId?: string) {
  const username = usernameSchema.parse(input.username);
  const displayName = z.string().trim().min(1).max(60).parse(input.displayName);
  const weak = validatePasswordStrength(input.password);
  if (weak) throw new AppError(weak, 422);
  if (await prisma.adminUser.findUnique({ where: { username } })) throw new AppError('That username is already taken.', 409);
  const u = await prisma.adminUser.create({ data: { username, displayName, role: input.role, passwordHash: await hashPassword(input.password) } });
  await audit({ adminId: actorId ?? u.id, action: 'ADMIN_USER_CREATED', entityType: 'AdminUser', entityId: u.id, summary: `${username} (${input.role})` });
  return { id: u.id, username: u.username, role: u.role };
}

export async function changePassword(userId: string, current: string, next: string) {
  const u = await prisma.adminUser.findUnique({ where: { id: userId } });
  if (!u) throw notFound('User');
  if (!(await bcrypt.compare(current, u.passwordHash))) throw new AppError('Your current password is incorrect.', 401);
  const weak = validatePasswordStrength(next);
  if (weak) throw new AppError(weak, 422);
  await writeBatch([
    prisma.adminUser.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next) } }),
    prisma.adminSession.deleteMany({ where: { adminUserId: userId } }),
  ]);
  await audit({ adminId: userId, action: 'PASSWORD_CHANGED', entityType: 'AdminUser', entityId: userId });
}

export async function resetPasswordByOwner(userId: string, next: string, ownerId: string) {
  const weak = validatePasswordStrength(next);
  if (weak) throw new AppError(weak, 422);
  await writeBatch([
    prisma.adminUser.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next), failedLogins: 0, lockedUntil: null } }),
    prisma.adminSession.deleteMany({ where: { adminUserId: userId } }),
  ]);
  await audit({ adminId: ownerId, action: 'PASSWORD_RESET', entityType: 'AdminUser', entityId: userId });
}

export async function setUserActive(userId: string, isActive: boolean, ownerId: string) {
  if (userId === ownerId && !isActive) throw new AppError('You cannot deactivate your own account.', 409);
  const u = await prisma.adminUser.findUnique({ where: { id: userId } });
  if (!u) throw notFound('User');
  if (!isActive && u.role === 'OWNER') {
    const owners = await prisma.adminUser.count({ where: { role: 'OWNER', isActive: true } });
    if (owners <= 1) throw new AppError('At least one active owner account is required.', 409);
  }
  await prisma.adminUser.update({ where: { id: userId }, data: { isActive } });
  if (!isActive) await prisma.adminSession.deleteMany({ where: { adminUserId: userId } });
  await audit({ adminId: ownerId, action: isActive ? 'ADMIN_USER_ENABLED' : 'ADMIN_USER_DISABLED', entityType: 'AdminUser', entityId: userId, summary: u.username });
}

export async function listAdminUsers() {
  return prisma.adminUser.findMany({ orderBy: { createdAt: 'asc' }, select: { id: true, username: true, displayName: true, role: true, isActive: true, lastLoginAt: true, createdAt: true } });
}
