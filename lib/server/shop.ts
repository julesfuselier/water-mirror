// Boutique et avatar : achat d'un accessoire en Water Coins, équipement, mode d'interface.
// Un compte agit sur son propre profil ou sur un profil de son foyer (ex. un enfant sans compte),
// jamais sur celui d'un autre foyer.

import { canPurchase, equippedFrom, findItem, toggleEquip, type Equipped } from '@/lib/domain/shop';
import type { Account } from './auth';
import type { Db } from './db';
import { ApiError } from './http';

export interface AvatarProfile {
  profile_id: string;
  device_id: string;
  display_name: string;
  role: 'ADULTE' | 'ENFANT' | 'RESIDENT' | 'INVITE';
  interface_mode: 'PRO' | 'LUDIQUE';
  user_id: string | null;
  coins: number;
  xp: number;
  avatar_items: string[];
  avatar_equipped: string[];
  target_liters: number;
}

const COLUMNS = `p.profile_id, p.device_id, p.display_name, p.role, p.interface_mode, p.user_id, p.coins, p.xp,
  p.avatar_items, p.avatar_equipped, coalesce(p.target_liters, d.default_target_liters)::float8 as target_liters`;

/** Active profiles the account may dress up: its own, plus the other profiles of its household. Own first. */
export async function householdProfiles(db: Db, account: Account): Promise<AvatarProfile[]> {
  return db.query<AvatarProfile>(
    `select ${COLUMNS}
       from profiles p join devices d on d.device_id = p.device_id
      where p.is_active and p.role <> 'INVITE'
        and (p.user_id = $1 or ($2::uuid is not null and d.site_id = $2 and d.mode = 'PARTICULIER'))
      order by (p.user_id = $1) desc nulls last, p.slot nulls last, p.created_at`,
    [account.user_id, account.site_id],
  );
}

/** The account's own profile (first device if several), or null before pairing. */
export async function ownProfile(db: Db, account: Account): Promise<AvatarProfile | null> {
  const [p] = await db.query<AvatarProfile>(
    `select ${COLUMNS} from profiles p join devices d on d.device_id = p.device_id
      where p.user_id = $1 and p.is_active order by p.created_at limit 1`,
    [account.user_id],
  );
  return p ?? null;
}

/** Locks and returns a profile after checking that the account may act on it. */
async function lockProfile(tx: Db, account: Account, profileId: string): Promise<AvatarProfile> {
  const [p] = await tx.query<AvatarProfile & { site_id: string | null; mode: string; is_active: boolean }>(
    `select ${COLUMNS}, d.site_id, d.mode, p.is_active
       from profiles p join devices d on d.device_id = p.device_id
      where p.profile_id = $1 for update of p`,
    [profileId],
  );
  const mine = p && p.user_id === account.user_id;
  const household = p && account.site_id !== null && p.site_id === account.site_id && p.mode === 'PARTICULIER';
  if (!p || !p.is_active || !(mine || household)) throw new ApiError(403, 'forbidden_profile', 'Ce profil ne fait pas partie de ton foyer.');
  return p;
}

export async function purchaseItem(db: Db, account: Account, profileId: string, itemId: string) {
  return db.transaction(async (tx) => {
    const p = await lockProfile(tx, account, profileId);
    const check = canPurchase(p.coins, p.avatar_items, itemId);
    if (!check.ok) {
      if (check.reason === 'unknown_item') throw new ApiError(404, 'unknown_item', 'Cet objet n’existe pas.');
      if (check.reason === 'already_owned') throw new ApiError(409, 'already_owned', 'Cet objet est déjà dans ton inventaire.');
      throw new ApiError(409, 'insufficient_coins', `Il manque ${check.missing} Water Coins pour cet objet.`);
    }
    const item = findItem(itemId)!;
    // Guarded update: the conditions are re-checked by Postgres, so two concurrent clicks cannot buy twice.
    const [row] = await tx.query<{ coins: number; avatar_items: string[] }>(
      `update profiles set coins = coins - $2, avatar_items = array_append(avatar_items, $3)
        where profile_id = $1 and coins >= $2 and not ($3 = any(avatar_items))
        returning coins, avatar_items`,
      [profileId, item.price, item.id],
    );
    if (!row) throw new ApiError(409, 'purchase_conflict', 'Achat déjà en cours, réessaie.');
    return { item, coins: row.coins, items: row.avatar_items };
  });
}

export async function equipItem(db: Db, account: Account, profileId: string, itemId: string): Promise<Equipped> {
  return db.transaction(async (tx) => {
    const p = await lockProfile(tx, account, profileId);
    const next = toggleEquip(equippedFrom(p.avatar_equipped, p.avatar_items), p.avatar_items, itemId);
    if (!next) throw new ApiError(409, 'not_owned', 'Achète d’abord cet objet.');
    await tx.query('update profiles set avatar_equipped = $2 where profile_id = $1', [profileId, next]);
    return equippedFrom(next, p.avatar_items);
  });
}

/** Switches the account's own profiles between the Pro and Ludique skins. */
export async function setInterfaceMode(db: Db, account: Account, mode: 'PRO' | 'LUDIQUE') {
  if (mode !== 'PRO' && mode !== 'LUDIQUE') throw new ApiError(400, 'invalid_mode', 'Mode inconnu.');
  const rows = await db.query('update profiles set interface_mode = $2 where user_id = $1 and is_active returning profile_id', [account.user_id, mode]);
  if (!rows.length) throw new ApiError(409, 'no_profile', 'Relie d’abord un boîtier pour avoir un profil.');
}

/** Last valid shower volumes of a profile, most recent first (for Goutti's mood). */
export async function recentVolumes(db: Db, profileId: string): Promise<number[]> {
  const rows = await db.query<{ v: number }>(
    `select volume_liters::float8 as v from shower_sessions
      where profile_id = $1 and is_valid_shower and not has_anomaly order by ended_at desc limit 3`,
    [profileId],
  );
  return rows.map((r) => Number(r.v));
}
