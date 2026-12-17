// Lectures agrégées des douches, partagées par l'espace utilisateur, le B2B et l'admin.
// Toujours filtrées par un périmètre (profil, boîtiers ou site) : jamais de lecture globale côté utilisateur.

import type { Db } from './db';

export type Scope = { profileId: string } | { profileIds: string[] } | { deviceIds: string[] } | { siteId: string } | { all: true };

export interface ShowerRow {
  session_uuid: string;
  device_id: string;
  profile_id: string | null;
  ended_at: Date;
  duration_active_sec: number;
  volume_liters: number;
  avg_temp_c: number | null;
  target_liters: number | null;
  is_valid_shower: boolean;
  has_anomaly: boolean;
  energy_kwh: number;
  cost_eur: number;
  saved_liters: number;
  saved_kwh: number;
  saved_eur: number;
  xp_awarded: number;
  coins_awarded: number;
}

function where(scope: Scope, params: unknown[]): string {
  if ('profileId' in scope) {
    params.push(scope.profileId);
    return `profile_id = $${params.length}`;
  }
  if ('profileIds' in scope) {
    params.push(scope.profileIds);
    return `profile_id = any($${params.length}::text[])`;
  }
  if ('deviceIds' in scope) {
    params.push(scope.deviceIds);
    return `device_id = any($${params.length}::text[])`;
  }
  if ('siteId' in scope) {
    params.push(scope.siteId);
    return `site_id = $${params.length}`;
  }
  return 'true';
}

/** Valid, non-anomalous showers in the scope, most recent first. */
export async function showers(db: Db, scope: Scope, opts: { since?: Date; limit?: number; includeInvalid?: boolean } = {}): Promise<ShowerRow[]> {
  const params: unknown[] = [];
  const clauses = [where(scope, params)];
  if (!opts.includeInvalid) clauses.push('is_valid_shower and not has_anomaly');
  if (opts.since) {
    params.push(opts.since);
    clauses.push(`ended_at >= $${params.length}`);
  }
  params.push(opts.limit ?? 1000);
  const rows = await db.query<Record<string, unknown>>(
    `select session_uuid, device_id, profile_id, ended_at, duration_active_sec, volume_liters, avg_temp_c, target_liters,
            is_valid_shower, has_anomaly, energy_kwh, cost_eur, saved_liters, saved_kwh, saved_eur, xp_awarded, coins_awarded
       from shower_sessions where ${clauses.join(' and ')} order by ended_at desc limit $${params.length}`,
    params,
  );
  // numeric columns come back as strings from Postgres
  return rows.map((r) => ({
    ...(r as unknown as ShowerRow),
    ended_at: new Date(r.ended_at as string),
    volume_liters: Number(r.volume_liters),
    avg_temp_c: r.avg_temp_c == null ? null : Number(r.avg_temp_c),
    target_liters: r.target_liters == null ? null : Number(r.target_liters),
    energy_kwh: Number(r.energy_kwh),
    cost_eur: Number(r.cost_eur),
    saved_liters: Number(r.saved_liters),
    saved_kwh: Number(r.saved_kwh),
    saved_eur: Number(r.saved_eur),
  }));
}

export interface Summary {
  count: number;
  liters: number;
  avgLiters: number | null;
  avgDurationSec: number | null;
  kwh: number;
  eur: number;
  savedLiters: number;
  savedKwh: number;
  savedEur: number;
  underTarget: number;
}

export function summarize(rows: ShowerRow[]): Summary {
  const sum = (f: (r: ShowerRow) => number) => rows.reduce((a, r) => a + f(r), 0);
  const n = rows.length;
  return {
    count: n,
    liters: sum((r) => r.volume_liters),
    avgLiters: n ? sum((r) => r.volume_liters) / n : null,
    avgDurationSec: n ? sum((r) => r.duration_active_sec) / n : null,
    kwh: sum((r) => r.energy_kwh),
    eur: sum((r) => r.cost_eur),
    savedLiters: sum((r) => r.saved_liters),
    savedKwh: sum((r) => r.saved_kwh),
    savedEur: sum((r) => r.saved_eur),
    underTarget: rows.filter((r) => r.target_liters != null && r.volume_liters <= r.target_liters).length,
  };
}

/** One point per calendar day (Europe/Paris), oldest first, including empty days. */
export function dailySeries(rows: ShowerRow[], days: number, now = new Date()) {
  const key = (d: Date) => d.toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' }); // YYYY-MM-DD
  const buckets = new Map<string, ShowerRow[]>();
  for (const r of rows) {
    const k = key(r.ended_at);
    buckets.set(k, [...(buckets.get(k) ?? []), r]);
  }
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now.getTime() - (days - 1 - i) * 86_400_000);
    const k = key(d);
    const list = buckets.get(k) ?? [];
    return { date: k, count: list.length, liters: list.reduce((a, r) => a + r.volume_liters, 0), savedEur: list.reduce((a, r) => a + r.saved_eur, 0) };
  });
}
