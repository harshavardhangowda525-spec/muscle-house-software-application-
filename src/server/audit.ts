import { prisma, type Tx } from './db';

export async function audit(
  entry: { adminId?: string | null; action: string; entityType: string; entityId?: string | null; summary?: string },
  tx: Tx = prisma,
): Promise<void> {
  await tx.auditLog.create({
    data: {
      administratorId: entry.adminId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      changeSummary: (entry.summary ?? '').slice(0, 2000),
    },
  });
}
