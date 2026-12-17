// Moteur de gamification, exécuté côté serveur à chaque douche valide (CDC §9.3).

import type { Settings } from './settings';

export interface PlayerState {
  xp: number;
  coins: number;
  streakCount: number;
  bestStreak: number;
  lastValidShowerAt: Date | null;
}

export interface ShowerForGame {
  volumeLiters: number;
  targetLiters: number;
  endedAt: Date;
}

export interface GameResult {
  xpAwarded: number;
  coinsAwarded: number;
  streakAfter: number;
  next: PlayerState;
}

const BASE_XP = 10;
const BASE_COINS = 5;
const XP_PER_SAVED_LITER = 2;
const COINS_PER_SAVED_LITER = 1;
const MAX_PERF_XP = 50;
const MAX_PERF_COINS = 25;

/** Bonus de série : 3 douches réussies d'affilée +10 XP, 7 : +25, 14 et plus : +50 (§9.3 A). */
export function streakBonus(streak: number): number {
  if (streak >= 14) return 50;
  if (streak >= 7) return 25;
  if (streak >= 3) return 10;
  return 0;
}

/** Série (§9.3 C). */
export function nextStreak(previous: number, shower: ShowerForGame, lastValidShowerAt: Date | null, s: Settings): number {
  const gapHours = lastValidShowerAt ? (shower.endedAt.getTime() - lastValidShowerAt.getTime()) / 3_600_000 : 0;
  const base = gapHours > s.streak_reset_hours ? 0 : previous;
  if (shower.volumeLiters <= shower.targetLiters) return base + 1;
  if (shower.volumeLiters <= shower.targetLiters * (1 + s.streak_tolerance_pct / 100)) return base; // toléré, sans progresser
  return 0;
}

export function applyShower(state: PlayerState, shower: ShowerForGame, s: Settings): GameResult {
  let xp = BASE_XP;
  let coins = BASE_COINS;

  if (shower.volumeLiters <= shower.targetLiters) {
    const savedLiters = Math.floor(shower.targetLiters - shower.volumeLiters);
    xp += Math.min(MAX_PERF_XP, savedLiters * XP_PER_SAVED_LITER);
    coins += Math.min(MAX_PERF_COINS, savedLiters * COINS_PER_SAVED_LITER);
  }

  const streakAfter = nextStreak(state.streakCount, shower, state.lastValidShowerAt, s);
  // le bonus récompense une série qui progresse, pas une douche seulement tolérée
  if (shower.volumeLiters <= shower.targetLiters) xp += streakBonus(streakAfter);

  return {
    xpAwarded: xp,
    coinsAwarded: coins,
    streakAfter,
    next: {
      xp: state.xp + xp,
      coins: state.coins + coins,
      streakCount: streakAfter,
      bestStreak: Math.max(state.bestStreak, streakAfter),
      lastValidShowerAt: shower.endedAt,
    },
  };
}

/** Niveaux : XP cumulé requis pour le niveau L = 50 × L × (L − 1) (§9.3 B). */
export const xpForLevel = (level: number) => 50 * level * (level - 1);

export function levelFromXp(xp: number): { level: number; current: number; next: number; progress: number } {
  const level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2));
  const current = xpForLevel(level);
  const next = xpForLevel(level + 1);
  return { level, current, next, progress: (xp - current) / (next - current) };
}

export type AvatarMood = 'RAYONNANTE' | 'EQUILIBREE' | 'FATIGUEE';

/**
 * Humeur de l'avatar d'après la moyenne glissante des 3 dernières douches valides (§6.3) :
 * sous l'objectif → rayonnante ; jusqu'à +10 % → équilibrée ; au-delà → fatiguée.
 */
export function avatarMood(lastVolumes: number[], targetLiters: number): AvatarMood | null {
  const recent = lastVolumes.slice(0, 3);
  if (!recent.length) return null;
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  if (avg <= targetLiters) return 'RAYONNANTE';
  if (avg <= targetLiters * 1.1) return 'EQUILIBREE';
  return 'FATIGUEE';
}

/** Bulle de dialogue après une douche, à partir des vraies mesures (§6.3). */
export function companionMessage(volumeLiters: number, targetLiters: number, weekAverage: number | null): string {
  const v = Math.round(volumeLiters);
  if (weekAverage !== null && volumeLiters < weekAverage - 0.5) {
    return `Bravo, ${v} L utilisés ! C'est ${Math.round(weekAverage - volumeLiters)} L de moins que ta moyenne de la semaine.`;
  }
  if (volumeLiters <= targetLiters) return `Objectif tenu : ${v} L pour ${Math.round(targetLiters)} L visés. Continue comme ça !`;
  return `${v} L cette fois, ${Math.round(volumeLiters - targetLiters)} L au-dessus de ton objectif. On se rattrape demain ?`;
}
