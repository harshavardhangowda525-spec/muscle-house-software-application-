import fs from 'node:fs';
import { adminRoute } from '@/server/route';
import { documentFile } from '@/server/services/documents';

/** Admin-only PDF access. Kiosk users can never reach generated documents. */
export const GET = adminRoute(undefined, async (req, _admin, { params }) => {
  const { abs, fileName } = await documentFile(params.id);
  const inline = new URL(req.url).searchParams.get('download') !== '1';
  return new Response(new Uint8Array(fs.readFileSync(abs)), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${fileName}"`,
      'Cache-Control': 'private, no-store',
    },
  });
});

export const dynamic = 'force-dynamic';
