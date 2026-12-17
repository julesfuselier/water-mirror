// Phase 3 : mode hôtel, résidents d'internat, B2B, super-admin, export anonymisé.

import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GET as adminExport } from '@/app/api/admin/export/route';
import { GET as b2bDaily } from '@/app/api/b2b/daily/route';
import { POST as postSession } from '@/app/api/v1/sessions/route';
import { attachDevice, changeOccupant, createSite, fleet, inviteAccount, setAccountRole, updateDevice } from '@/lib/server/admin';
import { currentAccount, setAuthResolver, type Account } from '@/lib/server/auth';
import { addResident, deviceInScope, proSite, removeResident, resetResidentPin, roomsView, sessionFlags, siteOverview } from '@/lib/server/b2b';
import type { Db } from '@/lib/server/db';
import { EXPORT_COLUMNS, exportSessions, pseudonym } from '@/lib/server/export';
import { guestView } from '@/lib/server/guest';
import { readResidentSession, residentLogin, residentView, signResidentSession, verifyPin, hashPin } from '@/lib/server/resident';
import { addDevice, deviceRequest, freshDb, session } from './helpers';

let db: Db;
let hotel: string;
let internat: string;
let foyer: string;

const ADMIN_ID = '00000000-0000-4000-8000-0000000000a1';
const MANAGER_ID = '00000000-0000-4000-8000-0000000000b1';
const LILIAN_ID = '00000000-0000-4000-8000-0000000000c1';

async function makeAccount(id: string, email: string, name: string, role = 'MEMBER', siteId: string | null = null): Promise<Account> {
  const [a] = await db.query<Account>(
    `insert into accounts (user_id, email, display_name, role, site_id) values ($1, $2, $3, $4, $5)
     returning user_id, email, display_name, role, site_id`,
    [id, email, name, role, siteId],
  );
  return a;
}
const login = (id: string, email: string) => setAuthResolver(async () => ({ id, email }));
const shower = async (device: string, over: Record<string, unknown> = {}) => {
  const res = await postSession(deviceRequest('/api/v1/sessions', device, session(device, over), 'POST'));
  expect(res.status).toBe(201);
};

beforeEach(async () => {
  ({ db } = await freshDb());
  const site = async (name: string, type: string) =>
    (await db.query<{ site_id: string }>(`insert into sites (name, type) values ($1, $2) returning site_id`, [name, type]))[0].site_id;
  hotel = await site('Hôtel du Lac', 'HOTEL');
  internat = await site('Internat Jean Moulin', 'INTERNAT');
  foyer = await site('Foyer de Lilian', 'FOYER');
  await addDevice(db, 'WM-09', { mode: 'HOTEL', siteId: hotel, pairingCode: 'HOTEL9' });
  await addDevice(db, 'WM-10', { mode: 'HOTEL', siteId: hotel, pairingCode: 'HOTELA' });
  await addDevice(db, 'WM-11', { mode: 'INTERNAT', siteId: internat, pairingCode: 'INTERB' });
  await addDevice(db, 'WM-12', { mode: 'INTERNAT', siteId: internat, pairingCode: 'INTERC' });
  await addDevice(db, 'WM-04', { siteId: foyer, pairingCode: 'FOYER4' });
  await db.query(`update devices set label = 'Chambre 204', floor = '2' where device_id = 'WM-11'`);
  await db.query(`update devices set label = 'Chambre 301', floor = '3' where device_id = 'WM-12'`);
});

afterEach(() => setAuthResolver(null));

describe('page invité (mode hôtel)', () => {
  it('montre la douche de moins de 30 min, jamais une plus ancienne', async () => {
    await shower('WM-09', { volume_liters: 28, seconds_ago: 40 * 60 });
    let view = await guestView(db, 'WM-09');
    expect(view?.last).toBeNull(); // the previous guest's shower stays hidden
    expect(view?.site?.showers).toBe(1); // but counts for the hotel

    await shower('WM-09', { volume_liters: 22, duration_active_sec: 300, seconds_ago: 10 * 60 });
    view = await guestView(db, 'WM-09');
    expect(view?.last).toMatchObject({ volumeLiters: 22, durationSec: 300, success: true });
    expect(view?.site?.savedLiters).toBeCloseTo(70 - 28 + 70 - 22);

    // a shower on the other room's device is not this room's
    await shower('WM-10', { volume_liters: 50, seconds_ago: 60 });
    expect((await guestView(db, 'WM-09'))?.last?.volumeLiters).toBe(22);
  });

  it('404 hors mode hôtel', async () => {
    expect(await guestView(db, 'WM-11')).toBeNull();
    expect(await guestView(db, 'WM-04')).toBeNull();
    expect(await guestView(db, 'WM-99')).toBeNull();
  });
});

describe('résidents d’internat (pseudo + PIN)', () => {
  it('connexion, limite de 5 essais par 15 min, cookie signé', async () => {
    const manager = await makeAccount(MANAGER_ID, 'cpe@internat.fr', 'CPE', 'MANAGER', internat);
    const { profileId, pin, slot } = await addResident(db, manager, 'WM-11', { pseudo: 'Zoé', pin: '4821' });
    expect({ pin, slot }).toEqual({ pin: '4821', slot: 1 });
    const [p] = await db.query<{ pin_hash: string; role: string }>('select pin_hash, role from profiles where profile_id = $1', [profileId]);
    expect(p.role).toBe('RESIDENT');
    expect(p.pin_hash).not.toContain('4821');
    expect(verifyPin('4821', p.pin_hash) && !verifyPin('0000', p.pin_hash)).toBe(true);

    expect(await residentLogin(db, 'WM-11', 'zoe', '4821')).toBe(profileId); // accents and case ignored
    await expect(residentLogin(db, 'WM-12', 'Zoé', '4821')).rejects.toMatchObject({ status: 401 }); // other room
    await expect(residentLogin(db, 'WM-09', 'Zoé', '4821')).rejects.toMatchObject({ status: 404 }); // not an internat

    const t0 = new Date();
    for (let i = 0; i < 5; i++) await expect(residentLogin(db, 'WM-11', 'Zoé', '1111', t0)).rejects.toMatchObject({ status: 401 });
    // locked, even with the right PIN
    await expect(residentLogin(db, 'WM-11', 'Zoé', '4821', t0)).rejects.toMatchObject({ status: 429 });
    // 15 minutes later it works again
    expect(await residentLogin(db, 'WM-11', 'Zoé', '4821', new Date(t0.getTime() + 16 * 60_000))).toBe(profileId);

    const cookie = signResidentSession({ profileId, deviceId: 'WM-11' });
    expect(readResidentSession(cookie)).toMatchObject({ profileId, deviceId: 'WM-11' });
    const [payload, sig] = cookie.split('.');
    const forged = Buffer.from(JSON.stringify({ profileId: 'prof_other', deviceId: 'WM-11', exp: 9e9 })).toString('base64url');
    expect(readResidentSession(`${forged}.${sig}`)).toBeNull();
    expect(readResidentSession(`${payload}.x${sig}`)).toBeNull();
    expect(readResidentSession(cookie, Date.now() + 31 * 86_400_000)).toBeNull(); // expired
  });

  it('page résident : ses propres chiffres ; profil retiré = session invalide', async () => {
    const manager = await makeAccount(MANAGER_ID, 'cpe@internat.fr', 'CPE', 'MANAGER', internat);
    const zoe = await addResident(db, manager, 'WM-11', { pseudo: 'Zoé' });
    expect(zoe.pin).toMatch(/^\d{4}$/);
    const leo = await addResident(db, manager, 'WM-11', { pseudo: 'Léo' });
    await shower('WM-11', { profile_slot: zoe.slot, volume_liters: 30 });
    await shower('WM-11', { profile_slot: leo.slot, volume_liters: 60 });

    const view = await residentView(db, { profileId: zoe.profileId, deviceId: 'WM-11', exp: 0 });
    expect(view?.total.count).toBe(1);
    expect(view?.last?.volume_liters).toBe(30);
    expect(view?.profile.xp).toBeGreaterThan(0);

    const { pin } = await resetResidentPin(db, manager, zoe.profileId);
    expect(await residentLogin(db, 'WM-11', 'Zoé', pin)).toBe(zoe.profileId);
    await removeResident(db, manager, zoe.profileId);
    expect(await residentView(db, { profileId: zoe.profileId, deviceId: 'WM-11', exp: 0 })).toBeNull();
    await expect(residentLogin(db, 'WM-11', 'Zoé', pin)).rejects.toMatchObject({ status: 401 });
    // history kept
    const [{ n }] = await db.query<{ n: string }>('select count(*) as n from shower_sessions where profile_id = $1', [zoe.profileId]);
    expect(Number(n)).toBe(1);
  });

  it('pseudo en double et boîtier plein refusés', async () => {
    const manager = await makeAccount(MANAGER_ID, 'cpe@internat.fr', 'CPE', 'MANAGER', internat);
    await addResident(db, manager, 'WM-11', { pseudo: 'Zoé' });
    await expect(addResident(db, manager, 'WM-11', { pseudo: 'zoé' })).rejects.toMatchObject({ code: 'pseudo_taken' });
    await expect(addResident(db, manager, 'WM-11', { pseudo: 'Max', pin: '12a4' })).rejects.toMatchObject({ code: 'invalid_pin' });
    await expect(addResident(db, manager, 'WM-11', { pseudo: 'Max', slot: 1 })).rejects.toMatchObject({ code: 'slot_taken' });
  });
});

describe('espace B2B : isolation par site', () => {
  it('un gestionnaire ne voit que son établissement', async () => {
    const manager = await makeAccount(MANAGER_ID, 'gerant@hotel-du-lac.fr', 'Gérant', 'MANAGER', hotel);
    expect((await proSite(db, manager, internat))?.site_id).toBe(hotel); // ?site= ignored
    await expect(deviceInScope(db, manager, 'WM-11')).rejects.toMatchObject({ status: 404 });
    await expect(addResident(db, manager, 'WM-11', { pseudo: 'Intrus' })).rejects.toMatchObject({ status: 404 });
    const [prof] = await db.query<{ profile_id: string }>(
      `insert into profiles (device_id, slot, display_name, short_name, role) values ('WM-11', 1, 'Zoé', 'Zoe', 'RESIDENT') returning profile_id`,
    );
    await expect(resetResidentPin(db, manager, prof.profile_id)).rejects.toMatchObject({ status: 404 });
    await expect(removeResident(db, manager, prof.profile_id)).rejects.toMatchObject({ status: 404 });

    await shower('WM-09', { volume_liters: 30 });
    await shower('WM-11', { volume_liters: 99 });
    login(MANAGER_ID, 'gerant@hotel-du-lac.fr');
    const res = await b2bDaily(new Request(`http://localhost/api/b2b/daily?site=${internat}`));
    expect(res.status).toBe(200);
    const csv = await res.text();
    expect(csv).toContain(',1,0,0,30,30,'); // the hotel's shower
    expect(csv).not.toContain(',99,');

    const admin = await makeAccount(ADMIN_ID, 'equipe@watermirror.fr', 'Équipe', 'ADMIN');
    expect((await proSite(db, admin, internat))?.site_id).toBe(internat);
    const member = await makeAccount(LILIAN_ID, 'lilian@example.com', 'Lilian', 'MEMBER', foyer);
    expect(await proSite(db, member, foyer)).toBeNull();
    login(LILIAN_ID, 'lilian@example.com');
    expect((await b2bDaily(new Request('http://localhost/api/b2b/daily'))).status).toBe(403);
  });

  it('vue d’ensemble : moyennes sur douches valides, micro-écoulements dans le volume total, projection', async () => {
    await shower('WM-09', { volume_liters: 30, seconds_ago: 2 * 86_400 });
    await shower('WM-10', { volume_liters: 50 });
    await shower('WM-10', { volume_liters: 2, duration_active_sec: 20 }); // micro-flow
    await shower('WM-10', { volume_liters: 450 }); // anomaly
    const o = await siteOverview(db, hotel);
    expect(o).toMatchObject({ devices: 2, validShowers: 2, microFlows: 1, anomalies: 1, avgLiters: 40, totalWaterLiters: 82, savedLiters: 60 });
    expect(o.periodDays).toBeCloseTo(2, 1);
    expect(o.yearly.liters).toBeCloseTo((60 / 2) * 365, -1);
    expect(o.daily).toHaveLength(30);
    expect(o.daily.at(-1)).toMatchObject({ count: 1, liters: 50 });
  });

  it('chambres : douche anormalement longue, fuite possible, classement par étage', async () => {
    for (let i = 0; i < 5; i++) await shower('WM-11', { volume_liters: 30, duration_active_sec: 300, duration_total_sec: 330 });
    await shower('WM-12', { volume_liters: 40, duration_active_sec: 300, duration_total_sec: 330 });
    await shower('WM-12', { volume_liters: 90, duration_active_sec: 700, duration_total_sec: 760 }); // > 2 × median 300 s
    await shower('WM-12', { volume_liters: 180, duration_active_sec: 1500, duration_total_sec: 1600 }); // > 150 L
    const v = await roomsView(db, internat);
    expect(v.medianDurationSec).toBe(300);
    const r12 = v.rooms.find((r) => r.deviceId === 'WM-12')!;
    expect(r12).toMatchObject({ longShowers: 1, leaks: 1, anomalies: 0, label: 'Chambre 301' });
    expect(v.isInternat).toBe(true);
    expect(v.floors.map((f) => f.floor)).toEqual(['2', '3']); // floor 2 saves more against its target
    expect(sessionFlags({ has_anomaly: false, is_valid_shower: true, duration_active_sec: 100, duration_total_sec: 3000, volume_liters: 20 }, 300)).toEqual(['fuite']);
  });
});

describe('super-admin', () => {
  it('le changement de mode incrémente config_version ; changer d’occupant garde l’historique', async () => {
    const admin = await makeAccount(ADMIN_ID, 'equipe@watermirror.fr', 'Équipe', 'ADMIN');
    const [before] = await db.query<{ config_version: number }>(`select config_version from devices where device_id = 'WM-04'`);
    await updateDevice(db, admin, 'WM-04', { mode: 'HOTEL', label: 'Chambre 12', floor: '1' });
    const [after] = await db.query<{ config_version: number; mode: string; label: string }>(`select config_version, mode, label from devices where device_id = 'WM-04'`);
    expect(after).toMatchObject({ config_version: before.config_version + 1, mode: 'HOTEL', label: 'Chambre 12' });
    await expect(updateDevice(db, admin, 'WM-04', { mode: 'PARTICULIER', otaTargetVersion: '9.9.9' })).rejects.toMatchObject({ code: 'unknown_firmware' });

    const manager = await makeAccount(MANAGER_ID, 'cpe@internat.fr', 'CPE', 'MANAGER', internat);
    await expect(updateDevice(db, manager, 'WM-11', { mode: 'HOTEL' })).rejects.toMatchObject({ status: 403 });
    await expect(fleet(db, manager)).rejects.toMatchObject({ status: 403 });

    const zoe = await addResident(db, manager, 'WM-11', { pseudo: 'Zoé' });
    await shower('WM-11', { profile_slot: zoe.slot });
    const { pairingCode } = await changeOccupant(db, admin, 'WM-11', { detach: false });
    expect(pairingCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(pairingCode).not.toBe('INTERB');
    const [p] = await db.query<{ is_active: boolean }>('select is_active from profiles where profile_id = $1', [zoe.profileId]);
    expect(p.is_active).toBe(false);
    expect((await siteOverview(db, internat)).validShowers).toBe(1); // site statistics kept

    const list = await fleet(db, admin);
    expect(list).toHaveLength(5);
    expect(list.find((d) => d.deviceId === 'WM-11')).toMatchObject({ online: true, activeProfiles: 0, siteName: 'Internat Jean Moulin' });
    expect(list.find((d) => d.deviceId === 'WM-04')?.online).toBe(false); // never seen
  });

  it('création de site, rattachement d’un boîtier, invitation acceptée à la connexion', async () => {
    const admin = await makeAccount(ADMIN_ID, 'equipe@watermirror.fr', 'Équipe', 'ADMIN');
    const site = await createSite(db, admin, { name: 'Auberge des Cimes', type: 'AUBERGE', city: 'Chamonix', priceWater: '0,005' });
    await attachDevice(db, admin, 'WM-04', site);
    const [d] = await db.query<{ site_id: string; mode: string }>(`select site_id, mode from devices where device_id = 'WM-04'`);
    expect(d).toEqual({ site_id: site, mode: 'HOTEL' });

    const r = await inviteAccount(db, admin, { email: ' Gerant@Cimes.fr ', role: 'MANAGER', siteId: site });
    expect(r).toEqual({ applied: false, email: 'gerant@cimes.fr' });
    login(MANAGER_ID, 'gerant@cimes.fr');
    const account = await currentAccount(db);
    expect(account).toMatchObject({ role: 'MANAGER', site_id: site });
    const [inv] = await db.query<{ accepted_at: Date | null }>('select accepted_at from invitations');
    expect(inv.accepted_at).not.toBeNull();
    expect(await currentAccount(db)).toMatchObject({ role: 'MANAGER' }); // no second application

    // existing account: applied at once; role change; no self-demotion
    await makeAccount(LILIAN_ID, 'lilian@example.com', 'Lilian');
    expect(await inviteAccount(db, admin, { email: 'lilian@example.com', role: 'MANAGER', siteId: hotel })).toMatchObject({ applied: true });
    await setAccountRole(db, admin, LILIAN_ID, 'MEMBER', foyer);
    await expect(setAccountRole(db, admin, ADMIN_ID, 'MEMBER', null)).rejects.toMatchObject({ code: 'self_demotion' });
    await expect(inviteAccount(db, account!, { email: 'x@y.fr', role: 'ADMIN', siteId: null })).rejects.toMatchObject({ status: 403 });
  });
});

describe('export anonymisé (recette n° 4)', () => {
  beforeAll(() => {
    process.env.EXPORT_PSEUDONYM_SECRET = 'test-secret-for-pseudonyms';
  });

  it('colonnes attendues, aucune donnée personnelle, filtres', async () => {
    await makeAccount(ADMIN_ID, 'equipe@watermirror.fr', 'Équipe', 'ADMIN');
    await makeAccount(LILIAN_ID, 'lilian@example.com', 'Lilian', 'MEMBER', foyer);
    await db.query(
      `insert into profiles (profile_id, device_id, slot, display_name, short_name, user_id)
       values ('prof_lilian1', 'WM-04', 1, 'Lilian Mussini', 'Lilian', $1)`,
      [LILIAN_ID],
    );
    await shower('WM-04', { profile_slot: 1, volume_liters: 31.5 });
    await shower('WM-09', { volume_liters: 22 });
    await shower('WM-09', { volume_liters: 25, seconds_ago: 10 * 86_400 });

    login(ADMIN_ID, 'equipe@watermirror.fr');
    const res = await adminExport(new Request('http://localhost/api/admin/export'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="water-mirror-douches-.*\.csv"/);
    const csv = await res.text();
    const lines = csv.trim().split('\r\n');
    expect(lines[0].split(',')).toEqual([...EXPORT_COLUMNS]);
    expect(lines).toHaveLength(4);
    for (const secret of ['Lilian', 'Mussini', 'lilian@example.com', LILIAN_ID, 'prof_lilian1', 'Foyer de Lilian', 'Hôtel du Lac', foyer, hotel]) {
      expect(csv).not.toContain(secret);
    }
    const lilianRow = lines.find((l) => l.includes('WM-04'))!.split(',');
    const col = (name: string) => EXPORT_COLUMNS.indexOf(name as (typeof EXPORT_COLUMNS)[number]);
    expect(lilianRow[col('profile_pseudo')]).toBe(pseudonym('P', 'prof_lilian1'));
    expect(lilianRow[col('profile_pseudo')]).toMatch(/^P-[0-9a-f]{12}$/);
    expect(lilianRow[col('site_type')]).toBe('FOYER');
    expect(lilianRow[col('volume_liters')]).toBe('31.5');
    expect(lilianRow[col('is_valid_shower')]).toBe('1');
    expect(lilianRow[col('ended_at_utc')]).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);

    // filters: site and dates
    const today = new Date().toLocaleDateString('fr-CA', { timeZone: 'Europe/Paris' });
    const filtered = await (await adminExport(new Request(`http://localhost/api/admin/export?site=${hotel}&from=${today}&to=${today}`))).text();
    expect(filtered.trim().split('\r\n')).toHaveLength(2);

    // Excel variant: BOM, semicolons, decimal commas
    const bytes = new Uint8Array(await (await adminExport(new Request('http://localhost/api/admin/export?format=excel'))).arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const excel = new TextDecoder().decode(bytes);
    expect(excel.split('\r\n')[0]).toBe(EXPORT_COLUMNS.join(';'));
    expect(excel).toContain(';31,5;');

    expect((await adminExport(new Request('http://localhost/api/admin/export?from=hier'))).status).toBe(400);
  });

  it('refusé aux gestionnaires et aux visiteurs', async () => {
    const manager = await makeAccount(MANAGER_ID, 'gerant@hotel-du-lac.fr', 'Gérant', 'MANAGER', hotel);
    login(MANAGER_ID, 'gerant@hotel-du-lac.fr');
    expect((await adminExport(new Request('http://localhost/api/admin/export'))).status).toBe(403);
    await expect(exportSessions(db, manager, {})).rejects.toMatchObject({ status: 403 });
    setAuthResolver(async () => null);
    expect((await adminExport(new Request('http://localhost/api/admin/export'))).status).toBe(401);
  });
});

it('hash du PIN salé : deux hash différents pour le même PIN', () => {
  expect(hashPin('1234')).not.toBe(hashPin('1234'));
});
