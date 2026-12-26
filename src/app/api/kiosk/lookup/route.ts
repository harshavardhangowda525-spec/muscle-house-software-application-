import { kioskRoute } from '@/server/route';
import { ok, readJson, clientIp } from '@/server/http';
import { lookupForContinuation } from '@/server/services/enquiries';

export const POST = kioskRoute(async (req) => ok(await lookupForContinuation(await readJson(req), (await clientIp()))));

export const dynamic = 'force-dynamic';
