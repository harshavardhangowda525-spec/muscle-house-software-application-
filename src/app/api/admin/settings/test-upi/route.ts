import QRCode from 'qrcode';
import { z } from 'zod';
import { adminRoute } from '@/server/route';
import { ok, readJson } from '@/server/http';
import { buildUpiUri } from '@/lib/upi';
import { rupeesToPaise } from '@/lib/money';
import { AppError } from '@/server/errors';

/** Generates a test QR so staff can confirm their UPI ID works with common apps during installation. */
export const POST = adminRoute('OWNER', async (req) => {
  const v = z.object({ upiId: z.string(), payeeName: z.string(), amount: z.string().default('1') }).parse(await readJson(req));
  let uri: string;
  try {
    uri = buildUpiUri({ vpa: v.upiId, payeeName: v.payeeName, amountPaise: rupeesToPaise(v.amount), note: 'Gym OS test payment' });
  } catch (e) {
    throw new AppError((e as Error).message, 422);
  }
  return ok({ uri, dataUrl: await QRCode.toDataURL(uri, { margin: 1, width: 480 }) });
});

export const dynamic = 'force-dynamic';
