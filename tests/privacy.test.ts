import { beforeEach, describe, expect, it } from 'vitest';
import type { Account } from '@/lib/server/auth';
import type { Db } from '@/lib/server/db';
import { pairDevice } from '@/lib/server/pairing';
import { deleteAccountData } from '@/lib/server/privacy';
import { addDevice, freshDb } from './helpers';

let db: Db;
const account = async (n: number, name: string): Promise<Account> => {
  const [a] = await db.query<Account>(
    `insert into accounts (user_id, email, display_name) values ($1, $2, $3) returning user_id, email, display_name, role, site_id`,
    [`00000000-0000-4000-8000-00000000000${n}`, `${name.toLowerCase()}@example.com`, name],
  );
  return a;
};

beforeEach(async () => {
  ({ db } = await freshDb());
  await addDevice(db, 'WM-04', { pairingCode: 'PW6997' });
});

describe('suppression des données (RGPD, /legal)', () => {
  it('supprime le compte, détache et renomme le profil, garde les mesures anonymes', async () => {
    const lilian = await account(1, 'Lilian');
    const { profileId, siteId } = await pairDevice(db, lilian, 'PW6997');
    const arthur = await account(2, 'Arthur');
    const { profileId: arthurProfile } = await pairDevice(db, arthur, 'PW6997');
    await db.query(
      `insert into shower_sessions (session_uuid, device_id, site_id, profile_id, started_at, ended_at, duration_active_sec, duration_total_sec,
         volume_liters, is_valid_shower, energy_kwh, cost_eur, saved_liters, saved_kwh, saved_eur)
       values (gen_random_uuid(), 'WM-04', $1, $2, now(), now(), 300, 320, 30, true, 1, 0.4, 40, 1, 0.4)`,
      [siteId, profileId],
    );
    await db.query(`insert into feedbacks (device_id, profile_id, comment) values ('WM-04', $1, 'Je suis Lilian, 06…')`, [profileId]);
    const versionBefore = (await db.query<{ v: number }>('select config_version as v from devices'))[0].v;

    const r = await deleteAccountData(db, lilian);
    expect(r).toEqual({ profiles: 1, feedbacks: 1 });

    expect(await db.query('select 1 from accounts where user_id = $1', [lilian.user_id])).toHaveLength(0);
    const [p] = await db.query<Record<string, unknown>>('select user_id, display_name, short_name, is_active, slot from profiles where profile_id = $1', [profileId]);
    expect(p).toMatchObject({ user_id: null, display_name: 'Profil supprimé', short_name: 'Supprime', is_active: false });
    // the shower stays for the pilot statistics, attached to the anonymous profile
    expect(await db.query('select 1 from shower_sessions where profile_id = $1', [profileId])).toHaveLength(1);
    expect(await db.query('select 1 from feedbacks')).toHaveLength(0);
    // the household no longer carries the first name; the device drops the name from its screen
    expect((await db.query<{ name: string }>('select name from sites where site_id = $1', [siteId]))[0].name).toBe('Foyer');
    expect((await db.query<{ v: number }>('select config_version as v from devices'))[0].v).toBeGreaterThan(versionBefore);
    // housemates are untouched
    const [other] = await db.query<Record<string, unknown>>('select user_id, is_active from profiles where profile_id = $1', [arthurProfile]);
    expect(other).toEqual({ user_id: arthur.user_id, is_active: true });
    expect(await db.query('select 1 from accounts where user_id = $1', [arthur.user_id])).toHaveLength(1);
  });

  it('fonctionne aussi pour un compte jamais appairé, et deux fois de suite sans erreur', async () => {
    const solo = await account(3, 'Solo');
    expect(await deleteAccountData(db, solo)).toEqual({ profiles: 0, feedbacks: 0 });
    expect(await deleteAccountData(db, solo)).toEqual({ profiles: 0, feedbacks: 0 });
  });
});
