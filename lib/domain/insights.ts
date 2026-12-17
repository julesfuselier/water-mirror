// Règles d'affichage de l'espace utilisateur (CDC §5.2 B, §6.3) : séries par période, classement
// équitable du foyer, quêtes, niveau de l'arbre, équivalences, état du boîtier. Fonctions pures.

import { energyKwh, costEur } from './savings';
import type { Settings } from './settings';

export interface ShowerPoint {
  ended_at: Date;
  volume_liters: number;
  target_liters: number | null;
  saved_liters: number;
  profile_id: string | null;
}

/* ---------------------------------------------------------------- calendrier (Europe/Paris) */

const TZ = 'Europe/Paris';
const DAY = 86_400_000;

/** YYYY-MM-DD du jour civil à Paris. */
export const parisDay = (d: Date) => d.toLocaleDateString('fr-CA', { timeZone: TZ });

const keyToUtc = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const utcToKey = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Lundi (YYYY-MM-DD) de la semaine du jour donné. */
export function mondayOf(dayKey: string) {
  const t = keyToUtc(dayKey);
  const dow = (new Date(t).getUTCDay() + 6) % 7; // lundi = 0
  return utcToKey(t - dow * DAY);
}

export const isThisWeek = (d: Date, now = new Date()) => mondayOf(parisDay(d)) === mondayOf(parisDay(now));

/* ---------------------------------------------------------------- séries jour / semaine / mois */

export type Period = 'day' | 'week' | 'month';

export interface SeriesPoint {
  key: string;
  label: string;
  /** libellé long pour les lecteurs d'écran et le tableau */
  longLabel: string;
  count: number;
  avgLiters: number | null;
  totalLiters: number;
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const dayLabel = (key: string) => {
  const [, m, d] = key.split('-').map(Number);
  return { label: `${d}/${m}`, long: `${d} ${MONTHS_LONG[m - 1]}` };
};

export const PERIOD_LENGTH: Record<Period, number> = { day: 14, week: 8, month: 6 };

/** Moyenne de litres par douche et nombre de douches, par jour (14), semaine (8) ou mois (6). Plus ancien d'abord. */
export function periodSeries(rows: ShowerPoint[], period: Period, now = new Date()): SeriesPoint[] {
  const bucketOf = (d: Date) => {
    const day = parisDay(d);
    if (period === 'day') return day;
    if (period === 'week') return mondayOf(day);
    return day.slice(0, 7);
  };
  const today = parisDay(now);
  const keys: string[] = [];
  const n = PERIOD_LENGTH[period];
  for (let i = n - 1; i >= 0; i--) {
    if (period === 'day') keys.push(utcToKey(keyToUtc(today) - i * DAY));
    else if (period === 'week') keys.push(utcToKey(keyToUtc(mondayOf(today)) - i * 7 * DAY));
    else {
      const [y, m] = today.split('-').map(Number);
      const t = new Date(Date.UTC(y, m - 1 - i, 1));
      keys.push(t.toISOString().slice(0, 7));
    }
  }
  const sums = new Map<string, { count: number; liters: number }>();
  for (const r of rows) {
    const k = bucketOf(r.ended_at);
    const b = sums.get(k) ?? { count: 0, liters: 0 };
    b.count += 1;
    b.liters += r.volume_liters;
    sums.set(k, b);
  }
  return keys.map((key) => {
    const b = sums.get(key) ?? { count: 0, liters: 0 };
    let label: string;
    let longLabel: string;
    if (period === 'day') ({ label, long: longLabel } = dayLabel(key));
    else if (period === 'week') {
      const d = dayLabel(key);
      label = d.label;
      longLabel = `semaine du ${d.long}`;
    } else {
      const [y, m] = key.split('-').map(Number);
      label = MONTHS[m - 1];
      longLabel = `${MONTHS_LONG[m - 1]} ${y}`;
    }
    return { key, label, longLabel, count: b.count, totalLiters: b.liters, avgLiters: b.count ? b.liters / b.count : null };
  });
}

/* ---------------------------------------------------------------- classement équitable (§6.3 point 4) */

export interface RankInput {
  profileId: string;
  name: string;
  targetLiters: number;
  streak: number;
}

export interface RankEntry extends RankInput {
  rank: number | null;
  showers: number;
  /** moyenne de (volume / objectif) en %, 100 = pile l'objectif ; plus bas = mieux */
  avgPctOfTarget: number | null;
}

/**
 * Classe les membres sur les douches valides reçues (7 derniers jours en pratique) par
 * pourcentage moyen de leur propre objectif : un enfant à 25 L et un adulte à 40 L sont comparables.
 * Égalité : la série en cours départage, puis le nombre de douches. Sans douche : non classé, en fin de liste.
 */
export function fairRanking(members: RankInput[], rows: ShowerPoint[]): RankEntry[] {
  const entries = members.map((m) => {
    const mine = rows.filter((r) => r.profile_id === m.profileId);
    const pcts = mine.map((r) => (r.volume_liters / (r.target_liters ?? m.targetLiters)) * 100);
    return {
      ...m,
      showers: mine.length,
      avgPctOfTarget: pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : null,
      rank: null as number | null,
    };
  });
  const ranked = entries
    .filter((e) => e.avgPctOfTarget !== null)
    .sort((a, b) => a.avgPctOfTarget! - b.avgPctOfTarget! || b.streak - a.streak || b.showers - a.showers);
  ranked.forEach((e, i) => (e.rank = i + 1));
  const unranked = entries.filter((e) => e.avgPctOfTarget === null).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  return [...ranked, ...unranked];
}

/* ---------------------------------------------------------------- quêtes (calculées, jamais simulées) */

export interface Quest {
  id: string;
  title: string;
  detail: string;
  value: number;
  goal: number;
  unit: string;
  done: boolean;
}

/** Quêtes de la semaine à partir des douches valides de la semaine en cours et de la série. */
export function weeklyQuests(weekRows: ShowerPoint[], targetLiters: number, streak: number): Quest[] {
  const under = weekRows.filter((r) => r.volume_liters <= (r.target_liters ?? targetLiters)).length;
  const saved = Math.max(0, weekRows.reduce((a, r) => a + r.saved_liters, 0));
  const q = (id: string, title: string, detail: string, value: number, goal: number, unit: string): Quest => ({
    id, title, detail, value: Math.min(value, goal), goal, unit, done: value >= goal,
  });
  return [
    q('under-target', '3 douches sous l’objectif', 'Cette semaine, depuis lundi.', under, 3, 'douches'),
    q('saved-100', '100 L préservés', 'Par rapport à une douche de référence, cette semaine.', Math.round(saved), 100, 'L'),
    q('streak-5', 'Une série de 5', 'Cinq douches d’affilée sous l’objectif.', streak, 5, 'douches'),
  ];
}

/* ---------------------------------------------------------------- arbre et équivalences (/app/impact) */

/** Litres préservés (cumul du foyer) requis pour chaque niveau d'arbre (arbre_lvl1 … lvl5). */
export const TREE_THRESHOLDS = [0, 100, 500, 1500, 5000];

export function treeLevel(savedLiters: number) {
  const s = Math.max(0, savedLiters);
  let level = 1;
  TREE_THRESHOLDS.forEach((t, i) => {
    if (s >= t) level = i + 1;
  });
  const next = TREE_THRESHOLDS[level] ?? null;
  const from = TREE_THRESHOLDS[level - 1];
  return { level, next, remaining: next === null ? 0 : next - s, progress: next === null ? 1 : (s - from) / (next - from) };
}

/** Ordres de grandeur affichés comme approximations. */
export const EQUIVALENCES = {
  bottleL: 1.5, // bouteille d'eau
  bathL: 150, // bain courant (150 à 200 L)
  phoneChargeKwh: 0.012, // recharge complète d'un smartphone (~12 Wh)
  ledBulbKwhPerHour: 0.01, // ampoule LED de 10 W
};

export function equivalences(savedLiters: number, savedKwh: number) {
  const l = Math.max(0, savedLiters);
  const k = Math.max(0, savedKwh);
  return {
    bottles: l / EQUIVALENCES.bottleL,
    baths: l / EQUIVALENCES.bathL,
    phoneCharges: k / EQUIVALENCES.phoneChargeKwh,
    ledHours: k / EQUIVALENCES.ledBulbKwhPerHour,
  };
}

/* ---------------------------------------------------------------- « Le saviez-vous ? » */

const fr = (v: number, d = 2) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d }).format(v);

/** Faits connus ou dérivés des formules §6.2 avec les paramètres en vigueur (aucune statistique inventée). */
export function didYouKnow(s: Settings): string[] {
  const prices = { waterEurPerL: s.price_water_eur_per_l, energyEurPerKwh: s.price_energy_eur_per_kwh };
  const refKwh = energyKwh(s.ref_volume_l, s.ref_temp_c, s);
  const refEur = costEur(s.ref_volume_l, refKwh, prices);
  const waterPart = s.ref_volume_l * s.price_water_eur_per_l;
  const energyPart = refKwh * s.price_energy_eur_per_kwh;
  const minus2 = energyKwh(s.ref_volume_l, s.ref_temp_c, s) - energyKwh(s.ref_volume_l, s.ref_temp_c - 2, s);
  const perMinute12 = energyKwh(12, s.ref_temp_c, s);
  return [
    `Chauffer une douche de ${fr(s.ref_volume_l, 0)} L de ${fr(s.cold_water_temp_c, 0)} à ${fr(s.ref_temp_c, 0)} °C demande environ ${fr(refKwh, 1)} kWh.`,
    `Dans une douche de ${fr(s.ref_volume_l, 0)} L, le chauffage pèse plus lourd que l’eau elle-même : ${fr(energyPart)} € d’énergie contre ${fr(waterPart)} € d’eau, soit ${fr(refEur)} € au total.`,
    `Baisser la température de 2 °C sur une douche de ${fr(s.ref_volume_l, 0)} L économise environ ${fr(minus2)} kWh, sans changer de durée.`,
    `Avec un pommeau qui débite 12 L par minute, chaque minute en moins sous la douche, c’est 12 L d’eau et environ ${fr(perMinute12)} kWh de chauffage évités.`,
    'Couper l’eau pendant qu’on se savonne réduit le volume de la douche sans en raccourcir la durée.',
    'Un bain courant demande 150 à 200 L d’eau : deux à trois fois une douche de 70 L.',
    'Environ 97 % de l’eau sur Terre est salée ; l’eau douce facilement accessible en représente une toute petite part.',
  ];
}

/* ---------------------------------------------------------------- état du boîtier (/app/device) */

export const OFFLINE_AFTER_HOURS = 26;

export function deviceStatus(lastSeenAt: Date | null, now = new Date()): 'online' | 'offline' | 'never' {
  if (!lastSeenAt) return 'never';
  return now.getTime() - lastSeenAt.getTime() > OFFLINE_AFTER_HOURS * 3_600_000 ? 'offline' : 'online';
}

export function wifiQuality(rssi: number | null): { label: string; bars: number } | null {
  if (rssi === null || rssi === undefined) return null;
  if (rssi >= -60) return { label: 'Excellent', bars: 4 };
  if (rssi >= -70) return { label: 'Bon', bars: 3 };
  if (rssi >= -80) return { label: 'Moyen', bars: 2 };
  return { label: 'Faible', bars: 1 };
}

/** ABC123 → ABC-123, plus facile à dicter. */
export const formatPairingCode = (code: string) => `${code.slice(0, 3)}-${code.slice(3)}`;
