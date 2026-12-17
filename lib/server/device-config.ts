// Configuration renvoyée au boîtier (CDC §6.4, §9.1 C) et signal de vie (§9.1 D).

import type { Db } from './db';
import type { DeviceRow } from './device-auth';
import { deviceStatus } from './sessions';
import type { HeartbeatPayload } from './schemas';

export async function deviceConfig(db: Db, device: DeviceRow) {
  const profiles =
    device.mode === 'HOTEL'
      ? [] // aucun profil nominatif en hôtel : l'écran démarre directement (§7.2)
      : await db.query<{ slot: number; profile_id: string; short_name: string; target_liters: string | null; screen_theme: string | null }>(
          `select slot, profile_id, short_name, target_liters, screen_theme
             from profiles where device_id = $1 and is_active and slot is not null
             order by slot limit 6`,
          [device.device_id],
        );
  const [d] = await db.query<DeviceRow>('select * from devices where device_id = $1', [device.device_id]);
  const defaultTarget = Number(d.default_target_liters);
  return {
    device_id: d.device_id,
    config_version: d.config_version,
    mode: d.mode,
    screen_theme: d.screen_theme,
    pause_timeout_sec: d.pause_timeout_sec,
    default_target_liters: defaultTarget,
    profiles: profiles.map((p) => ({
      slot: p.slot,
      profile_id: p.profile_id,
      short_name: p.short_name,
      target_liters: p.target_liters === null ? defaultTarget : Number(p.target_liters),
      screen_theme: p.screen_theme ?? d.screen_theme,
    })),
  };
}

export async function recordHeartbeat(db: Db, device: DeviceRow, p: HeartbeatPayload) {
  const now = new Date();
  await db.query(
    `update devices set last_seen_at = $2,
       firmware_version = coalesce($3, firmware_version),
       battery_pct = coalesce($4, battery_pct),
       wifi_rssi = coalesce($5, wifi_rssi)
     where device_id = $1`,
    [device.device_id, now, p.firmware_version ?? null, p.battery_pct ?? null, p.wifi_rssi ?? null],
  );
  const status = await deviceStatus(db, device.device_id);
  const body: Record<string, unknown> = {
    status: 'ok',
    server_time_utc: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    config_version: status.configVersion,
    ota_available: status.otaAvailable,
  };
  if (status.otaAvailable) {
    const [rel] = await db.query<{ version: string; firmware_url: string; sha256_checksum: string }>(
      `select r.version, r.firmware_url, r.sha256_checksum from devices d
         join firmware_releases r on r.version = d.ota_target_version where d.device_id = $1`,
      [device.device_id],
    );
    if (rel) Object.assign(body, { firmware_version: rel.version, firmware_url: rel.firmware_url, sha256_checksum: rel.sha256_checksum });
    else body.ota_available = false; // target version without a published release: nothing to download
  }
  return body;
}
