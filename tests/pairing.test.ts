import { beforeEach, describe, expect, it } from 'vitest';
import type { Account } from '@/lib/server/auth';
import type { Db } from '@/lib/server/db';
import { pairDevice, shortName } from '@/lib/server/pairing';
import { addDevice, freshDb } from './helpers';

let db: Db;
const account = async (id: string, name: string): Promise<Account> => {
  const [a] = await db.query<Account>(
    `insert into accounts (user_id, email, display_name) values ($1, $2, $3) returning user_id, email, display_name, role, site_id`,
    [id, `${name.toLowerCase()}@example.com`, name],
  );
  return a;
};
const reload = async (a: Account) => (await db.query<Account>('select user_id, email, display_name, role, site_id from accounts where user_id = $1', [a.user_id]))[0];

beforeEach(async () => {
  ({ db } = await freshDb());
  await addDevice(db, 'WM-04', { pairingCode: 'PW6997' });
});

describe('appairage', () => {
  it('le premier compte crée le foyer et reçoit le bouton 1', async () => {
    const lilian = await account('00000000-0000-4000-8000-000000000001', 'Lilian');
    const r = await pairDevice(db, lilian, 'pw6-997');
    expect(r).toMatchObject({ deviceId: 'WM-04', joinedExistingHome: false });
    const [d] = await db.query<{ site_id: string; config_version: number }>(`select site_id, config_version from devices`);
    expect(d.site_id).toBe(r.siteId);
    expect((await reload(lilian)).site_id).toBe(r.siteId);
    const [p] = await db.query<Record<string, unknown>>('select slot, short_name, user_id from profiles');
    expect(p).toEqual({ slot: 1, short_name: 'Lilian', user_id: lilian.user_id });
    expect(d.config_version).toBe(2); // the device will fetch the new profile
  });

  it('le même code invite un deuxième membre dans le même foyer', async () => {
    const a = await account('00000000-0000-4000-8000-000000000001', 'Lilian');
    const first = await pairDevice(db, a, 'PW6997');
    const b = await account('00000000-0000-4000-8000-000000000002', 'Arthur');
    const second = await pairDevice(db, b, 'PW6997');
    expect(second).toMatchObject({ siteId: first.siteId, joinedExistingHome: true });
    const slots = await db.query<{ slot: number }>('select slot from profiles order by slot');
    expect(slots.map((s) => s.slot)).toEqual([1, 2]);
  });

  it('appairer deux fois ne crée pas de doublon', async () => {
    const a = await account('00000000-0000-4000-8000-000000000001', 'Lilian');
    const r1 = await pairDevice(db, a, 'PW6997');
    const r2 = await pairDevice(db, await reload(a), 'PW6997');
    expect(r2.profileId).toBe(r1.profileId);
  });

  it('refuse un boîtier d’un autre foyer, un code inconnu et le mode hôtel', async () => {
    const a = await account('00000000-0000-4000-8000-000000000001', 'Lilian');
    await pairDevice(db, a, 'PW6997');
    await addDevice(db, 'WM-05', { pairingCode: 'Q3DGTK' });
    const other = await account('00000000-0000-4000-8000-000000000003', 'Zoé');
    await pairDevice(db, other, 'Q3DGTK');
    await expect(pairDevice(db, await reload(other), 'PW6997')).rejects.toMatchObject({ status: 409, code: 'other_home' });
    await expect(pairDevice(db, a, 'ZZZZZZ')).rejects.toMatchObject({ status: 404 });
    await expect(pairDevice(db, a, 'abc')).rejects.toMatchObject({ status: 400 });
    await addDevice(db, 'WM-09', { pairingCode: 'VH5BQ8', mode: 'HOTEL' });
    await expect(pairDevice(db, a, 'VH5BQ8')).rejects.toMatchObject({ code: 'hotel_device' });
  });

  it('nom court compatible avec l’écran', () => {
    expect(shortName('Éloïse-Marie Dupont')).toBe('Eloise-Mar');
    expect(shortName('🙂')).toBe('Profil');
  });
});
