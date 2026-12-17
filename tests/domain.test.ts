import { describe, expect, it } from 'vitest';
import { applyShower, avatarMood, levelFromXp, nextStreak, streakBonus, xpForLevel } from '@/lib/domain/gamification';
import { footprint } from '@/lib/domain/savings';
import { DEFAULT_SETTINGS as S } from '@/lib/domain/settings';
import { checkSession } from '@/lib/domain/validation';

const prices = { waterEurPerL: S.price_water_eur_per_l, energyEurPerKwh: S.price_energy_eur_per_kwh };

describe('économies (CDC §6.2)', () => {
  it('une douche de référence (70 L à 38 °C) coûte 0,82 € et n’économise rien', () => {
    const f = footprint(70, 38, S, prices);
    expect(f.energyKwh).toBeCloseTo(2.035, 3); // 70 × 0,001163 × 25
    expect(f.costEur).toBeCloseTo(0.82, 2);
    expect(f.savedLiters).toBe(0);
    expect(f.savedEur).toBeCloseTo(0, 4);
  });

  it('une douche de 32,4 L à 37,2 °C', () => {
    const f = footprint(32.4, 37.2, S, prices);
    expect(f.energyKwh).toBeCloseTo(32.4 * 0.001163 * 24.2, 4);
    expect(f.savedLiters).toBeCloseTo(37.6, 2);
    expect(f.savedEur).toBeGreaterThan(0.4);
  });

  it('l’eau plus froide que l’arrivée ne produit pas d’énergie négative', () => {
    expect(footprint(10, 8, S, prices).energyKwh).toBe(0);
  });
});

describe('validation (CDC §9.2)', () => {
  const m = { durationActiveSec: 245, volumeLiters: 32, avgTempC: 37, maxTempC: 39 };
  it('douche normale', () => expect(checkSession(m, S)).toEqual({ isValidShower: true, hasAnomaly: false, anomalyReasons: [] }));
  it('moins de 30 s → micro-écoulement', () => expect(checkSession({ ...m, durationActiveSec: 29 }, S).isValidShower).toBe(false));
  it('moins de 3 L → micro-écoulement', () => expect(checkSession({ ...m, volumeLiters: 2.9 }, S).isValidShower).toBe(false));
  it('plus de 400 L → anomalie', () => expect(checkSession({ ...m, volumeLiters: 401 }, S).anomalyReasons).toEqual(['volume_too_high']));
  it('température hors 5–65 °C → anomalie', () => {
    expect(checkSession({ ...m, avgTempC: 4 }, S).hasAnomaly).toBe(true);
    expect(checkSession({ ...m, avgTempC: 66, maxTempC: 70 }, S).anomalyReasons).toEqual(['temp_too_high', 'max_temp_too_high']);
  });
});

describe('gamification (CDC §9.3)', () => {
  const fresh = { xp: 0, coins: 0, streakCount: 0, bestStreak: 0, lastValidShowerAt: null };
  const at = new Date('2026-12-15T20:00:00Z');

  it('douche au-dessus de l’objectif : seulement la prime de suivi', () => {
    const r = applyShower(fresh, { volumeLiters: 40, targetLiters: 35, endedAt: at }, S);
    expect([r.xpAwarded, r.coinsAwarded]).toEqual([10, 5]);
  });

  it('5 L économisés : +2 XP et +1 coin par litre, plus la 1re marche de série', () => {
    const r = applyShower(fresh, { volumeLiters: 30, targetLiters: 35, endedAt: at }, S);
    expect([r.xpAwarded, r.coinsAwarded, r.streakAfter]).toEqual([10 + 10, 5 + 5, 1]);
  });

  it('bonus de performance plafonné à 50 XP / 25 coins', () => {
    const r = applyShower(fresh, { volumeLiters: 5, targetLiters: 60, endedAt: at }, S);
    expect([r.xpAwarded, r.coinsAwarded]).toEqual([60, 30]);
  });

  it('bonus de série 3 / 7 / 14', () => {
    expect([2, 3, 6, 7, 13, 14, 40].map(streakBonus)).toEqual([0, 10, 10, 25, 25, 50, 50]);
    const r = applyShower({ ...fresh, streakCount: 2, lastValidShowerAt: at }, { volumeLiters: 35, targetLiters: 35, endedAt: at }, S);
    expect(r.streakAfter).toBe(3);
    expect(r.xpAwarded).toBe(10 + 0 + 10);
  });

  it('série : tolérance de 10 %, remise à zéro au-delà ou après 72 h', () => {
    const last = new Date(at.getTime() - 24 * 3600e3);
    expect(nextStreak(4, { volumeLiters: 38, targetLiters: 35, endedAt: at }, last, S)).toBe(4); // +8,6 % : conservée
    expect(nextStreak(4, { volumeLiters: 39, targetLiters: 35, endedAt: at }, last, S)).toBe(0); // +11,4 % : perdue
    const old = new Date(at.getTime() - 73 * 3600e3);
    expect(nextStreak(4, { volumeLiters: 30, targetLiters: 35, endedAt: at }, old, S)).toBe(1); // trou de 73 h
  });

  it('niveaux : 50 × L × (L − 1)', () => {
    expect([1, 2, 3, 4, 5, 6].map(xpForLevel)).toEqual([0, 100, 300, 600, 1000, 1500]);
    expect([0, 99, 100, 299, 300, 1499, 1500].map((x) => levelFromXp(x).level)).toEqual([1, 1, 2, 2, 3, 5, 6]);
  });

  it('humeur de l’avatar sur les 3 dernières douches', () => {
    expect(avatarMood([30, 32, 34], 35)).toBe('RAYONNANTE');
    expect(avatarMood([36, 38, 37], 35)).toBe('EQUILIBREE');
    expect(avatarMood([45, 50, 40, 10], 35)).toBe('FATIGUEE');
    expect(avatarMood([], 35)).toBeNull();
  });
});
