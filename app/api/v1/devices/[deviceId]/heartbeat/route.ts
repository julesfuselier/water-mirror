// POST /api/v1/devices/{device_id}/heartbeat — signal de vie quotidien et mise à jour OTA (CDC §9.1 D).

import { getDb } from '@/lib/server/db';
import { recordHeartbeat } from '@/lib/server/device-config';
import { authenticateDevice } from '@/lib/server/device-auth';
import { handle, json, readJson } from '@/lib/server/http';
import { heartbeatPayload } from '@/lib/server/schemas';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req: Request, ctx: { params: Promise<{ deviceId: string }> }) => {
  const { deviceId } = await ctx.params;
  const db = getDb();
  const device = await authenticateDevice(db, req, deviceId);
  return json(200, await recordHeartbeat(db, device, heartbeatPayload.parse(await readJson(req))));
});
