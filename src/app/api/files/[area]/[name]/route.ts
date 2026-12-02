import fs from 'node:fs';
import { handle, fail } from '@/server/http';
import { ensureUploadOnDisk, uploadPath, type UploadArea } from '@/server/services/uploads';

/** Public: gym logo and payment QR image only (both are shown on the kiosk). */
export const GET = handle(async (_req: Request, { params }: { params: { area: string; name: string } }) => {
  if (params.area !== 'branding' && params.area !== 'payment-qr') return fail('Not found', 404);
  await ensureUploadOnDisk(params.area as UploadArea, params.name);
  const abs = uploadPath(params.area as UploadArea, params.name);
  const type = abs.endsWith('.png') ? 'image/png' : 'image/jpeg';
  return new Response(new Uint8Array(fs.readFileSync(abs)), { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
});

export const dynamic = 'force-dynamic';
