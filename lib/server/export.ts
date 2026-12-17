// Export anonymisé des douches du pilote (CDC §5.2 E, recette n° 4).
// Aucune donnée personnelle : ni nom, ni e-mail, ni identifiant de compte, ni nom de site
// (« Foyer de Lilian » en est une). Profils et sites sont remplacés par des pseudonymes stables :
// HMAC-SHA256 avec EXPORT_PSEUDONYM_SECRET, donc identiques d'un export à l'autre mais impossibles
// à relier à une personne sans le secret.

import type { Account } from './auth';
import { r, toCsv, type CsvFormat } from './csv';
import type { Db } from './db';
import { ApiError } from './http';
import { hmac } from './secrets';

export const EXPORT_COLUMNS = [
  'session_id', 'device_id', 'device_mode', 'site_pseudo', 'site_type', 'profile_pseudo', 'profile_role',
  'started_at_utc', 'ended_at_utc', 'received_at_utc', 'duration_active_sec', 'duration_total_sec',
  'volume_liters', 'avg_temp_c', 'max_temp_c', 'target_liters', 'energy_kwh', 'cost_eur',
  'saved_liters', 'saved_kwh', 'saved_eur', 'xp_awarded', 'coins_awarded', 'streak_after',
  'is_valid_shower', 'has_anomaly', 'anomaly_reasons', 'firmware_version', 'source',
] as const;

/** Column dictionary shown on /admin/export. */
export const EXPORT_DICTIONARY: Record<(typeof EXPORT_COLUMNS)[number], string> = {
  session_id: 'Identifiant aléatoire de la douche (généré par le boîtier)',
  device_id: 'Boîtier WM-01 … WM-15',
  device_mode: 'Mode actuel du boîtier (PARTICULIER, INTERNAT, HOTEL)',
  site_pseudo: 'Pseudonyme stable du site (S-…)',
  site_type: 'FOYER, INTERNAT, HOTEL ou AUBERGE',
  profile_pseudo: 'Pseudonyme stable du profil (P-…), vide si invité ou hôtel',
  profile_role: 'ADULTE, ENFANT, RESIDENT ou INVITE',
  started_at_utc: 'Début (UTC)',
  ended_at_utc: 'Fin (UTC, recalculée avec seconds_ago)',
  received_at_utc: 'Réception par le serveur (UTC)',
  duration_active_sec: 'Durée d’écoulement (s)',
  duration_total_sec: 'Durée totale, pauses comprises (s)',
  volume_liters: 'Volume (L)',
  avg_temp_c: 'Température moyenne (°C)',
  max_temp_c: 'Température maximale (°C)',
  target_liters: 'Objectif en vigueur (L)',
  energy_kwh: 'Énergie de chauffe (kWh)',
  cost_eur: 'Coût eau + énergie (€)',
  saved_liters: 'Économie vs douche de référence (L, négatif = au-dessus)',
  saved_kwh: 'Économie d’énergie (kWh)',
  saved_eur: 'Économie (€)',
  xp_awarded: 'XP gagnés',
  coins_awarded: 'Pièces gagnées',
  streak_after: 'Série après la douche',
  is_valid_shower: '1 = douche valide, 0 = micro-écoulement (§9.2)',
  has_anomaly: '1 = anomalie capteur (§9.2)',
  anomaly_reasons: 'Motifs d’anomalie, séparés par |',
  firmware_version: 'Version du firmware',
  source: 'device, simulator ou import',
};

export const pseudonym = (prefix: 'P' | 'S', id: string) => `${prefix}-${hmac('EXPORT_PSEUDONYM_SECRET', `${prefix}:${id}`).toString('hex').slice(0, 12)}`;

export interface ExportFilters {
  from?: string | null; // YYYY-MM-DD, Europe/Paris, inclusive
  to?: string | null; // YYYY-MM-DD, Europe/Paris, inclusive
  siteId?: string | null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function filterSql(f: ExportFilters, params: unknown[]): string {
  const clauses = ['true'];
  if (f.from) {
    if (!DAY.test(f.from)) throw new ApiError(400, 'invalid_date', 'Date de début invalide.');
    params.push(f.from);
    clauses.push(`x.ended_at >= ($${params.length}::date)::timestamp at time zone 'Europe/Paris'`);
  }
  if (f.to) {
    if (!DAY.test(f.to)) throw new ApiError(400, 'invalid_date', 'Date de fin invalide.');
    params.push(f.to);
    clauses.push(`x.ended_at < ($${params.length}::date + 1)::timestamp at time zone 'Europe/Paris'`);
  }
  if (f.siteId) {
    if (!UUID.test(f.siteId)) throw new ApiError(400, 'invalid_site', 'Site invalide.');
    params.push(f.siteId);
    clauses.push(`x.site_id = $${params.length}`);
  }
  return clauses.join(' and ');
}

export async function countSessions(db: Db, account: Account, f: ExportFilters): Promise<number> {
  if (account.role !== 'ADMIN') throw new ApiError(403, 'forbidden', 'Accès refusé.');
  const params: unknown[] = [];
  const [{ n }] = await db.query<{ n: string }>(`select count(*) as n from shower_sessions x where ${filterSql(f, params)}`, params);
  return Number(n);
}

const iso = (v: unknown, format: CsvFormat) => {
  if (!v) return null;
  const s = new Date(v as string).toISOString().slice(0, 19);
  return format === 'excel' ? s.replace('T', ' ') : `${s}Z`;
};

export async function exportSessions(db: Db, account: Account, f: ExportFilters, format: CsvFormat = 'csv'): Promise<string> {
  if (account.role !== 'ADMIN') throw new ApiError(403, 'forbidden', 'Accès refusé.');
  const params: unknown[] = [];
  // Explicit column list: nothing personal is ever selected (no names, e-mails, user ids, site names)
  const rows = await db.query<Record<string, unknown>>(
    `select x.session_uuid, x.device_id, d.mode as device_mode, x.site_id, s.type as site_type, x.profile_id, p.role as profile_role,
            x.started_at, x.ended_at, x.received_at, x.duration_active_sec, x.duration_total_sec, x.volume_liters,
            x.avg_temp_c, x.max_temp_c, x.target_liters, x.energy_kwh, x.cost_eur, x.saved_liters, x.saved_kwh, x.saved_eur,
            x.xp_awarded, x.coins_awarded, x.streak_after, x.is_valid_shower, x.has_anomaly, x.anomaly_reasons,
            x.firmware_version, x.source
       from shower_sessions x
       join devices d on d.device_id = x.device_id
       left join sites s on s.site_id = x.site_id
       left join profiles p on p.profile_id = x.profile_id
      where ${filterSql(f, params)}
      order by x.ended_at, x.session_uuid`,
    params,
  );
  return toCsv(
    [...EXPORT_COLUMNS],
    rows.map((x) => [
      x.session_uuid as string,
      x.device_id as string,
      x.device_mode as string,
      x.site_id ? pseudonym('S', x.site_id as string) : null,
      (x.site_type as string) ?? null,
      x.profile_id ? pseudonym('P', x.profile_id as string) : null,
      (x.profile_role as string) ?? null,
      iso(x.started_at, format),
      iso(x.ended_at, format),
      iso(x.received_at, format),
      x.duration_active_sec as number,
      x.duration_total_sec as number,
      r(x.volume_liters as string, 2),
      r(x.avg_temp_c as string, 1),
      r(x.max_temp_c as string, 1),
      r(x.target_liters as string, 1),
      r(x.energy_kwh as string, 4),
      r(x.cost_eur as string, 4),
      r(x.saved_liters as string, 2),
      r(x.saved_kwh as string, 4),
      r(x.saved_eur as string, 4),
      x.xp_awarded as number,
      x.coins_awarded as number,
      (x.streak_after as number) ?? null,
      x.is_valid_shower as boolean,
      x.has_anomaly as boolean,
      ((x.anomaly_reasons as string[]) ?? []).join('|'),
      (x.firmware_version as string) ?? null,
      x.source as string,
    ]),
    format,
  );
}
