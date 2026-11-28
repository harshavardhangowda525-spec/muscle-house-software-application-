import fs from 'node:fs';
import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { backupPath, deleteBackup, restoreBackup, validateBackup } from '@/server/services/backup';
import { audit } from '@/server/audit';

export const GET = adminRoute('OWNER', async (_req, admin, { params }) => {
  const abs = backupPath(params.name);
  await audit({ adminId: admin.id, action: 'BACKUP_DOWNLOADED', entityType: 'Backup', entityId: params.name });
  return new Response(new Uint8Array(fs.readFileSync(abs)), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${params.name}"`, 'Cache-Control': 'no-store' },
  });
});

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('validate') }),
  z.object({ action: z.literal('restore'), confirm: z.literal('RESTORE') }),
  z.object({ action: z.literal('delete'), confirm: z.literal(true) }),
]);

export const POST = adminRoute('OWNER', async (req, admin, { params }) => {
  const b = body.parse(await readJson(req));
  if (b.action === 'validate') {
    const r = await validateBackup(backupPath(params.name));
    return ok({ valid: true, createdAt: r.manifest.createdAt, files: Object.keys(r.manifest.files).length });
  }
  if (b.action === 'restore') return ok(await restoreBackup(params.name, admin.id));
  deleteBackup(params.name);
  await audit({ adminId: admin.id, action: 'BACKUP_DELETED', entityType: 'Backup', entityId: params.name });
  return ok({ deleted: true });
});

export const dynamic = 'force-dynamic';
