// Page invité d'un boîtier en mode hôtel (CDC §5.2 C) : sans compte, sans historique.
// Confidentialité : la dernière douche n'est montrée que si elle s'est terminée il y a moins de
// 30 minutes, pour que le client suivant ne voie jamais la douche du précédent.

import type { Db } from './db';
import { loadSettings } from './settings';
import { showers, summarize } from './stats';

export const GUEST_WINDOW_MIN = 30;

export interface GuestView {
  deviceId: string;
  siteName: string | null;
  last: {
    endedAt: Date;
    volumeLiters: number;
    durationSec: number;
    targetLiters: number;
    success: boolean;
    savedLiters: number;
  } | null;
  site: {
    showers: number;
    savedLiters: number;
    /** Share of water saved versus the reference shower, 0–1 (null without showers). */
    savingRate: number | null;
  } | null;
  refLiters: number;
}

/** Null when the device does not exist or is not in hotel mode. */
export async function guestView(db: Db, deviceId: string, now = new Date()): Promise<GuestView | null> {
  const [device] = await db.query<{ device_id: string; mode: string; site_id: string | null; default_target_liters: string; site_name: string | null }>(
    `select d.device_id, d.mode, d.site_id, d.default_target_liters, s.name as site_name
       from devices d left join sites s using (site_id) where d.device_id = $1`,
    [deviceId],
  );
  if (!device || device.mode !== 'HOTEL') return null;
  const settings = await loadSettings(db);

  const since = new Date(now.getTime() - GUEST_WINDOW_MIN * 60_000);
  const [last] = await showers(db, { deviceIds: [device.device_id] }, { since, limit: 1 });
  const target = last?.target_liters ?? Number(device.default_target_liters);

  let site: GuestView['site'] = null;
  if (device.site_id) {
    const s = summarize(await showers(db, { siteId: device.site_id }, { limit: 100_000 }));
    site = { showers: s.count, savedLiters: s.savedLiters, savingRate: s.count ? s.savedLiters / (s.count * settings.ref_volume_l) : null };
  }

  return {
    deviceId: device.device_id,
    siteName: device.site_name,
    last: last
      ? {
          endedAt: last.ended_at,
          volumeLiters: last.volume_liters,
          durationSec: last.duration_active_sec,
          targetLiters: target,
          success: last.volume_liters <= target,
          savedLiters: last.saved_liters,
        }
      : null,
    site,
    refLiters: settings.ref_volume_l,
  };
}
