// Moteur de calcul eau / énergie / budget (CDC §6.2 A).
//   E (kWh) = V × 0,001163 × max(0, T_moy − T_eau_froide)
//   Coût (€) = V × P_eau + E × P_énergie
//   Économies = référence (70 L à 38 °C) − douche réelle

import type { Settings } from './settings';

export interface Prices {
  waterEurPerL: number;
  energyEurPerKwh: number;
}

export const round = (v: number, decimals = 3) => Math.round(v * 10 ** decimals) / 10 ** decimals;

export function energyKwh(volumeL: number, avgTempC: number, s: Settings): number {
  return volumeL * s.water_heat_kwh_per_l_c * Math.max(0, avgTempC - s.cold_water_temp_c);
}

export function costEur(volumeL: number, kwh: number, p: Prices): number {
  return volumeL * p.waterEurPerL + kwh * p.energyEurPerKwh;
}

export interface ShowerFootprint {
  energyKwh: number;
  costEur: number;
  savedLiters: number;
  savedKwh: number;
  savedEur: number;
}

/**
 * @param avgTempC null when the probe gave nothing: the reference temperature is assumed,
 *                 so the energy follows the volume.
 */
export function footprint(volumeL: number, avgTempC: number | null, s: Settings, p: Prices): ShowerFootprint {
  const temp = avgTempC ?? s.ref_temp_c;
  const kwh = energyKwh(volumeL, temp, s);
  const eur = costEur(volumeL, kwh, p);
  const refKwh = energyKwh(s.ref_volume_l, s.ref_temp_c, s);
  const refEur = costEur(s.ref_volume_l, refKwh, p);
  return {
    energyKwh: round(kwh, 4),
    costEur: round(eur, 4),
    savedLiters: round(s.ref_volume_l - volumeL, 2),
    savedKwh: round(refKwh - kwh, 4),
    savedEur: round(refEur - eur, 4),
  };
}

/** Projection sur 12 mois d'économies observées sur une période (§6.2 A). */
export function projectYearly(saved: number, periodDays: number): number {
  return periodDays > 0 ? (saved / periodDays) * 365 : 0;
}
