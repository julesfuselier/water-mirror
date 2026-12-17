import { describe, expect, it } from 'vitest';
import {
  deviceStatus, didYouKnow, equivalences, fairRanking, formatPairingCode, isThisWeek, mondayOf, periodSeries, treeLevel,
  weeklyQuests, wifiQuality, type ShowerPoint,
} from '@/lib/domain/insights';
import { DEFAULT_SETTINGS } from '@/lib/domain/settings';

const at = (iso: string, liters: number, profile: string | null = 'a', target: number | null = 35): ShowerPoint => ({
  ended_at: new Date(iso),
  volume_liters: liters,
  target_liters: target,
  saved_liters: 70 - liters,
  profile_id: profile,
});

describe('séries jour / semaine / mois', () => {
  const now = new Date('2026-12-17T10:00:00Z'); // jeudi
  it('semaine du lundi, fuseau de Paris', () => {
    expect(mondayOf('2026-12-17')).toBe('2026-12-14');
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
    // dimanche 23 h 30 UTC = lundi 0 h 30 à Paris
    expect(isThisWeek(new Date('2026-12-13T23:30:00Z'), now)).toBe(true);
    expect(isThisWeek(new Date('2026-12-13T22:30:00Z'), now)).toBe(false);
  });

  it('moyenne par douche et jours vides', () => {
    const rows = [at('2026-12-17T07:00:00Z', 30), at('2026-12-17T19:00:00Z', 40), at('2026-12-15T07:00:00Z', 50)];
    const days = periodSeries(rows, 'day', now);
    expect(days).toHaveLength(14);
    expect(days.at(-1)).toMatchObject({ key: '2026-12-17', count: 2, avgLiters: 35, label: '17/12' });
    expect(days.at(-2)).toMatchObject({ count: 0, avgLiters: null });
    const weeks = periodSeries(rows, 'week', now);
    expect(weeks).toHaveLength(8);
    expect(weeks.at(-1)).toMatchObject({ key: '2026-12-14', count: 3, avgLiters: 40, longLabel: 'semaine du 14 décembre' });
    const months = periodSeries([...rows, at('2026-07-02T07:00:00Z', 20)], 'month', now);
    expect(months.map((m) => m.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
    expect(months[0]).toMatchObject({ count: 1, label: 'juil.' });
  });
});

describe('classement équitable (§6.3)', () => {
  it('compare au pourcentage de son propre objectif, pas aux litres', () => {
    const members = [
      { profileId: 'papa', name: 'Papa', targetLiters: 40, streak: 1 },
      { profileId: 'lea', name: 'Léa', targetLiters: 20, streak: 3 },
      { profileId: 'tom', name: 'Tom', targetLiters: 30, streak: 0 },
    ];
    const rows = [
      at('2026-12-16T07:00:00Z', 36, 'papa', 40), // 90 %
      at('2026-12-16T08:00:00Z', 24, 'lea', 20), // 120 %, moins de litres que papa
    ];
    const r = fairRanking(members, rows);
    expect(r.map((e) => [e.profileId, e.rank])).toEqual([['papa', 1], ['lea', 2], ['tom', null]]);
    expect(r[0].avgPctOfTarget).toBeCloseTo(90);
  });

  it('la série départage les égalités', () => {
    const members = [
      { profileId: 'a', name: 'A', targetLiters: 30, streak: 1 },
      { profileId: 'b', name: 'B', targetLiters: 30, streak: 4 },
    ];
    const r = fairRanking(members, [at('2026-12-16T07:00:00Z', 30, 'a', 30), at('2026-12-16T07:00:00Z', 30, 'b', 30)]);
    expect(r.map((e) => e.profileId)).toEqual(['b', 'a']);
  });
});

describe('quêtes, arbre, équivalences', () => {
  it('quêtes calculées sur les vraies douches', () => {
    const q = weeklyQuests([at('2026-12-15T07:00:00Z', 30), at('2026-12-16T07:00:00Z', 40)], 35, 6);
    expect(q.find((x) => x.id === 'under-target')).toMatchObject({ value: 1, goal: 3, done: false });
    expect(q.find((x) => x.id === 'saved-100')).toMatchObject({ value: 70, done: false });
    expect(q.find((x) => x.id === 'streak-5')).toMatchObject({ value: 5, done: true });
  });

  it('niveaux d’arbre par litres préservés', () => {
    expect(treeLevel(-20)).toMatchObject({ level: 1, next: 100, remaining: 100 });
    expect(treeLevel(600)).toMatchObject({ level: 3, next: 1500 });
    expect(treeLevel(9000)).toMatchObject({ level: 5, next: null, progress: 1 });
  });

  it('équivalences jamais négatives', () => {
    expect(equivalences(150, 0.12)).toEqual({ bottles: 100, baths: 1, phoneCharges: 10, ledHours: 12 });
    expect(equivalences(-5, -1).bottles).toBe(0);
  });

  it('faits « Le saviez-vous ? » tirés des paramètres', () => {
    const facts = didYouKnow(DEFAULT_SETTINGS);
    expect(facts[0]).toContain('2 kWh');
    expect(facts[1]).toContain('0,82 €');
  });
});

describe('boîtier', () => {
  const now = new Date('2026-12-17T10:00:00Z');
  it('hors ligne au-delà de 26 h', () => {
    expect(deviceStatus(null, now)).toBe('never');
    expect(deviceStatus(new Date('2026-12-16T09:00:00Z'), now)).toBe('online');
    expect(deviceStatus(new Date('2026-12-16T07:00:00Z'), now)).toBe('offline');
  });
  it('qualité Wi-Fi', () => {
    expect(wifiQuality(-55)!.label).toBe('Excellent');
    expect(wifiQuality(-70)!.label).toBe('Bon');
    expect(wifiQuality(-80)!.label).toBe('Moyen');
    expect(wifiQuality(-81)!.label).toBe('Faible');
    expect(wifiQuality(null)).toBeNull();
  });
  it('code d’appairage lisible', () => expect(formatPairingCode('PW6997')).toBe('PW6-997'));
});
