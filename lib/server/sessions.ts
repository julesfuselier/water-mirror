// Réception d'une douche envoyée par un boîtier (CDC §9.1 B, §9.2, §9.3) :
// idempotence, horodatage différé, validation, calcul des économies, gamification. Tout en une transaction.

import { applyShower } from '../domain/gamification';
import { footprint } from '../domain/savings';
import { checkSession } from '../domain/validation';
import type { Db } from './db';
import type { DeviceRow } from './device-auth';
import { ApiError } from './http';
import type { SessionPayload } from './schemas';
import { loadSettings } from './settings';

interface ProfileRow {
  profile_id: string;
  target_liters: string | null;
  xp: number;
  coins: number;
  streak_count: number;
  best_streak: number;
  last_valid_shower_at: Date | string | null;
}

export interface IngestResult {
  created: boolean;
  configVersion: number;
  otaAvailable: boolean;
  serverTime: Date;
}

const num = (v: string | number | null | undefined) => (v === null || v === undefined ? null : Number(v));

async function resolveProfile(tx: Db, device: DeviceRow, p: SessionPayload): Promise<ProfileRow | null> {
  if (device.mode === 'HOTEL') return null; // pas de profil nominatif en hôtel / auberge (§4.2)
  if (p.profile_id) {
    const [row] = await tx.query<ProfileRow>(
      'select * from profiles where profile_id = $1 and device_id = $2',
      [p.profile_id, device.device_id],
    );
    if (row) return row;
  }
  if (p.profile_slot) {
    const [row] = await tx.query<ProfileRow>(
      'select * from profiles where device_id = $1 and slot = $2 and is_active',
      [device.device_id, p.profile_slot],
    );
    if (row) return row;
  }
  return null; // profil inconnu ou « Invité » : la douche compte pour le site, pas pour un joueur
}

export async function ingestSession(db: Db, device: DeviceRow, p: SessionPayload, source = 'device'): Promise<IngestResult> {
  if (p.device_id !== device.device_id) throw new ApiError(403, 'device_mismatch', 'device_id does not match X-Device-ID.');
  if (p.duration_active_sec > p.duration_total_sec) {
    throw new ApiError(400, 'invalid_payload', 'duration_active_sec cannot exceed duration_total_sec.');
  }

  return db.transaction(async (tx) => {
    const serverTime = new Date();
    const settings = await loadSettings(tx);

    // Lock the device row: sessions of one device are processed one at a time (streaks stay consistent)
    const [locked] = await tx.query<{ site_id: string | null }>('select site_id from devices where device_id = $1 for update', [device.device_id]);

    const [existing] = await tx.query<{ device_id: string }>('select device_id from shower_sessions where session_uuid = $1', [p.session_uuid]);
    if (existing) {
      if (existing.device_id !== device.device_id) throw new ApiError(409, 'uuid_conflict', 'session_uuid already used by another device.');
      await touchDevice(tx, device.device_id, p, serverTime);
      return { created: false, ...(await deviceStatus(tx, device.device_id)), serverTime };
    }

    const endedAt = new Date(serverTime.getTime() - p.seconds_ago * 1000);
    const startedAt = new Date(endedAt.getTime() - p.duration_total_sec * 1000);
    const avgTemp = num(p.avg_temp_c);
    const maxTemp = num(p.max_temp_c);

    const checks = checkSession(
      { durationActiveSec: p.duration_active_sec, volumeLiters: p.volume_liters, avgTempC: avgTemp, maxTempC: maxTemp },
      settings,
    );

    const [site] = locked.site_id
      ? await tx.query<{ price_water_eur_per_l: string | null; price_energy_eur_per_kwh: string | null }>(
          'select price_water_eur_per_l, price_energy_eur_per_kwh from sites where site_id = $1',
          [locked.site_id],
        )
      : [];
    const prices = {
      waterEurPerL: num(site?.price_water_eur_per_l) ?? settings.price_water_eur_per_l,
      energyEurPerKwh: num(site?.price_energy_eur_per_kwh) ?? settings.price_energy_eur_per_kwh,
    };
    // An implausible temperature would distort the energy figures: fall back to the reference
    const tempForEnergy = checks.anomalyReasons.some((r) => r.startsWith('temp')) ? null : avgTemp;
    const fp = footprint(p.volume_liters, tempForEnergy, settings, prices);

    const profile = await resolveProfile(tx, device, p);
    const target = num(profile?.target_liters) ?? Number(device.default_target_liters) ?? settings.default_target_liters;

    let game = { xpAwarded: 0, coinsAwarded: 0, streakAfter: null as number | null };
    // Micro-écoulements et anomalies ne rapportent rien et ne touchent pas la série (§9.2)
    if (profile && checks.isValidShower && !checks.hasAnomaly) {
      const result = applyShower(
        {
          xp: profile.xp,
          coins: profile.coins,
          streakCount: profile.streak_count,
          bestStreak: profile.best_streak,
          lastValidShowerAt: profile.last_valid_shower_at ? new Date(profile.last_valid_shower_at) : null,
        },
        { volumeLiters: p.volume_liters, targetLiters: target, endedAt },
        settings,
      );
      // An old session arriving late must not move the "last shower" date backwards
      await tx.query(
        `update profiles set xp = $2, coins = $3, streak_count = $4, best_streak = $5,
           last_valid_shower_at = greatest(coalesce(last_valid_shower_at, $6::timestamptz), $6::timestamptz)
         where profile_id = $1`,
        [profile.profile_id, result.next.xp, result.next.coins, result.next.streakCount, result.next.bestStreak, endedAt],
      );
      game = { xpAwarded: result.xpAwarded, coinsAwarded: result.coinsAwarded, streakAfter: result.streakAfter };
    }

    await tx.query(
      `insert into shower_sessions (
         session_uuid, device_id, site_id, profile_id, started_at, ended_at, received_at,
         duration_active_sec, duration_total_sec, volume_liters, avg_temp_c, max_temp_c, firmware_version,
         is_valid_shower, has_anomaly, anomaly_reasons, target_liters,
         energy_kwh, cost_eur, saved_liters, saved_kwh, saved_eur,
         xp_awarded, coins_awarded, streak_after, source)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)`,
      [
        p.session_uuid, device.device_id, locked.site_id, profile?.profile_id ?? null, startedAt, endedAt, serverTime,
        p.duration_active_sec, p.duration_total_sec, p.volume_liters, avgTemp, maxTemp, p.firmware_version ?? null,
        checks.isValidShower, checks.hasAnomaly, checks.anomalyReasons, profile ? target : null,
        fp.energyKwh, fp.costEur, fp.savedLiters, fp.savedKwh, fp.savedEur,
        game.xpAwarded, game.coinsAwarded, game.streakAfter, source,
      ],
    );

    await touchDevice(tx, device.device_id, p, serverTime);
    return { created: true, ...(await deviceStatus(tx, device.device_id)), serverTime };
  });
}

async function touchDevice(tx: Db, deviceId: string, p: { firmware_version?: string; battery_pct?: number | null; wifi_rssi?: number | null }, at: Date) {
  await tx.query(
    `update devices set last_seen_at = $2,
       firmware_version = coalesce($3, firmware_version),
       battery_pct = coalesce($4, battery_pct),
       wifi_rssi = coalesce($5, wifi_rssi)
     where device_id = $1`,
    [deviceId, at, p.firmware_version ?? null, p.battery_pct ?? null, p.wifi_rssi ?? null],
  );
}

export async function deviceStatus(tx: Db, deviceId: string) {
  const [d] = await tx.query<{ config_version: number; firmware_version: string | null; ota_target_version: string | null }>(
    'select config_version, firmware_version, ota_target_version from devices where device_id = $1',
    [deviceId],
  );
  return {
    configVersion: d.config_version,
    otaAvailable: !!d.ota_target_version && d.ota_target_version !== d.firmware_version,
  };
}
