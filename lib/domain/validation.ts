// Règles de validation des sessions et détection des anomalies (CDC §9.2).

import type { Settings } from './settings';

export interface SessionMeasures {
  durationActiveSec: number;
  volumeLiters: number;
  avgTempC: number | null;
  maxTempC: number | null;
}

export interface SessionChecks {
  isValidShower: boolean;
  hasAnomaly: boolean;
  anomalyReasons: string[];
}

export function checkSession(m: SessionMeasures, s: Settings): SessionChecks {
  const anomalyReasons: string[] = [];
  if (m.volumeLiters > s.anomaly_max_volume_l) anomalyReasons.push('volume_too_high');
  if (m.avgTempC !== null && m.avgTempC < s.anomaly_min_temp_c) anomalyReasons.push('temp_too_low');
  if (m.avgTempC !== null && m.avgTempC > s.anomaly_max_temp_c) anomalyReasons.push('temp_too_high');
  if (m.maxTempC !== null && m.maxTempC > s.anomaly_max_temp_c) anomalyReasons.push('max_temp_too_high');

  // Micro-écoulement (rinçage, ouverture accidentelle) : gardé pour le compteur global du site,
  // exclu des moyennes, des séries et de l'XP.
  const isMicroFlow = m.durationActiveSec < s.min_valid_duration_sec || m.volumeLiters < s.min_valid_volume_l;

  return { isValidShower: !isMicroFlow, hasAnomaly: anomalyReasons.length > 0, anomalyReasons };
}
