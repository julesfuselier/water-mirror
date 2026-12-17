// POST /api/v1/sessions — fin de douche envoyée par un boîtier (CDC §9.1 B).
// 201 = nouvelle session, 200 = session_uuid déjà reçu (renvoi après micro-coupure).

import { getDb } from '@/lib/server/db';
import { authenticateDevice } from '@/lib/server/device-auth';
import { handle, json, readJson } from '@/lib/server/http';
import { sessionPayload } from '@/lib/server/schemas';
import { ingestSession } from '@/lib/server/sessions';

export const dynamic = 'force-dynamic';

export const POST = handle(async (req: Request) => {
  const db = getDb();
  const device = await authenticateDevice(db, req);
  const payload = sessionPayload.parse(await readJson(req));
  const result = await ingestSession(db, device, payload);
  return json(result.created ? 201 : 200, {
    status: 'accepted',
    duplicate: !result.created,
    session_uuid: payload.session_uuid,
    server_time_utc: result.serverTime.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    config_version: result.configVersion,
    ota_available: result.otaAvailable,
  });
});
