import { adminRoute } from '@/server/route';
import { ok } from '@/server/http';
import { AppError } from '@/server/errors';
import { importUploadedBackup } from '@/server/services/backup';

export const POST = adminRoute('OWNER', async (req, admin) => {
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) throw new AppError('Choose a backup file.');
  const name = await importUploadedBackup(Buffer.from(await file.arrayBuffer()), admin.id);
  return ok({ fileName: name });
});

export const dynamic = 'force-dynamic';
