// Foyer d'un compte MEMBER (CDC §5.2 B) : boîtiers du site, profils, réattribution des douches, avis.
// Chaque lecture et chaque écriture est bornée au site du compte : un identifiant venu du formulaire
// qui n'appartient pas au foyer donne la même erreur qu'un identifiant inconnu.

import { z } from 'zod';
import type { Account } from './auth';
import type { Db } from './db';
import { ApiError } from './http';
import { freeSlot, shortName } from './pairing';
import { showers, type ShowerRow } from './stats';

export interface HouseholdDevice {
  device_id: string;
  label: string | null;
  pairing_code: string;
  mode: string;
  default_target_liters: number;
  firmware_version: string | null;
  last_seen_at: Date | null;
  battery_pct: number | null;
  wifi_rssi: number | null;
  config_version: number;
}

export interface HouseholdProfile {
  profile_id: string;
  device_id: string;
  slot: number | null;
  display_name: string;
  short_name: string;
  role: 'ADULTE' | 'ENFANT' | 'RESIDENT' | 'INVITE';
  interface_mode: 'PRO' | 'LUDIQUE';
  target_liters: number | null;
  /** objectif du profil, ou à défaut celui du boîtier */
  effective_target: number;
  xp: number;
  coins: number;
  streak_count: number;
  best_streak: number;
  avatar_items: string[];
  avatar_equipped: string[];
  user_id: string | null;
  created_at: Date;
}

export interface Household {
  siteId: string;
  siteName: string;
  devices: HouseholdDevice[];
  /** profils actifs de tous les boîtiers du foyer, par boîtier puis bouton */
  profiles: HouseholdProfile[];
  /** profil(s) du compte connecté (un par boîtier) */
  mine: HouseholdProfile[];
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export async function loadHousehold(db: Db, account: Account): Promise<Household | null> {
  if (!account.site_id) return null;
  const [site] = await db.query<{ name: string }>('select name from sites where site_id = $1', [account.site_id]);
  if (!site) return null;
  const devices = (
    await db.query<Record<string, unknown>>(
      `select device_id, label, pairing_code, mode, default_target_liters, firmware_version, last_seen_at, battery_pct, wifi_rssi, config_version
         from devices where site_id = $1 order by device_id`,
      [account.site_id],
    )
  ).map((d) => ({
    ...(d as unknown as HouseholdDevice),
    default_target_liters: Number(d.default_target_liters),
    last_seen_at: d.last_seen_at ? new Date(d.last_seen_at as string) : null,
  }));
  const profiles = (
    await db.query<Record<string, unknown>>(
      `select p.profile_id, p.device_id, p.slot, p.display_name, p.short_name, p.role, p.interface_mode, p.target_liters,
              coalesce(p.target_liters, d.default_target_liters) as effective_target,
              p.xp, p.coins, p.streak_count, p.best_streak, p.avatar_items, p.avatar_equipped, p.user_id, p.created_at
         from profiles p join devices d on d.device_id = p.device_id
        where d.site_id = $1 and p.is_active
        order by p.device_id, p.slot nulls last, p.created_at`,
      [account.site_id],
    )
  ).map((p) => ({
    ...(p as unknown as HouseholdProfile),
    target_liters: num(p.target_liters),
    effective_target: Number(p.effective_target),
    created_at: new Date(p.created_at as string),
  }));
  return {
    siteId: account.site_id,
    siteName: site.name,
    devices,
    profiles,
    mine: profiles.filter((p) => p.user_id === account.user_id),
  };
}

/** Le foyer du compte, ou une erreur lisible s'il n'a pas encore de boîtier. */
async function requireSite(account: Account): Promise<string> {
  if (!account.site_id) throw new ApiError(409, 'no_home', 'Relie d’abord un boîtier à ton compte.');
  return account.site_id;
}

/* ---------------------------------------------------------------- profils */

const optionalTarget = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.'))),
  z.number({ invalid_type_error: 'L’objectif doit être un nombre de litres.' }).min(5, 'Objectif entre 5 et 200 L.').max(200, 'Objectif entre 5 et 200 L.').nullable(),
);

export const profileInput = z.object({
  displayName: z.string().trim().min(1, 'Indique un prénom.').max(40, 'Prénom trop long (40 caractères max).'),
  shortName: z
    .string()
    .trim()
    .max(10, 'Nom court : 10 caractères max (écran du boîtier).')
    .optional()
    .transform((v) => (v ? v : undefined)),
  role: z.enum(['ADULTE', 'ENFANT'], { errorMap: () => ({ message: 'Choisis Adulte ou Enfant.' }) }),
  targetLiters: optionalTarget,
});
export type ProfileInput = z.input<typeof profileInput>;

function parseProfile(input: ProfileInput) {
  const r = profileInput.safeParse(input);
  if (!r.success) throw new ApiError(400, 'invalid_profile', r.error.issues[0]?.message ?? 'Profil invalide.');
  const p = r.data;
  return {
    displayName: p.displayName,
    shortName: p.shortName ?? shortName(p.displayName),
    role: p.role,
    interfaceMode: p.role === 'ENFANT' ? 'LUDIQUE' : 'PRO',
    targetLiters: p.targetLiters,
  };
}

async function deviceInSite(db: Db, siteId: string, deviceId: string) {
  const [d] = await db.query<{ device_id: string }>('select device_id from devices where device_id = $1 and site_id = $2', [deviceId, siteId]);
  if (!d) throw new ApiError(404, 'unknown_device', 'Boîtier introuvable dans ton foyer.');
  return d.device_id;
}

async function profileInSite(db: Db, siteId: string, profileId: string) {
  const [p] = await db.query<{ profile_id: string; device_id: string; user_id: string | null; is_active: boolean }>(
    `select p.profile_id, p.device_id, p.user_id, p.is_active from profiles p join devices d on d.device_id = p.device_id
      where p.profile_id = $1 and d.site_id = $2`,
    [profileId, siteId],
  );
  if (!p || !p.is_active) throw new ApiError(404, 'unknown_profile', 'Profil introuvable dans ton foyer.');
  return p;
}

/** Ajoute un membre sur le premier bouton libre du boîtier. Le trigger incrémente config_version (§6.4). */
export async function addProfile(db: Db, account: Account, deviceId: string, input: ProfileInput): Promise<string> {
  const siteId = await requireSite(account);
  const p = parseProfile(input);
  return db.transaction(async (tx) => {
    const device = await deviceInSite(tx, siteId, deviceId);
    await tx.query('select device_id from devices where device_id = $1 for update', [device]);
    const slot = await freeSlot(tx, device);
    if (!slot) throw new ApiError(409, 'device_full', 'Les 6 boutons du boîtier sont déjà pris. Retire un profil pour en libérer un.');
    const [row] = await tx.query<{ profile_id: string }>(
      `insert into profiles (device_id, slot, display_name, short_name, role, interface_mode, target_liters)
       values ($1, $2, $3, $4, $5, $6, $7) returning profile_id`,
      [device, slot, p.displayName, p.shortName, p.role, p.interfaceMode, p.targetLiters],
    );
    return row.profile_id;
  });
}

export async function updateProfile(db: Db, account: Account, profileId: string, input: ProfileInput): Promise<void> {
  const siteId = await requireSite(account);
  const p = parseProfile(input);
  await profileInSite(db, siteId, profileId);
  await db.query(
    `update profiles set display_name = $2, short_name = $3, role = $4, interface_mode = $5, target_liters = $6 where profile_id = $1`,
    [profileId, p.displayName, p.shortName, p.role, p.interfaceMode, p.targetLiters],
  );
}

/** Retire un membre : le profil est désactivé (bouton libéré), son historique est conservé. */
export async function removeProfile(db: Db, account: Account, profileId: string): Promise<void> {
  const siteId = await requireSite(account);
  const p = await profileInSite(db, siteId, profileId);
  if (p.user_id) {
    throw new ApiError(409, 'linked_profile', p.user_id === account.user_id
      ? 'Tu ne peux pas retirer ton propre profil.'
      : 'Ce profil est relié au compte d’un membre du foyer : il ne peut pas être retiré d’ici.');
  }
  await db.query('update profiles set is_active = false where profile_id = $1', [profileId]);
}

/* ---------------------------------------------------------------- réattribution d'une douche */

export interface HouseholdShower extends ShowerRow {
  profile_name: string | null;
}

/** Dernières douches du foyer (valides ou non), avec le nom du profil attribué. */
export async function recentHouseholdShowers(db: Db, account: Account, limit = 20): Promise<HouseholdShower[]> {
  if (!account.site_id) return [];
  const rows = await showers(db, { siteId: account.site_id }, { limit, includeInvalid: true });
  const ids = [...new Set(rows.map((r) => r.profile_id).filter((v): v is string => !!v))];
  const names = ids.length
    ? await db.query<{ profile_id: string; display_name: string }>('select profile_id, display_name from profiles where profile_id = any($1::text[])', [ids])
    : [];
  const byId = new Map(names.map((n) => [n.profile_id, n.display_name]));
  return rows.map((r) => ({ ...r, profile_name: r.profile_id ? (byId.get(r.profile_id) ?? null) : null }));
}

/**
 * Attribue une douche du foyer à un profil actif du même boîtier (ou la remet « sans profil »).
 * Seul profile_id change : l'XP, les pièces et la série déjà calculés ne sont pas recalculés.
 */
export async function reassignShower(db: Db, account: Account, sessionUuid: string, profileId: string | null): Promise<void> {
  const siteId = await requireSite(account);
  if (!/^[0-9a-f-]{36}$/i.test(sessionUuid)) throw new ApiError(404, 'unknown_session', 'Douche introuvable dans ton foyer.');
  await db.transaction(async (tx) => {
    const [s] = await tx.query<{ device_id: string }>(
      'select device_id from shower_sessions where session_uuid = $1 and site_id = $2 for update',
      [sessionUuid, siteId],
    );
    if (!s) throw new ApiError(404, 'unknown_session', 'Douche introuvable dans ton foyer.');
    if (profileId) {
      const p = await profileInSite(tx, siteId, profileId);
      if (p.device_id !== s.device_id) throw new ApiError(400, 'other_device', 'Ce profil appartient à un autre boîtier que celui de la douche.');
    }
    await tx.query(
      'update shower_sessions set profile_id = $2, reassigned_at = now(), reassigned_by = $3 where session_uuid = $1',
      [sessionUuid, profileId, account.user_id],
    );
  });
}

/* ---------------------------------------------------------------- avis pilote */

export const FEEDBACK_CATEGORIES = {
  general: 'Avis général',
  bug: 'Bug ou mesure étrange',
  ergonomie: 'Écran et ergonomie',
  installation: 'Installation',
  idee: 'Idée',
} as const;

const feedbackInput = z.object({
  deviceId: z.string(),
  rating: z.preprocess((v) => (v === '' || v == null ? null : Number(v)), z.number().int().min(1).max(5).nullable()),
  category: z.enum(Object.keys(FEEDBACK_CATEGORIES) as [keyof typeof FEEDBACK_CATEGORIES, ...(keyof typeof FEEDBACK_CATEGORIES)[]]),
  comment: z.string().trim().max(4000, 'Commentaire trop long (4 000 caractères max).'),
});

export async function submitFeedback(db: Db, account: Account, input: z.input<typeof feedbackInput>): Promise<void> {
  const siteId = await requireSite(account);
  const r = feedbackInput.safeParse(input);
  if (!r.success) throw new ApiError(400, 'invalid_feedback', r.error.issues[0]?.message ?? 'Avis invalide.');
  const f = r.data;
  if (f.rating === null && !f.comment) throw new ApiError(400, 'empty_feedback', 'Donne une note ou écris un commentaire.');
  const device = await deviceInSite(db, siteId, f.deviceId);
  const [mine] = await db.query<{ profile_id: string }>(
    'select profile_id from profiles where device_id = $1 and user_id = $2 and is_active',
    [device, account.user_id],
  );
  await db.query(
    'insert into feedbacks (device_id, profile_id, rating, category, comment, user_id) values ($1, $2, $3, $4, $5, $6)',
    [device, mine?.profile_id ?? null, f.rating, f.category, f.comment || null, account.user_id],
  );
}
