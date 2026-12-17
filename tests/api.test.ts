import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getConfig } from '@/app/api/v1/devices/[deviceId]/config/route';
import { POST as postHeartbeat } from '@/app/api/v1/devices/[deviceId]/heartbeat/route';
import { POST as postSession } from '@/app/api/v1/sessions/route';
import type { Db } from '@/lib/server/db';
import { addDevice, deviceRequest, freshDb, params, session } from './helpers';

let db: Db;

beforeEach(async () => {
  ({ db } = await freshDb());
  const [site] = await db.query<{ site_id: string }>(`insert into sites (name, type) values ('Famille Hémont', 'FOYER') returning site_id`);
  await addDevice(db, 'WM-04', { siteId: site.site_id });
  await db.query(`insert into profiles (profile_id, device_id, slot, display_name, short_name, target_liters)
                  values ('prof_89a1b2c3', 'WM-04', 1, 'Arthur', 'Arthur', 35), ('prof_45d6e7f8', 'WM-04', 2, 'Léo', 'Leo', 30)`);
});

const send = (body: unknown, id = 'WM-04', token?: string) => postSession(deviceRequest('/api/v1/sessions', id, body, 'POST', token));

describe('POST /api/v1/sessions', () => {
  it('recette 1 : la douche est enregistrée avec économies, XP et série', async () => {
    const res = await send(session('WM-04', { profile_id: 'prof_89a1b2c3', volume_liters: 32.4 }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({ status: 'accepted', duplicate: false, config_version: expect.any(Number), ota_available: false });
    expect(body.server_time_utc).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);

    const [s] = await db.query<Record<string, any>>('select * from shower_sessions');
    expect(s.is_valid_shower).toBe(true);
    expect(Number(s.saved_liters)).toBeCloseTo(37.6);
    expect(Number(s.saved_kwh)).toBeGreaterThan(1);
    expect(s.xp_awarded).toBe(10 + 2 * 2 + 0); // 2 L sous l'objectif de 35 L, 1re douche de la série
    expect(s.streak_after).toBe(1);
    expect(s.site_id).not.toBeNull();

    const [p] = await db.query<Record<string, any>>(`select xp, coins, streak_count from profiles where profile_id = 'prof_89a1b2c3'`);
    expect(p).toEqual({ xp: 14, coins: 7, streak_count: 1 });
    const [d] = await db.query<Record<string, any>>(`select battery_pct, wifi_rssi, firmware_version, last_seen_at from devices`);
    expect(d).toMatchObject({ battery_pct: 84, wifi_rssi: -62, firmware_version: '1.2.0' });
    expect(d.last_seen_at).not.toBeNull();
  });

  it('idempotence : le même session_uuid renvoyé donne 200 et ne compte qu’une fois', async () => {
    const s = session('WM-04');
    expect((await send(s)).status).toBe(201);
    const again = await send(s);
    expect(again.status).toBe(200);
    expect((await again.json()).duplicate).toBe(true);
    const [{ count }] = await db.query<{ count: number }>('select count(*)::int as count from shower_sessions');
    expect(count).toBe(1);
    const [p] = await db.query<{ xp: number }>(`select xp from profiles where slot = 1`);
    expect(p.xp).toBe(14);
  });

  it('envoi différé : seconds_ago recale l’heure de la douche', async () => {
    const before = Date.now();
    await send(session('WM-04', { seconds_ago: 7200, duration_total_sec: 300 }));
    const [s] = await db.query<{ ended_at: Date; started_at: Date }>('select ended_at, started_at from shower_sessions');
    expect(before - new Date(s.ended_at).getTime()).toBeGreaterThanOrEqual(7200 * 1000 - 2000);
    expect(new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()).toBe(300 * 1000);
  });

  it('micro-écoulement : enregistré pour le site mais sans XP ni série', async () => {
    await send(session('WM-04', { duration_active_sec: 12, volume_liters: 1.2 }));
    const [s] = await db.query<Record<string, any>>('select is_valid_shower, xp_awarded, streak_after from shower_sessions');
    expect(s).toEqual({ is_valid_shower: false, xp_awarded: 0, streak_after: null });
  });

  it('anomalie capteur : marquée, sans XP', async () => {
    await send(session('WM-04', { volume_liters: 450 }));
    const [s] = await db.query<Record<string, any>>('select has_anomaly, anomaly_reasons, xp_awarded from shower_sessions');
    expect(s).toEqual({ has_anomaly: true, anomaly_reasons: ['volume_too_high'], xp_awarded: 0 });
  });

  it('profil par numéro de bouton, profil inconnu = invité', async () => {
    await send(session('WM-04', { profile_slot: 2 }));
    await send(session('WM-04', { profile_slot: 5 }));
    const rows = await db.query<{ profile_id: string | null }>('select profile_id from shower_sessions order by received_at');
    expect(rows.map((r) => r.profile_id)).toEqual(['prof_45d6e7f8', null]);
  });

  it('mode hôtel : pas de profil ni d’XP, la douche compte pour l’établissement', async () => {
    await addDevice(db, 'WM-09', { mode: 'HOTEL' });
    expect((await send(session('WM-09'), 'WM-09')).status).toBe(201);
    const [s] = await db.query<Record<string, any>>(`select profile_id, xp_awarded from shower_sessions where device_id = 'WM-09'`);
    expect(s).toEqual({ profile_id: null, xp_awarded: 0 });
  });

  it('authentification : 401 sans jeton ou jeton faux, 403 si le corps vise un autre boîtier', async () => {
    expect((await postSession(new Request('http://localhost/api/v1/sessions', { method: 'POST', body: '{}' }))).status).toBe(401);
    expect((await send(session('WM-04'), 'WM-04', 'wm_live_wrong')).status).toBe(401);
    expect((await send(session('WM-04'), 'WM-77', 'wm_live_x')).status).toBe(401);
    await addDevice(db, 'WM-05');
    expect((await send(session('WM-04'), 'WM-05')).status).toBe(403);
  });

  it('400 sur donnée malformée (le boîtier met la session de côté)', async () => {
    const bad = await send({ ...session('WM-04'), volume_liters: 'beaucoup' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe('invalid_payload');
    expect((await send('{pas du json', 'WM-04')).status).toBe(400);
    expect((await send(session('WM-04', { duration_active_sec: 400, duration_total_sec: 300 }))).status).toBe(400);
  });

  it('une vieille session arrivée en retard ne recule pas la date de dernière douche', async () => {
    await send(session('WM-04'));
    const [a] = await db.query<{ last_valid_shower_at: Date }>(`select last_valid_shower_at from profiles where slot = 1`);
    await send(session('WM-04', { seconds_ago: 3 * 86400 }));
    const [b] = await db.query<{ last_valid_shower_at: Date }>(`select last_valid_shower_at from profiles where slot = 1`);
    expect(new Date(b.last_valid_shower_at).getTime()).toBe(new Date(a.last_valid_shower_at).getTime());
  });
});

describe('synchronisation boîtier (CDC §6.4)', () => {
  const cfg = async () => (await getConfig(deviceRequest('/api/v1/devices/WM-04/config', 'WM-04'), params('WM-04'))).json();

  it('recette 2 : ajouter un profil incrémente config_version et le renvoie au boîtier', async () => {
    const before = await cfg();
    expect(before.profiles.map((p: any) => p.short_name)).toEqual(['Arthur', 'Leo']);

    await db.query(`insert into profiles (device_id, slot, display_name, short_name) values ('WM-04', 3, 'Maman', 'Maman')`);
    const after = await cfg();
    expect(after.config_version).toBe(before.config_version + 1);
    expect(after.profiles).toHaveLength(3);
    expect(after.profiles[2]).toMatchObject({ slot: 3, short_name: 'Maman', target_liters: 35, screen_theme: 'CLEAN' });

    // the next session tells the device to resync
    const res = await (await send(session('WM-04'))).json();
    expect(res.config_version).toBe(after.config_version);
  });

  it('les gains d’XP ne déclenchent pas de resynchronisation', async () => {
    const v = (await cfg()).config_version;
    await send(session('WM-04'));
    expect((await cfg()).config_version).toBe(v);
  });

  it('changer le mode, le thème ou un objectif incrémente aussi la version', async () => {
    const v = (await cfg()).config_version;
    await db.query(`update devices set screen_theme = 'AQUARIUM' where device_id = 'WM-04'`);
    await db.query(`update profiles set target_liters = 28 where slot = 2`);
    const after = await cfg();
    expect(after.config_version).toBe(v + 2);
    expect(after.screen_theme).toBe('AQUARIUM');
    expect(after.profiles[1].target_liters).toBe(28);
  });

  it('mode hôtel : aucun profil envoyé', async () => {
    await db.query(`update devices set mode = 'HOTEL' where device_id = 'WM-04'`);
    expect((await cfg()).profiles).toEqual([]);
  });

  it('un boîtier ne lit pas la config d’un autre', async () => {
    await addDevice(db, 'WM-05');
    expect((await getConfig(deviceRequest('/api/v1/devices/WM-04/config', 'WM-05'), params('WM-04'))).status).toBe(403);
  });
});

describe('POST /api/v1/devices/{id}/heartbeat', () => {
  const beat = (body: unknown) => postHeartbeat(deviceRequest('/api/v1/devices/WM-04/heartbeat', 'WM-04', body), params('WM-04'));

  it('met à jour batterie et signal, pas d’OTA par défaut', async () => {
    const res = await beat({ battery_pct: 61, wifi_rssi: -70, firmware_version: '1.2.0' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok', ota_available: false });
    const [d] = await db.query<Record<string, any>>(`select battery_pct, wifi_rssi from devices where device_id = 'WM-04'`);
    expect(d).toEqual({ battery_pct: 61, wifi_rssi: -70 });
  });

  it('annonce une mise à jour OTA publiée', async () => {
    await db.query(`insert into firmware_releases (version, firmware_url, sha256_checksum) values ('1.3.0', 'https://example.com/fw-1.3.0.bin', $1)`, ['a'.repeat(64)]);
    await db.query(`update devices set ota_target_version = '1.3.0' where device_id = 'WM-04'`);
    const body = await (await beat({ firmware_version: '1.2.0' })).json();
    expect(body).toMatchObject({ ota_available: true, firmware_version: '1.3.0', firmware_url: 'https://example.com/fw-1.3.0.bin', sha256_checksum: 'a'.repeat(64) });
    // once installed, nothing more to do
    expect((await (await beat({ firmware_version: '1.3.0' })).json()).ota_available).toBe(false);
  });
});
