import { handle, ok } from '@/server/http';
import { getKioskConfig } from '@/server/services/kiosk';

export const dynamic = 'force-dynamic';
export const GET = handle(async () => ok(await getKioskConfig(), { headers: { 'Cache-Control': 'no-store' } }));
