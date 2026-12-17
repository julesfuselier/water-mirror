// Appairage d'un boîtier à un foyer (CDC §5.1) : QR code (/d/WM-04) ou code à 6 caractères.
// Le code sert aussi d'invitation : un deuxième compte qui le saisit rejoint le même foyer.

import type { Account } from './auth';
import type { Db } from './db';
import { ApiError } from './http';

export interface PairResult {
  deviceId: string;
  siteId: string;
  profileId: string;
  joinedExistingHome: boolean;
}

export function normalizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function pairDevice(db: Db, account: Account, rawCode: string): Promise<PairResult> {
  const code = normalizeCode(rawCode);
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new ApiError(400, 'invalid_code', 'Le code fait 6 caractères (lettres et chiffres).');

  return db.transaction(async (tx) => {
    const [device] = await tx.query<{ device_id: string; site_id: string | null; mode: string }>(
      'select device_id, site_id, mode from devices where pairing_code = $1 for update',
      [code],
    );
    if (!device) throw new ApiError(404, 'unknown_code', 'Code inconnu. Vérifie les caractères affichés sur le boîtier.');
    if (device.mode === 'HOTEL') throw new ApiError(409, 'hotel_device', 'Ce boîtier est en mode hôtel : pas besoin de compte, scanne simplement le QR code.');

    let siteId = account.site_id;
    let joined = false;
    if (device.site_id && siteId && device.site_id !== siteId) {
      throw new ApiError(409, 'other_home', 'Ce boîtier appartient déjà à un autre foyer.');
    }
    if (device.site_id && !siteId) {
      siteId = device.site_id;
      joined = true;
    }
    if (!siteId) {
      const [site] = await tx.query<{ site_id: string }>(
        `insert into sites (name, type) values ($1, 'FOYER') returning site_id`,
        [`Foyer de ${account.display_name}`],
      );
      siteId = site.site_id;
    }
    if (!device.site_id) await tx.query('update devices set site_id = $1 where device_id = $2', [siteId, device.device_id]);
    if (siteId !== account.site_id) await tx.query('update accounts set site_id = $1 where user_id = $2', [siteId, account.user_id]);

    const profileId = await ensureOwnProfile(tx, account, device.device_id);
    return { deviceId: device.device_id, siteId, profileId, joinedExistingHome: joined };
  });
}

/** The account's own shower profile on this device, on the first free button (1–6). */
export async function ensureOwnProfile(db: Db, account: Account, deviceId: string): Promise<string> {
  const [mine] = await db.query<{ profile_id: string }>(
    'select profile_id from profiles where device_id = $1 and user_id = $2 and is_active',
    [deviceId, account.user_id],
  );
  if (mine) return mine.profile_id;
  const slot = await freeSlot(db, deviceId);
  if (!slot) throw new ApiError(409, 'device_full', 'Ce boîtier a déjà 6 profils. Libère un bouton dans « Famille ».');
  const [p] = await db.query<{ profile_id: string }>(
    `insert into profiles (device_id, slot, display_name, short_name, user_id)
     values ($1, $2, $3, $4, $5) returning profile_id`,
    [deviceId, slot, account.display_name, shortName(account.display_name), account.user_id],
  );
  return p.profile_id;
}

export async function freeSlot(db: Db, deviceId: string): Promise<number | null> {
  const rows = await db.query<{ slot: number }>('select slot from profiles where device_id = $1 and is_active and slot is not null', [deviceId]);
  const used = new Set(rows.map((r) => r.slot));
  for (let s = 1; s <= 6; s++) if (!used.has(s)) return s;
  return null;
}

/** Écran de l'ESP32 : 10 caractères max, sans accents exotiques. */
export function shortName(name: string) {
  const ascii = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 -]/g, '').trim();
  return (ascii.split(/\s+/)[0] || 'Profil').slice(0, 10);
}
