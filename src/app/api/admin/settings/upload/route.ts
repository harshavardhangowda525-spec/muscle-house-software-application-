import { adminRoute } from '@/server/route';
import { ok } from '@/server/http';
import { AppError } from '@/server/errors';
import { getSettings, saveSettings } from '@/server/settings';
import { removeUpload, saveImageUpload } from '@/server/services/uploads';
import { audit } from '@/server/audit';

export const POST = adminRoute('OWNER', async (req, admin) => {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 6 * 1024 * 1024) throw new AppError('Image is too large (maximum 5 MB).', 413);
  const form = await req.formData();
  const target = String(form.get('target') || '');
  const remove = form.get('remove') === '1';
  if (target !== 'logo' && target !== 'payment-qr') throw new AppError('Unknown upload target');
  const s = await getSettings();
  const area = target === 'logo' ? 'branding' : 'payment-qr';
  const old = target === 'logo' ? s.logoFile : s.payment.merchantQrFile;
  let name: string | null = null;
  if (!remove) {
    const file = form.get('file');
    if (!(file instanceof File)) throw new AppError('Choose an image to upload.');
    name = await saveImageUpload(file, area);
  }
  if (target === 'logo') s.logoFile = name; else s.payment.merchantQrFile = name;
  await saveSettings(s);
  removeUpload(area, old);
  await audit({ adminId: admin.id, action: remove ? 'UPLOAD_REMOVED' : 'UPLOAD_REPLACED', entityType: 'Settings', summary: target });
  return ok({ file: name });
});

export const dynamic = 'force-dynamic';
