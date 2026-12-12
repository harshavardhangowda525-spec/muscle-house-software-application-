import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { getSettings, saveSettings } from '@/server/settings';
import { settingsSchema } from '@/lib/settings-schema';
import { audit } from '@/server/audit';
import { AppError } from '@/server/errors';
import { isValidPayeeName, isValidVpa } from '@/lib/upi';

export const GET = adminRoute('OWNER', async () => ok(await getSettings()));
export const PUT = adminRoute('OWNER', async (req, admin) => {
  const current = await getSettings();
  const incoming = settingsSchema.parse(await readJson(req));
  // File references and demo flag can only be changed by their dedicated actions.
  incoming.logoFile = current.logoFile;
  incoming.homeImages = current.homeImages;
  incoming.payment.merchantQrFile = current.payment.merchantQrFile;
  incoming.demoMode = current.demoMode;
  if (incoming.payment.mode === 'UPI_ID' && (incoming.payment.upiId || incoming.payment.payeeName)) {
    if (!isValidVpa(incoming.payment.upiId)) throw new AppError('payment.upiId: Enter a valid UPI ID such as gymname@okhdfcbank', 422);
    if (!isValidPayeeName(incoming.payment.payeeName)) throw new AppError('payment.payeeName: Enter the payee name exactly as registered with the bank', 422);
  }
  for (const k of Object.keys(incoming.formFields) as (keyof typeof incoming.formFields)[]) {
    if (!incoming.formFields[k].enabled) incoming.formFields[k].required = false;
  }
  const saved = await saveSettings(incoming);
  await audit({ adminId: admin.id, action: 'SETTINGS_UPDATED', entityType: 'Settings', summary: 'Application settings saved' });
  return ok(saved);
});

export const dynamic = 'force-dynamic';
