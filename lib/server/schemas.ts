// Contrat d'API boîtier (CDC §9.1). Les champs suivent les exemples JSON du CDC.

import { z } from 'zod';

const deviceId = z.string().regex(/^WM-\d{2}$/);

export const sessionPayload = z.object({
  session_uuid: z.string().uuid(),
  device_id: deviceId,
  firmware_version: z.string().max(32).optional(),
  profile_slot: z.number().int().min(1).max(6).nullable().optional(),
  profile_id: z.string().max(40).nullable().optional(),
  duration_active_sec: z.number().int().min(0).max(6 * 3600),
  duration_total_sec: z.number().int().min(0).max(6 * 3600),
  volume_liters: z.number().min(0).max(5000),
  avg_temp_c: z.number().min(-20).max(120).nullable().optional(),
  max_temp_c: z.number().min(-20).max(120).nullable().optional(),
  seconds_ago: z.number().int().min(0).max(60 * 24 * 3600).default(0), // jusqu'à 60 jours en file d'attente
  battery_pct: z.number().int().min(0).max(100).nullable().optional(),
  wifi_rssi: z.number().int().min(-120).max(0).nullable().optional(),
});
export type SessionPayload = z.infer<typeof sessionPayload>;

export const heartbeatPayload = z.object({
  firmware_version: z.string().max(32).optional(),
  battery_pct: z.number().int().min(0).max(100).nullable().optional(),
  wifi_rssi: z.number().int().min(-120).max(0).nullable().optional(),
});
export type HeartbeatPayload = z.infer<typeof heartbeatPayload>;
