// GET /api/v1/devices/{device_id}/config — profils et thème à afficher sur le boîtier (CDC §9.1 C).

import { getDb } from '@/lib/server/db';
import { deviceConfig } from '@/lib/server/device-config';
import { authenticateDevice } from '@/lib/server/device-auth';
import { handle, json } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request, ctx: { params: Promise<{ deviceId: string }> }) => {
  const { deviceId } = await ctx.params;
  const db = getDb();
  const device = await authenticateDevice(db, req, deviceId);
  return json(200, await deviceConfig(db, device));
});
