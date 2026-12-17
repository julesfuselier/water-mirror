// Super-admin (CDC §5.2 E) : supervision des 15 boîtiers, sites partenaires, comptes et invitations.
// Chaque fonction revérifie le rôle ADMIN : les Server Actions ne sont pas la seule porte d'entrée.

import type { Account, Role } from './auth';
import type { Db } from './db';
import { newPairingCode } from './device-auth';
import { ApiError } from './http';

export const ONLINE_WITHIN_HOURS = 26;
const MODES = ['PARTICULIER', 'INTERNAT', 'HOTEL'] as const;
const SITE_TYPES = ['INTERNAT', 'HOTEL', 'AUBERGE', 'FOYER'] as const;
const ROLES: Role[] = ['MEMBER', 'MANAGER', 'ADMIN'];
export type DeviceMode = (typeof MODES)[number];

function assertAdmin(account: Account) {
  if (account.role !== 'ADMIN') throw new ApiError(403, 'forbidden', 'Réservé à l’équipe Water Mirror.');
}

const clean = (v: string | null | undefined, max: number) => {
  const s = (v ?? '').trim().replace(/\s+/g, ' ');
  return s ? s.slice(0, max) : null;
};

// ---------------------------------------------------------------- fleet

export interface FleetDevice {
  deviceId: string;
  siteId: string | null;
  siteName: string | null;
  siteType: string | null;
  mode: DeviceMode;
  label: string | null;
  floor: string | null;
  pairingCode: string;
  configVersion: number;
  firmwareVersion: string | null;
  otaTargetVersion: string | null;
  lastSeenAt: Date | null;
  lastShowerAt: Date | null;
  batteryPct: number | null;
  wifiRssi: number | null;
  online: boolean;
  anomalies7d: number;
  activeProfiles: number;
}

export async function fleet(db: Db, account: Account, now = new Date()): Promise<FleetDevice[]> {
  assertAdmin(account);
  const rows = await db.query<Record<string, unknown>>(
    `select d.device_id, d.site_id, s.name as site_name, s.type as site_type, d.mode, d.label, d.floor, d.pairing_code,
            d.config_version, d.firmware_version, d.ota_target_version, d.last_seen_at, d.battery_pct, d.wifi_rssi,
            (select max(ended_at) from shower_sessions x where x.device_id = d.device_id) as last_shower_at,
            (select count(*) from shower_sessions x where x.device_id = d.device_id and x.has_anomaly and x.ended_at > $1) as anomalies,
            (select count(*) from profiles p where p.device_id = d.device_id and p.is_active) as profiles
       from devices d left join sites s using (site_id) order by d.device_id`,
    [new Date(now.getTime() - 7 * 86_400_000)],
  );
  return rows.map((x) => {
    const lastSeenAt = x.last_seen_at ? new Date(x.last_seen_at as string) : null;
    return {
      deviceId: x.device_id as string,
      siteId: (x.site_id as string) ?? null,
      siteName: (x.site_name as string) ?? null,
      siteType: (x.site_type as string) ?? null,
      mode: x.mode as DeviceMode,
      label: (x.label as string) ?? null,
      floor: (x.floor as string) ?? null,
      pairingCode: x.pairing_code as string,
      configVersion: x.config_version as number,
      firmwareVersion: (x.firmware_version as string) ?? null,
      otaTargetVersion: (x.ota_target_version as string) ?? null,
      lastSeenAt,
      lastShowerAt: x.last_shower_at ? new Date(x.last_shower_at as string) : null,
      batteryPct: (x.battery_pct as number) ?? null,
      wifiRssi: (x.wifi_rssi as number) ?? null,
      online: !!lastSeenAt && now.getTime() - lastSeenAt.getTime() <= ONLINE_WITHIN_HOURS * 3_600_000,
      anomalies7d: Number(x.anomalies),
      activeProfiles: Number(x.profiles),
    };
  });
}

export async function firmwareVersions(db: Db): Promise<string[]> {
  return (await db.query<{ version: string }>('select version from firmware_releases order by created_at desc')).map((r) => r.version);
}

/** Mode, label, floor, OTA target. A mode change bumps config_version (trigger devices_config_version). */
export async function updateDevice(
  db: Db,
  account: Account,
  deviceId: string,
  input: { mode: string; label?: string | null; floor?: string | null; otaTargetVersion?: string | null },
) {
  assertAdmin(account);
  if (!MODES.includes(input.mode as DeviceMode)) throw new ApiError(400, 'invalid_mode', 'Mode inconnu.');
  const ota = clean(input.otaTargetVersion, 40);
  if (ota) {
    const [rel] = await db.query('select 1 from firmware_releases where version = $1', [ota]);
    if (!rel) throw new ApiError(400, 'unknown_firmware', `Version ${ota} non publiée.`);
  }
  const rows = await db.query(
    'update devices set mode = $2, label = $3, floor = $4, ota_target_version = $5 where device_id = $1 returning device_id',
    [deviceId, input.mode, clean(input.label, 40), clean(input.floor, 20), ota],
  );
  if (!rows.length) throw new ApiError(404, 'unknown_device', 'Boîtier introuvable.');
}

/**
 * New occupant (CDC §4.3): the device's profiles are deactivated (history and site statistics kept),
 * a fresh pairing code is issued and, optionally, the device leaves its site.
 */
export async function changeOccupant(db: Db, account: Account, deviceId: string, opts: { detach: boolean }) {
  assertAdmin(account);
  return db.transaction(async (tx) => {
    const [d] = await tx.query('select device_id from devices where device_id = $1 for update', [deviceId]);
    if (!d) throw new ApiError(404, 'unknown_device', 'Boîtier introuvable.');
    await tx.query('update profiles set is_active = false, pin_hash = null where device_id = $1 and is_active', [deviceId]);
    let code = '';
    for (let i = 0; i < 10 && !code; i++) {
      const candidate = newPairingCode();
      const [clash] = await tx.query('select 1 from devices where pairing_code = $1', [candidate]);
      if (!clash) code = candidate;
    }
    await tx.query(`update devices set pairing_code = $2${opts.detach ? ', site_id = null' : ''} where device_id = $1`, [deviceId, code]);
    return { pairingCode: code };
  });
}

// ---------------------------------------------------------------- sites

export interface SiteSummary {
  siteId: string;
  name: string;
  type: string;
  city: string | null;
  priceWater: number | null;
  priceEnergy: number | null;
  devices: string[];
  managers: string[];
}

export async function sitesSummary(db: Db, account: Account): Promise<SiteSummary[]> {
  assertAdmin(account);
  const rows = await db.query<Record<string, unknown>>(
    `select s.site_id, s.name, s.type, s.city, s.price_water_eur_per_l, s.price_energy_eur_per_kwh,
            coalesce((select array_agg(device_id order by device_id) from devices d where d.site_id = s.site_id), '{}') as devices,
            coalesce((select array_agg(email order by email) from accounts a where a.site_id = s.site_id and a.role = 'MANAGER'), '{}') as managers
       from sites s order by (s.type = 'FOYER'), s.name`,
  );
  return rows.map((x) => ({
    siteId: x.site_id as string,
    name: x.name as string,
    type: x.type as string,
    city: (x.city as string) ?? null,
    priceWater: x.price_water_eur_per_l == null ? null : Number(x.price_water_eur_per_l),
    priceEnergy: x.price_energy_eur_per_kwh == null ? null : Number(x.price_energy_eur_per_kwh),
    devices: x.devices as string[],
    managers: x.managers as string[],
  }));
}

const price = (v: string | null | undefined, max: number) => {
  const s = (v ?? '').trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new ApiError(400, 'invalid_price', 'Tarif invalide.');
  return n;
};

export async function createSite(
  db: Db,
  account: Account,
  input: { name: string; type: string; city?: string | null; priceWater?: string | null; priceEnergy?: string | null },
) {
  assertAdmin(account);
  const name = clean(input.name, 80);
  if (!name) throw new ApiError(400, 'invalid_name', 'Indique le nom de l’établissement.');
  if (!SITE_TYPES.includes(input.type as never)) throw new ApiError(400, 'invalid_type', 'Type de site inconnu.');
  const [s] = await db.query<{ site_id: string }>(
    `insert into sites (name, type, city, price_water_eur_per_l, price_energy_eur_per_kwh)
     values ($1, $2, $3, $4, $5) returning site_id`,
    [name, input.type, clean(input.city, 60), price(input.priceWater, 1), price(input.priceEnergy, 5)],
  );
  return s.site_id;
}

/** Device mode that fits a site type: rooms of an internat, short stays of a hotel or hostel. */
export const modeForSite = (type: string): DeviceMode => (type === 'INTERNAT' ? 'INTERNAT' : type === 'FOYER' ? 'PARTICULIER' : 'HOTEL');

/** Attaches a device to a site (or detaches it with siteId null) and adapts its mode to the site type. */
export async function attachDevice(db: Db, account: Account, deviceId: string, siteId: string | null) {
  assertAdmin(account);
  let mode: DeviceMode | null = null;
  if (siteId) {
    const [site] = await db.query<{ type: string }>('select type from sites where site_id = $1', [siteId]);
    if (!site) throw new ApiError(404, 'unknown_site', 'Site introuvable.');
    mode = modeForSite(site.type);
  }
  const rows = await db.query(
    'update devices set site_id = $2, mode = coalesce($3, mode) where device_id = $1 returning device_id',
    [deviceId, siteId, mode],
  );
  if (!rows.length) throw new ApiError(404, 'unknown_device', 'Boîtier introuvable.');
}

// ---------------------------------------------------------------- accounts & invitations

export interface AccountRow {
  user_id: string;
  email: string;
  display_name: string;
  role: Role;
  site_id: string | null;
  site_name: string | null;
  created_at: Date;
}

export async function listAccounts(db: Db, account: Account): Promise<AccountRow[]> {
  assertAdmin(account);
  return db.query<AccountRow>(
    `select a.user_id, a.email, a.display_name, a.role, a.site_id, s.name as site_name, a.created_at
       from accounts a left join sites s using (site_id)
      order by case a.role when 'ADMIN' then 0 when 'MANAGER' then 1 else 2 end, a.email`,
  );
}

export interface InvitationRow {
  invitation_id: string;
  email: string;
  role: Role;
  site_id: string | null;
  site_name: string | null;
  created_at: Date;
}

export async function pendingInvitations(db: Db, account: Account): Promise<InvitationRow[]> {
  assertAdmin(account);
  return db.query<InvitationRow>(
    `select i.invitation_id, i.email, i.role, i.site_id, s.name as site_name, i.created_at
       from invitations i left join sites s using (site_id) where i.accepted_at is null order by i.created_at desc`,
  );
}

export const signupLink = (appUrl: string, email: string, role: Role) =>
  `${appUrl.replace(/\/$/, '')}/register?${new URLSearchParams({ email, next: role === 'ADMIN' ? '/admin/fleet' : '/b2b/overview' })}`;

/**
 * Gives a manager (or admin) access. Existing account with this e-mail: updated at once.
 * Otherwise: pending invitation, applied when the account is first loaded (currentAccount).
 */
export async function inviteAccount(db: Db, account: Account, input: { email: string; role: string; siteId: string | null }) {
  assertAdmin(account);
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'invalid_email', 'Adresse e-mail invalide.');
  if (!ROLES.includes(input.role as Role) || input.role === 'MEMBER') throw new ApiError(400, 'invalid_role', 'Rôle invalide.');
  if (input.role === 'MANAGER' && !input.siteId) throw new ApiError(400, 'site_required', 'Choisis l’établissement du gestionnaire.');
  if (input.siteId) {
    const [s] = await db.query('select 1 from sites where site_id = $1', [input.siteId]);
    if (!s) throw new ApiError(404, 'unknown_site', 'Site introuvable.');
  }
  const siteId = input.role === 'ADMIN' ? null : input.siteId;
  const [existing] = await db.query<{ user_id: string }>('select user_id from accounts where lower(email) = $1', [email]);
  if (existing) {
    await db.query('update accounts set role = $2, site_id = coalesce($3, site_id) where user_id = $1', [existing.user_id, input.role, siteId]);
    return { applied: true as const, email };
  }
  await db.query('delete from invitations where email = $1 and accepted_at is null', [email]);
  await db.query('insert into invitations (email, role, site_id, created_by) values ($1, $2, $3, $4)', [email, input.role, siteId, account.user_id]);
  return { applied: false as const, email };
}

export async function revokeInvitation(db: Db, account: Account, invitationId: string) {
  assertAdmin(account);
  await db.query('delete from invitations where invitation_id = $1 and accepted_at is null', [invitationId]);
}

export async function setAccountRole(db: Db, account: Account, userId: string, role: string, siteId: string | null) {
  assertAdmin(account);
  if (!ROLES.includes(role as Role)) throw new ApiError(400, 'invalid_role', 'Rôle invalide.');
  if (userId === account.user_id && role !== 'ADMIN') throw new ApiError(409, 'self_demotion', 'Tu ne peux pas retirer ton propre accès admin.');
  if (role === 'MANAGER' && !siteId) throw new ApiError(400, 'site_required', 'Un gestionnaire doit être rattaché à un établissement.');
  const rows = await db.query('update accounts set role = $2, site_id = $3 where user_id = $1 returning user_id', [userId, role, siteId || null]);
  if (!rows.length) throw new ApiError(404, 'unknown_account', 'Compte introuvable.');
}
