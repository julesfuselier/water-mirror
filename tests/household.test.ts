import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { currentAccount, setAuthResolver, type Account } from '@/lib/server/auth';
import type { Db } from '@/lib/server/db';
import {
  addProfile, loadHousehold, reassignShower, recentHouseholdShowers, removeProfile, submitFeedback, updateProfile,
} from '@/lib/server/household';
import { pairDevice } from '@/lib/server/pairing';
import { addDevice, freshDb } from './helpers';

let db: Db;
let lilian: Account;
let zoe: Account;

const LILIAN = '00000000-0000-4000-8000-000000000001';
const ZOE = '00000000-0000-4000-8000-000000000002';

async function signIn(id: string, email: string): Promise<Account> {
  setAuthResolver(async () => ({ id, email }));
  return (await currentAccount(db))!;
}

const version = async (id: string) => (await db.query<{ config_version: number }>('select config_version from devices where device_id = $1', [id]))[0].config_version;

let n = 0;
async function shower(deviceId: string, profileId: string | null, liters = 30, siteId?: string) {
  n += 1;
  const uuid = `660e8400-e29b-41d4-a716-${String(n).padStart(12, '0')}`;
  await db.query(
    `insert into shower_sessions (session_uuid, device_id, site_id, profile_id, started_at, ended_at, duration_active_sec, duration_total_sec,
       volume_liters, avg_temp_c, is_valid_shower, target_liters, energy_kwh, cost_eur, saved_liters, saved_kwh, saved_eur, xp_awarded)
     values ($1, $2, coalesce($3, (select site_id from devices where device_id = $2)), $4, now() - interval '5 min', now(), 240, 300,
       $5::numeric, 37, true, 35, 1, 0.5, 70 - $5::numeric, 1, 0.3, 20)`,
    [uuid, deviceId, siteId ?? null, profileId, liters],
  );
  return uuid;
}

beforeEach(async () => {
  ({ db } = await freshDb());
  await addDevice(db, 'WM-04', { pairingCode: 'PW6997' });
  await addDevice(db, 'WM-05', { pairingCode: 'Q3DGTK' });
  lilian = await signIn(LILIAN, 'lilian@example.com');
  await pairDevice(db, lilian, 'PW6997');
  lilian = (await currentAccount(db))!;
  zoe = await signIn(ZOE, 'zoe@example.com');
  await pairDevice(db, zoe, 'Q3DGTK');
  zoe = (await currentAccount(db))!;
});

afterEach(() => setAuthResolver(null));

describe('foyer', () => {
  it('charge les boîtiers et profils du site uniquement', async () => {
    const h = await loadHousehold(db, lilian);
    expect(h!.devices.map((d) => d.device_id)).toEqual(['WM-04']);
    expect(h!.profiles).toHaveLength(1);
    expect(h!.mine[0]).toMatchObject({ slot: 1, user_id: LILIAN, effective_target: 35 });
    expect(await loadHousehold(db, { ...lilian, site_id: null })).toBeNull();
  });

  it('ajouter puis retirer un profil incrémente config_version et conserve l’historique', async () => {
    const v0 = await version('WM-04');
    const id = await addProfile(db, lilian, 'WM-04', { displayName: 'Éloïse Martin', role: 'ENFANT', targetLiters: '25' });
    const [p] = await db.query<Record<string, unknown>>('select slot, short_name, interface_mode, target_liters from profiles where profile_id = $1', [id]);
    expect(p).toMatchObject({ slot: 2, short_name: 'Eloise', interface_mode: 'LUDIQUE' });
    expect(Number(p.target_liters)).toBe(25);
    const v1 = await version('WM-04');
    expect(v1).toBe(v0 + 1);

    const s = await shower('WM-04', id);
    await removeProfile(db, lilian, id);
    expect(await version('WM-04')).toBe(v1 + 1);
    const [after] = await db.query<{ is_active: boolean }>('select is_active from profiles where profile_id = $1', [id]);
    expect(after.is_active).toBe(false);
    const [kept] = await db.query<{ profile_id: string }>('select profile_id from shower_sessions where session_uuid = $1', [s]);
    expect(kept.profile_id).toBe(id);
    // le bouton 2 est de nouveau libre
    const again = await addProfile(db, lilian, 'WM-04', { displayName: 'Tom', role: 'ADULTE', targetLiters: '' });
    expect((await db.query<{ slot: number }>('select slot from profiles where profile_id = $1', [again]))[0].slot).toBe(2);
  });

  it('valide les champs et limite à 6 boutons', async () => {
    await expect(addProfile(db, lilian, 'WM-04', { displayName: '', role: 'ADULTE' })).rejects.toMatchObject({ status: 400 });
    await expect(addProfile(db, lilian, 'WM-04', { displayName: 'A', shortName: 'Beaucoup trop long', role: 'ADULTE' })).rejects.toMatchObject({ status: 400 });
    await expect(addProfile(db, lilian, 'WM-04', { displayName: 'A', role: 'ADULTE', targetLiters: '300' })).rejects.toMatchObject({ status: 400 });
    for (let i = 0; i < 5; i++) await addProfile(db, lilian, 'WM-04', { displayName: `Membre ${i}`, role: 'ADULTE' });
    await expect(addProfile(db, lilian, 'WM-04', { displayName: 'Septième', role: 'ADULTE' })).rejects.toMatchObject({ code: 'device_full' });
  });

  it('modifie un profil (mode Enfant → interface Ludique) et refuse de retirer un profil relié à un compte', async () => {
    const [mine] = (await loadHousehold(db, lilian))!.mine;
    await updateProfile(db, lilian, mine.profile_id, { displayName: 'Lilian M', shortName: 'Lili', role: 'ENFANT', targetLiters: '40' });
    const [p] = await db.query<Record<string, unknown>>('select short_name, interface_mode from profiles where profile_id = $1', [mine.profile_id]);
    expect(p).toEqual({ short_name: 'Lili', interface_mode: 'LUDIQUE' });
    await expect(removeProfile(db, lilian, mine.profile_id)).rejects.toMatchObject({ code: 'linked_profile' });
  });
});

describe('cloisonnement entre foyers', () => {
  it('un compte ne peut ni lire ni modifier le profil ou la douche d’un autre foyer', async () => {
    const zoeProfile = (await loadHousehold(db, zoe))!.mine[0].profile_id;
    const zoeShower = await shower('WM-05', zoeProfile);
    const before = await version('WM-05');

    await expect(updateProfile(db, lilian, zoeProfile, { displayName: 'Pirate', role: 'ADULTE' })).rejects.toMatchObject({ status: 404 });
    await expect(removeProfile(db, lilian, zoeProfile)).rejects.toMatchObject({ status: 404 });
    await expect(addProfile(db, lilian, 'WM-05', { displayName: 'Intrus', role: 'ADULTE' })).rejects.toMatchObject({ status: 404 });
    await expect(reassignShower(db, lilian, zoeShower, null)).rejects.toMatchObject({ status: 404 });
    await expect(submitFeedback(db, lilian, { deviceId: 'WM-05', rating: '5', category: 'general', comment: '' })).rejects.toMatchObject({ status: 404 });

    // une douche de Lilian ne peut pas être donnée à un profil de Zoé
    const own = await shower('WM-04', null);
    await expect(reassignShower(db, lilian, own, zoeProfile)).rejects.toMatchObject({ status: 404 });

    expect((await recentHouseholdShowers(db, lilian)).map((s) => s.session_uuid)).toEqual([own]);
    expect(await version('WM-05')).toBe(before);
    const [p] = await db.query<{ display_name: string; is_active: boolean }>('select display_name, is_active from profiles where profile_id = $1', [zoeProfile]);
    expect(p).toEqual({ display_name: 'zoe', is_active: true });
  });
});

describe('réattribution', () => {
  it('attribue une douche sans profil, sans toucher à l’XP, et trace l’auteur', async () => {
    const mine = (await loadHousehold(db, lilian))!.mine[0].profile_id;
    const child = await addProfile(db, lilian, 'WM-04', { displayName: 'Léa', role: 'ENFANT', targetLiters: '25' });
    const s = await shower('WM-04', null, 22);

    await reassignShower(db, lilian, s, child);
    const [row] = await db.query<Record<string, unknown>>('select profile_id, xp_awarded, reassigned_by, reassigned_at from shower_sessions where session_uuid = $1', [s]);
    expect(row).toMatchObject({ profile_id: child, xp_awarded: 20, reassigned_by: LILIAN });
    expect(row.reassigned_at).not.toBeNull();
    const [xp] = await db.query<{ xp: number }>('select xp from profiles where profile_id = $1', [child]);
    expect(xp.xp).toBe(0);

    await reassignShower(db, lilian, s, mine);
    const list = await recentHouseholdShowers(db, lilian);
    expect(list[0]).toMatchObject({ session_uuid: s, profile_id: mine, profile_name: 'lilian' });

    await reassignShower(db, lilian, s, null);
    expect((await recentHouseholdShowers(db, lilian))[0].profile_name).toBeNull();
  });

  it('refuse un profil d’un autre boîtier du même foyer et un profil retiré', async () => {
    await db.query('update devices set site_id = $1 where device_id = $2', [lilian.site_id, 'WM-05']);
    const onOther = await addProfile(db, lilian, 'WM-05', { displayName: 'Paul', role: 'ADULTE' });
    const s = await shower('WM-04', null);
    await expect(reassignShower(db, lilian, s, onOther)).rejects.toMatchObject({ code: 'other_device' });
    const gone = await addProfile(db, lilian, 'WM-04', { displayName: 'Ancien', role: 'ADULTE' });
    await removeProfile(db, lilian, gone);
    await expect(reassignShower(db, lilian, s, gone)).rejects.toMatchObject({ status: 404 });
  });
});

describe('avis pilote', () => {
  it('enregistre la note, la catégorie, le profil et l’auteur', async () => {
    await submitFeedback(db, lilian, { deviceId: 'WM-04', rating: '4', category: 'bug', comment: ' Le débit semble bas ' });
    const [f] = await db.query<Record<string, unknown>>('select device_id, rating, category, comment, user_id, profile_id from feedbacks');
    expect(f).toMatchObject({ device_id: 'WM-04', rating: 4, category: 'bug', comment: 'Le débit semble bas', user_id: LILIAN });
    expect(f.profile_id).toMatch(/^prof_/);
    await expect(submitFeedback(db, lilian, { deviceId: 'WM-04', rating: '', category: 'general', comment: '' })).rejects.toMatchObject({ code: 'empty_feedback' });
    await expect(submitFeedback(db, lilian, { deviceId: 'WM-04', rating: '9', category: 'general', comment: 'x' })).rejects.toMatchObject({ status: 400 });
  });
});
