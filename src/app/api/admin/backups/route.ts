import { adminRoute } from '@/server/route';
import { ok } from '@/server/http';
import { createBackup, listBackupFiles } from '@/server/services/backup';

export const GET = adminRoute('OWNER', async () => ok(listBackupFiles()));
export const POST = adminRoute('OWNER', async (_req, admin) => ok(await createBackup('MANUAL', admin.id)));

export const dynamic = 'force-dynamic';
