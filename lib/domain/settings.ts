// Paramètres métier (table `settings`, CDC §6.2 et §9.2). Les valeurs par défaut ci-dessous
// servent aux tests et de filet si une clé manque en base.

export interface Settings {
  ref_volume_l: number;
  ref_temp_c: number;
  cold_water_temp_c: number;
  water_heat_kwh_per_l_c: number;
  price_water_eur_per_l: number;
  price_energy_eur_per_kwh: number;
  default_target_liters: number;
  min_valid_duration_sec: number;
  min_valid_volume_l: number;
  anomaly_max_volume_l: number;
  anomaly_min_temp_c: number;
  anomaly_max_temp_c: number;
  streak_tolerance_pct: number;
  streak_reset_hours: number;
  pause_timeout_sec: number;
}

export const DEFAULT_SETTINGS: Settings = {
  ref_volume_l: 70,
  ref_temp_c: 38,
  cold_water_temp_c: 13,
  water_heat_kwh_per_l_c: 0.001163,
  price_water_eur_per_l: 0.0045,
  price_energy_eur_per_kwh: 0.25,
  default_target_liters: 35,
  min_valid_duration_sec: 30,
  min_valid_volume_l: 3,
  anomaly_max_volume_l: 400,
  anomaly_min_temp_c: 5,
  anomaly_max_temp_c: 65,
  streak_tolerance_pct: 10,
  streak_reset_hours: 72,
  pause_timeout_sec: 90,
};

export function settingsFromRows(rows: { key: string; value: string | number }[]): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    if (key in s) (s as unknown as Record<string, number>)[key] = Number(value);
  }
  return s;
}
