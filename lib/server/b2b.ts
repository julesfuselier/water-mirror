// Espace gestionnaire B2B (CDC §5.2 D) : vue d'ensemble d'un établissement, suivi par chambre,
// gestion des résidents d'internat. Tout est filtré par le site du compte (MANAGER) ;
// l'équipe (ADMIN) choisit le site.

import { projectYearly } from '../domain/savings';
import type { Account } from './auth';
import type { CsvFormat } from './csv';
import { r, toCsv } from './csv';
import type { Db } from './db';
import { ApiError } from './http';
import { freeSlot, shortName } from './pairing';
import { hashPin, isPin, newPin } from './resident';
import { loadSettings } from './settings';
import { dailySeries, showers, summarize } from './stats';

export interface SiteRow {
  site_id: string;
  name: string;
  type: 'FOYER' | 'INTERNAT' | 'HOTEL' | 'AUBERGE';
  city: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Sites an admin can open in the B2B space (establishments first). */
export async function listSites(db: Db): Promise<SiteRow[]> {
  return db.query<SiteRow>(`select site_id, name, type, city from sites order by (type = 'FOYER'), name`);
}

/**
 * The site shown in the B2B space. MANAGER: always their own site (the `requested` parameter is
 * ignored). ADMIN: the requested site, or the first establishment.
 */
export async function proSite(db: Db, account: Account, requested?: string | null): Promise<SiteRow | null> {
  if (account.role === 'MANAGER') {
    if (!account.site_id) return null;
    const [s] = await db.query<SiteRow>('select site_id, name, type, city from sites where site_id = $1', [account.site_id]);
    return s ?? null;
  }
  if (account.role !== 'ADMIN') return null;
  if (requested && UUID.test(requested)) {
    const [s] = await db.query<SiteRow>('select site_id, name, type, city from sites where site_id = $1', [requested]);
    if (s) return s;
  }
  return (await listSites(db))[0] ?? null;
}

/** Device of the manager's site (any device for an admin). 404 otherwise, so other sites stay invisible. */
export async function deviceInScope(db: Db, account: Account, deviceId: string) {
  const [d] = await db.query<{ device_id: string; site_id: string | null; mode: string }>(
    'select device_id, site_id, mode from devices where device_id = $1',
    [deviceId],
  );
  const allowed = d && (account.role === 'ADMIN' || (account.role === 'MANAGER' && account.site_id && d.site_id === account.site_id));
  if (!allowed) throw new ApiError(404, 'unknown_device', 'Boîtier introuvable.');
  return d;
}

// ---------------------------------------------------------------- overview

/**
 * Target of each device that showered on the site. Sessions without a profile (hotel, guest) carry
 * no target of their own: the device's default target (the hotel challenge) applies.
 */
async function deviceTargets(db: Db, siteId: string, fallback: number) {
  const rows = await db.query<{ device_id: string; t: string }>(
    `select device_id, default_target_liters as t from devices
      where site_id = $1 or device_id in (select distinct device_id from shower_sessions where site_id = $1)`,
    [siteId],
  );
  const map = new Map(rows.map((r) => [r.device_id, Number(r.t)]));
  return (deviceId: string, own: number | null) => own ?? map.get(deviceId) ?? fallback;
}

export interface SiteOverview {
  devices: number;
  validShowers: number;
  microFlows: number;
  anomalies: number;
  avgLiters: number | null;
  avgDurationSec: number | null;
  totalWaterLiters: number;
  savedLiters: number;
  savedKwh: number;
  savedEur: number;
  periodDays: number;
  firstAt: Date | null;
  lastAt: Date | null;
  yearly: { liters: number; kwh: number; eur: number };
  refLiters: number;
  underTargetRate: number | null;
  daily: { date: string; count: number; liters: number; avgLiters: number | null }[];
}

export async function siteOverview(db: Db, siteId: string, now = new Date(), chartDays = 30): Promise<SiteOverview> {
  const settings = await loadSettings(db);
  const valid = await showers(db, { siteId }, { limit: 100_000 });
  const s = summarize(valid);
  const [agg] = await db.query<{ micro: string; anomalies: string; water: string | null; first_at: Date | string | null; last_at: Date | string | null }>(
    `select count(*) filter (where not is_valid_shower and not has_anomaly) as micro,
            count(*) filter (where has_anomaly) as anomalies,
            sum(volume_liters) filter (where not has_anomaly) as water,
            min(ended_at) as first_at, max(ended_at) as last_at
       from shower_sessions where site_id = $1`,
    [siteId],
  );
  const [{ n }] = await db.query<{ n: string }>('select count(*) as n from devices where site_id = $1', [siteId]);
  const targetOf = await deviceTargets(db, siteId, settings.default_target_liters);
  const underTarget = valid.filter((v) => v.volume_liters <= targetOf(v.device_id, v.target_liters)).length;
  const firstAt = agg.first_at ? new Date(agg.first_at) : null;
  // at least one day, so that the first afternoon of the pilot does not project absurd figures
  const periodDays = firstAt ? Math.max(1, (now.getTime() - firstAt.getTime()) / 86_400_000) : 0;
  return {
    devices: Number(n),
    validShowers: s.count,
    microFlows: Number(agg.micro),
    anomalies: Number(agg.anomalies),
    avgLiters: s.avgLiters,
    avgDurationSec: s.avgDurationSec,
    totalWaterLiters: Number(agg.water ?? 0),
    savedLiters: s.savedLiters,
    savedKwh: s.savedKwh,
    savedEur: s.savedEur,
    periodDays,
    firstAt,
    lastAt: agg.last_at ? new Date(agg.last_at) : null,
    yearly: {
      liters: projectYearly(s.savedLiters, periodDays),
      kwh: projectYearly(s.savedKwh, periodDays),
      eur: projectYearly(s.savedEur, periodDays),
    },
    refLiters: settings.ref_volume_l,
    underTargetRate: s.count ? underTarget / s.count : null,
    daily: dailySeries(valid, chartDays, now).map((d) => ({ date: d.date, count: d.count, liters: d.liters, avgLiters: d.count ? d.liters / d.count : null })),
  };
}

export const DAILY_CSV_HEADERS = [
  'date', 'douches_valides', 'micro_ecoulements', 'anomalies', 'volume_total_l', 'volume_moyen_l',
  'energie_kwh', 'cout_eur', 'economie_l', 'economie_kwh', 'economie_eur',
];

/** Aggregated daily figures of one site (Europe/Paris days), for the RSE report. */
export async function siteDailyCsv(db: Db, siteId: string, format: CsvFormat): Promise<string> {
  const rows = await db.query<Record<string, string | null>>(
    `select to_char((ended_at at time zone 'Europe/Paris')::date, 'YYYY-MM-DD') as day,
            count(*) filter (where is_valid_shower and not has_anomaly) as valid,
            count(*) filter (where not is_valid_shower and not has_anomaly) as micro,
            count(*) filter (where has_anomaly) as anomalies,
            sum(volume_liters) filter (where not has_anomaly) as water,
            avg(volume_liters) filter (where is_valid_shower and not has_anomaly) as avg_l,
            sum(energy_kwh) filter (where not has_anomaly) as kwh,
            sum(cost_eur) filter (where not has_anomaly) as eur,
            sum(saved_liters) filter (where is_valid_shower and not has_anomaly) as saved_l,
            sum(saved_kwh) filter (where is_valid_shower and not has_anomaly) as saved_kwh,
            sum(saved_eur) filter (where is_valid_shower and not has_anomaly) as saved_eur
       from shower_sessions where site_id = $1 group by 1 order by 1`,
    [siteId],
  );
  return toCsv(
    DAILY_CSV_HEADERS,
    rows.map((x) => [
      x.day, Number(x.valid), Number(x.micro), Number(x.anomalies), r(x.water, 2) ?? 0, r(x.avg_l, 2),
      r(x.kwh, 3) ?? 0, r(x.eur, 2) ?? 0, r(x.saved_l, 2) ?? 0, r(x.saved_kwh, 3) ?? 0, r(x.saved_eur, 2) ?? 0,
    ]),
    format,
  );
}

// ---------------------------------------------------------------- rooms

/** "Possible leak": water ran very long or far beyond any shower. */
export const LEAK_MIN_VOLUME_L = 150;
export const LEAK_MIN_DURATION_SEC = 40 * 60;
/** "Abnormally long shower": more than twice the site median (computed on at least 5 showers). */
export const LONG_SHOWER_FACTOR = 2;
const MIN_SHOWERS_FOR_MEDIAN = 5;

export type FlagKind = 'anomalie' | 'longue' | 'fuite';

export interface RoomRow {
  deviceId: string;
  label: string | null;
  floor: string | null;
  mode: string;
  lastSeenAt: Date | null;
  lastShowerAt: Date | null;
  showers: number;
  waterLiters: number;
  avgLiters: number | null;
  savingRate: number | null;
  anomalies: number;
  longShowers: number;
  leaks: number;
  residents: { profileId: string; displayName: string; shortName: string; slot: number | null; hasPin: boolean; streak: number }[];
}

export interface FlagEvent {
  sessionUuid: string;
  deviceId: string;
  label: string | null;
  endedAt: Date;
  kind: FlagKind;
  volumeLiters: number;
  durationSec: number;
  reasons: string[];
}

export interface FloorRank {
  floor: string;
  rooms: number;
  showers: number;
  savingRate: number | null;
  avgStreak: number | null;
}

export interface RoomsView {
  days: number;
  medianDurationSec: number | null;
  rooms: RoomRow[];
  flags: FlagEvent[];
  floors: FloorRank[];
  isInternat: boolean;
}

interface SessionLite {
  session_uuid: string;
  device_id: string;
  ended_at: Date;
  duration_active_sec: number;
  duration_total_sec: number;
  volume_liters: number;
  target_liters: number | null;
  is_valid_shower: boolean;
  has_anomaly: boolean;
  anomaly_reasons: string[];
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const v = [...values].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

/** Flags of one session: sensor anomaly, abnormally long shower, possible leak. */
export function sessionFlags(s: Pick<SessionLite, 'has_anomaly' | 'is_valid_shower' | 'duration_active_sec' | 'duration_total_sec' | 'volume_liters'>, medianSec: number | null): FlagKind[] {
  const flags: FlagKind[] = [];
  if (s.has_anomaly) flags.push('anomalie');
  if (s.volume_liters > LEAK_MIN_VOLUME_L || s.duration_total_sec > LEAK_MIN_DURATION_SEC) flags.push('fuite');
  else if (s.is_valid_shower && !s.has_anomaly && medianSec && s.duration_active_sec > LONG_SHOWER_FACTOR * medianSec) flags.push('longue');
  return flags;
}

const savingRate = (s: { volume_liters: number; target_liters: number | null }) =>
  s.target_liters ? (s.target_liters - s.volume_liters) / s.target_liters : null;

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

export async function roomsView(db: Db, siteId: string, now = new Date(), days = 30): Promise<RoomsView> {
  const since = new Date(now.getTime() - days * 86_400_000);
  const targetOf = await deviceTargets(db, siteId, (await loadSettings(db)).default_target_liters);
  const [{ type }] = await db.query<{ type: string }>('select type from sites where site_id = $1', [siteId]);
  const devices = await db.query<{ device_id: string; label: string | null; floor: string | null; mode: string; last_seen_at: Date | string | null }>(
    `select device_id, label, floor, mode, last_seen_at from devices where site_id = $1
      order by floor nulls last, label nulls last, device_id`,
    [siteId],
  );
  const sessions = (
    await db.query<Record<string, unknown>>(
      `select session_uuid, device_id, ended_at, duration_active_sec, duration_total_sec, volume_liters, target_liters,
              is_valid_shower, has_anomaly, anomaly_reasons
         from shower_sessions where site_id = $1 and ended_at >= $2 order by ended_at desc`,
      [siteId, since],
    )
  ).map(
    (x): SessionLite => ({
      ...(x as unknown as SessionLite),
      ended_at: new Date(x.ended_at as string),
      volume_liters: Number(x.volume_liters),
      target_liters: targetOf(x.device_id as string, x.target_liters == null ? null : Number(x.target_liters)),
    }),
  );
  const lastShower = await db.query<{ device_id: string; last_at: Date | string }>(
    `select device_id, max(ended_at) as last_at from shower_sessions where device_id = any($1::text[]) group by device_id`,
    [devices.map((d) => d.device_id)],
  );
  const profiles = await db.query<{ profile_id: string; device_id: string; display_name: string; short_name: string; slot: number | null; pin_hash: string | null; streak_count: number }>(
    `select profile_id, device_id, display_name, short_name, slot, pin_hash, streak_count
       from profiles where is_active and device_id = any($1::text[]) order by slot nulls last, display_name`,
    [devices.map((d) => d.device_id)],
  );

  const validOk = sessions.filter((s) => s.is_valid_shower && !s.has_anomaly);
  const medianSec = validOk.length >= MIN_SHOWERS_FOR_MEDIAN ? median(validOk.map((s) => s.duration_active_sec)) : null;
  const labelOf = new Map(devices.map((d) => [d.device_id, d.label]));

  const flags: FlagEvent[] = [];
  for (const s of sessions) {
    for (const kind of sessionFlags(s, medianSec)) {
      flags.push({
        sessionUuid: s.session_uuid, deviceId: s.device_id, label: labelOf.get(s.device_id) ?? null, endedAt: s.ended_at, kind,
        volumeLiters: s.volume_liters, durationSec: kind === 'fuite' ? s.duration_total_sec : s.duration_active_sec, reasons: s.anomaly_reasons,
      });
    }
  }

  const rooms: RoomRow[] = devices.map((d) => {
    const mine = sessions.filter((s) => s.device_id === d.device_id);
    const valid = mine.filter((s) => s.is_valid_shower && !s.has_anomaly);
    const myFlags = flags.filter((f) => f.deviceId === d.device_id);
    const last = lastShower.find((l) => l.device_id === d.device_id);
    return {
      deviceId: d.device_id,
      label: d.label,
      floor: d.floor,
      mode: d.mode,
      lastSeenAt: d.last_seen_at ? new Date(d.last_seen_at) : null,
      lastShowerAt: last ? new Date(last.last_at) : null,
      showers: valid.length,
      waterLiters: mine.filter((s) => !s.has_anomaly).reduce((a, s) => a + s.volume_liters, 0),
      avgLiters: mean(valid.map((s) => s.volume_liters)),
      savingRate: mean(valid.map(savingRate).filter((v): v is number => v !== null)),
      anomalies: myFlags.filter((f) => f.kind === 'anomalie').length,
      longShowers: myFlags.filter((f) => f.kind === 'longue').length,
      leaks: myFlags.filter((f) => f.kind === 'fuite').length,
      residents: profiles
        .filter((p) => p.device_id === d.device_id)
        .map((p) => ({ profileId: p.profile_id, displayName: p.display_name, shortName: p.short_name, slot: p.slot, hasPin: !!p.pin_hash, streak: p.streak_count })),
    };
  });

  // Floor ranking (§6.3 4): average saving rate against each shower's target, then current streaks
  const isInternat = type === 'INTERNAT' || devices.some((d) => d.mode === 'INTERNAT');
  const byFloor = new Map<string, RoomRow[]>();
  for (const room of rooms) {
    const key = room.floor?.trim() || 'Sans étage';
    byFloor.set(key, [...(byFloor.get(key) ?? []), room]);
  }
  const floors: FloorRank[] = [...byFloor.entries()]
    .map(([floor, list]) => {
      const ids = new Set(list.map((l) => l.deviceId));
      const valid = validOk.filter((s) => ids.has(s.device_id));
      return {
        floor,
        rooms: list.length,
        showers: valid.length,
        savingRate: mean(valid.map(savingRate).filter((v): v is number => v !== null)),
        avgStreak: mean(list.flatMap((l) => l.residents.map((p) => p.streak))),
      };
    })
    .sort((a, b) => (b.savingRate ?? -Infinity) - (a.savingRate ?? -Infinity) || (b.avgStreak ?? 0) - (a.avgStreak ?? 0));

  return { days, medianDurationSec: medianSec, rooms, flags: flags.slice(0, 30), floors, isInternat };
}

// ---------------------------------------------------------------- residents (internat)

async function internatDeviceInScope(db: Db, account: Account, deviceId: string) {
  const d = await deviceInScope(db, account, deviceId);
  if (d.mode !== 'INTERNAT') throw new ApiError(409, 'not_internat', 'Ce boîtier n’est pas en mode internat.');
  return d;
}

async function residentInScope(db: Db, account: Account, profileId: string) {
  const [p] = await db.query<{ profile_id: string; device_id: string }>(
    'select profile_id, device_id from profiles where profile_id = $1 and is_active',
    [profileId],
  );
  if (!p) throw new ApiError(404, 'unknown_profile', 'Résident introuvable.');
  await internatDeviceInScope(db, account, p.device_id);
  return p;
}

/** Adds a resident on a room device. Returns the PIN to hand over (generated when not given). */
export async function addResident(db: Db, account: Account, deviceId: string, input: { pseudo: string; slot?: number | null; pin?: string | null }) {
  await internatDeviceInScope(db, account, deviceId);
  const pseudo = input.pseudo.trim().replace(/\s+/g, ' ');
  if (pseudo.length < 2 || pseudo.length > 40) throw new ApiError(400, 'invalid_pseudo', 'Le pseudo fait entre 2 et 40 caractères.');
  const pin = input.pin?.trim() ? input.pin.trim() : newPin();
  if (!isPin(pin)) throw new ApiError(400, 'invalid_pin', 'Le code PIN fait 4 chiffres.');

  const taken = await db.query<{ display_name: string; short_name: string }>(
    'select display_name, short_name from profiles where device_id = $1 and is_active',
    [deviceId],
  );
  const short = shortName(pseudo);
  if (taken.some((t) => t.display_name.toLowerCase() === pseudo.toLowerCase() || t.short_name.toLowerCase() === short.toLowerCase())) {
    throw new ApiError(409, 'pseudo_taken', 'Ce pseudo est déjà utilisé sur ce boîtier.');
  }
  let slot = input.slot ?? null;
  if (slot !== null && (!Number.isInteger(slot) || slot < 1 || slot > 6)) throw new ApiError(400, 'invalid_slot', 'Bouton entre 1 et 6.');
  slot ??= await freeSlot(db, deviceId);
  if (!slot) throw new ApiError(409, 'device_full', 'Ce boîtier a déjà 6 résidents.');
  try {
    const [p] = await db.query<{ profile_id: string }>(
      `insert into profiles (device_id, slot, display_name, short_name, role, pin_hash)
       values ($1, $2, $3, $4, 'RESIDENT', $5) returning profile_id`,
      [deviceId, slot, pseudo, short, hashPin(pin)],
    );
    return { profileId: p.profile_id, pin, slot };
  } catch (e) {
    if (String((e as Error).message).includes('profiles_active_slot')) throw new ApiError(409, 'slot_taken', `Le bouton ${slot} est déjà pris.`);
    throw e;
  }
}

/** New random PIN; the old one stops working and the failure counter is reset. */
export async function resetResidentPin(db: Db, account: Account, profileId: string) {
  await residentInScope(db, account, profileId);
  const pin = newPin();
  await db.query('update profiles set pin_hash = $2 where profile_id = $1', [profileId, hashPin(pin)]);
  await db.query('delete from resident_login_failures where profile_id = $1', [profileId]);
  return { pin };
}

/** The resident leaves: the profile is deactivated (history kept), the button is freed. */
export async function removeResident(db: Db, account: Account, profileId: string) {
  await residentInScope(db, account, profileId);
  await db.query('update profiles set is_active = false, pin_hash = null where profile_id = $1', [profileId]);
}
