import { beforeEach, describe, expect, it } from 'vitest';
import { canPurchase, equippedFrom, findItem, SHOP_ITEMS, toggleEquip } from '@/lib/domain/shop';
import type { Account } from '@/lib/server/auth';
import type { Db } from '@/lib/server/db';
import { pairDevice } from '@/lib/server/pairing';
import { equipItem, householdProfiles, ownProfile, purchaseItem, setInterfaceMode } from '@/lib/server/shop';
import { addDevice, freshDb } from './helpers';

describe('catalogue de la boutique (CDC §6.3)', () => {
  it('exactement 8 objets, de 30 à 150 Water Coins, identifiants uniques', () => {
    expect(SHOP_ITEMS).toHaveLength(8);
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(8);
    for (const i of SHOP_ITEMS) expect(i.price).toBeGreaterThanOrEqual(30), expect(i.price).toBeLessThanOrEqual(150);
    expect(Math.min(...SHOP_ITEMS.map((i) => i.price))).toBe(30);
    expect(Math.max(...SHOP_ITEMS.map((i) => i.price))).toBe(150);
    expect(SHOP_ITEMS.filter((i) => i.slot === 'DECOR')).toHaveLength(4);
  });

  it('achat possible, déjà possédé, solde insuffisant, objet inconnu', () => {
    expect(canPurchase(30, [], 'bonnet')).toEqual({ ok: true });
    expect(canPurchase(500, ['bonnet'], 'bonnet')).toMatchObject({ ok: false, reason: 'already_owned' });
    expect(canPurchase(100, [], 'couronne')).toEqual({ ok: false, reason: 'insufficient_coins', missing: 50 });
    expect(canPurchase(999, [], 'cape')).toMatchObject({ ok: false, reason: 'unknown_item' });
  });

  it('un accessoire et un décor au plus ; ré-équiper retire', () => {
    const owned = ['bonnet', 'couronne', 'decor-plage'];
    let eq = equippedFrom([], owned);
    eq = equippedFrom(toggleEquip(eq, owned, 'bonnet'), owned);
    eq = equippedFrom(toggleEquip(eq, owned, 'decor-plage'), owned);
    expect(eq).toEqual({ wearable: 'bonnet', decor: 'decor-plage' });
    expect(toggleEquip(eq, owned, 'couronne')).toEqual(['couronne', 'decor-plage']);
    expect(toggleEquip(eq, owned, 'bonnet')).toEqual(['decor-plage']);
    expect(toggleEquip(eq, owned, 'lunettes')).toBeNull(); // not owned
    expect(equippedFrom(['cape', 'lunettes', 'bonnet'], owned)).toEqual({ wearable: 'bonnet', decor: null });
    expect(findItem('decor-espace')?.slot).toBe('DECOR');
  });
});

let db: Db;
const account = async (n: number, name: string): Promise<Account> => {
  const [a] = await db.query<Account>(
    `insert into accounts (user_id, email, display_name) values ($1, $2, $3) returning user_id, email, display_name, role, site_id`,
    [`00000000-0000-4000-8000-00000000000${n}`, `${name.toLowerCase()}@example.com`, name],
  );
  return a;
};
const reload = async (a: Account) => (await db.query<Account>('select user_id, email, display_name, role, site_id from accounts where user_id = $1', [a.user_id]))[0];
const version = async (id = 'WM-04') => (await db.query<{ v: number }>('select config_version as v from devices where device_id = $1', [id]))[0].v;
const profile = async (id: string) =>
  (await db.query<{ coins: number; avatar_items: string[]; avatar_equipped: string[]; interface_mode: string }>(
    'select coins, avatar_items, avatar_equipped, interface_mode from profiles where profile_id = $1',
    [id],
  ))[0];

describe('achats et équipement (base)', () => {
  let lilian: Account;
  let profileId: string;

  beforeEach(async () => {
    ({ db } = await freshDb());
    await addDevice(db, 'WM-04', { pairingCode: 'PW6997' });
    lilian = await account(1, 'Lilian');
    ({ profileId } = await pairDevice(db, lilian, 'PW6997'));
    lilian = await reload(lilian);
    await db.query('update profiles set coins = 100 where profile_id = $1', [profileId]);
  });

  it('achète : débite les pièces, ajoute l’objet, sans resynchroniser le boîtier', async () => {
    const before = await version();
    const r = await purchaseItem(db, lilian, profileId, 'lunettes');
    expect(r.coins).toBe(55);
    expect(await profile(profileId)).toMatchObject({ coins: 55, avatar_items: ['lunettes'] });
    expect(await version()).toBe(before);
  });

  it('solde insuffisant : refusé, rien ne change', async () => {
    await expect(purchaseItem(db, lilian, profileId, 'couronne')).rejects.toMatchObject({ status: 409, code: 'insufficient_coins' });
    expect(await profile(profileId)).toMatchObject({ coins: 100, avatar_items: [] });
  });

  it('double achat : le second est refusé et ne débite pas', async () => {
    await purchaseItem(db, lilian, profileId, 'bonnet');
    await expect(purchaseItem(db, lilian, profileId, 'bonnet')).rejects.toMatchObject({ code: 'already_owned' });
    expect(await profile(profileId)).toMatchObject({ coins: 70, avatar_items: ['bonnet'] });
    await expect(purchaseItem(db, lilian, profileId, 'cape')).rejects.toMatchObject({ status: 404 });
  });

  it('le profil d’un autre foyer est interdit (achat et équipement)', async () => {
    await addDevice(db, 'WM-05', { pairingCode: 'Q3DGTK' });
    const zoe = await reload(await account(3, 'Zoe'));
    const { profileId: zoeProfile } = await pairDevice(db, zoe, 'Q3DGTK');
    await db.query('update profiles set coins = 500 where profile_id = $1', [zoeProfile]);
    await expect(purchaseItem(db, lilian, zoeProfile, 'bonnet')).rejects.toMatchObject({ status: 403 });
    await expect(equipItem(db, lilian, zoeProfile, 'bonnet')).rejects.toMatchObject({ status: 403 });
    expect(await profile(zoeProfile)).toMatchObject({ coins: 500, avatar_items: [] });
    expect((await householdProfiles(db, lilian)).map((p) => p.profile_id)).toEqual([profileId]);
  });

  it('un parent peut équiper le profil enfant de son foyer', async () => {
    const [kid] = await db.query<{ profile_id: string }>(
      `insert into profiles (device_id, slot, display_name, short_name, role, coins) values ('WM-04', 2, 'Léo', 'Leo', 'ENFANT', 40) returning profile_id`,
    );
    await purchaseItem(db, lilian, kid.profile_id, 'decor-plage');
    const eq = await equipItem(db, lilian, kid.profile_id, 'decor-plage');
    expect(eq).toEqual({ wearable: null, decor: 'decor-plage' });
    expect(await profile(kid.profile_id)).toMatchObject({ coins: 0, avatar_equipped: ['decor-plage'] });
    expect((await householdProfiles(db, lilian)).map((p) => p.profile_id)).toEqual([profileId, kid.profile_id]);
  });

  it('équiper : objet acheté seulement, un par emplacement, sans resynchroniser', async () => {
    await expect(equipItem(db, lilian, profileId, 'bonnet')).rejects.toMatchObject({ code: 'not_owned' });
    await purchaseItem(db, lilian, profileId, 'bonnet');
    await purchaseItem(db, lilian, profileId, 'lunettes');
    const before = await version();
    await equipItem(db, lilian, profileId, 'bonnet');
    expect(await equipItem(db, lilian, profileId, 'lunettes')).toEqual({ wearable: 'lunettes', decor: null });
    expect((await profile(profileId)).avatar_equipped).toEqual(['lunettes']);
    expect(await version()).toBe(before);
  });

  it('la base refuse un solde négatif et un objet porté non possédé', async () => {
    await expect(db.query('update profiles set coins = -1 where profile_id = $1', [profileId])).rejects.toThrow();
    await expect(db.query(`update profiles set avatar_equipped = '{couronne}' where profile_id = $1`, [profileId])).rejects.toThrow();
  });

  it('mode Pro / Ludique sur son propre profil, sans resynchroniser', async () => {
    const before = await version();
    await setInterfaceMode(db, lilian, 'LUDIQUE');
    expect((await ownProfile(db, lilian))?.interface_mode).toBe('LUDIQUE');
    await setInterfaceMode(db, lilian, 'PRO');
    expect((await profile(profileId)).interface_mode).toBe('PRO');
    expect(await version()).toBe(before);
    const solo = await account(5, 'Solo');
    await expect(setInterfaceMode(db, solo, 'LUDIQUE')).rejects.toMatchObject({ code: 'no_profile' });
  });
});
