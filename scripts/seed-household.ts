// Foyer de démonstration pour développer l'espace utilisateur en local (jamais en production).
// Usage : DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres WM_DEV_USER_ID=<uuid> WM_DEV_USER_EMAIL=moi@example.com npx tsx scripts/seed-household.ts
// Crée WM-01 (foyer du compte de dev, 4 profils, ~6 semaines de douches) et WM-02 (un autre foyer).

import { randomUUID } from 'node:crypto';
import { getDb } from '../lib/server/db';
import { hashToken, type DeviceRow } from '../lib/server/device-auth';
import { addProfile } from '../lib/server/household';
import { pairDevice } from '../lib/server/pairing';
import { ingestSession } from '../lib/server/sessions';
import type { Account } from '../lib/server/auth';

const userId = process.env.WM_DEV_USER_ID;
const email = process.env.WM_DEV_USER_EMAIL;
if (!userId || !email) throw new Error('WM_DEV_USER_ID and WM_DEV_USER_EMAIL are required');

const db = getDb();

async function device(id: string, code: string) {
  await db.query(
    `insert into devices (device_id, api_token_hash, pairing_code, firmware_version, battery_pct, wifi_rssi, label)
     values ($1, $2, $3, '1.2.0', 78, -64, $4) on conflict (device_id) do nothing`,
    [id, hashToken(`seed-${id}`), code, id === 'WM-01' ? 'Salle de bain' : null],
  );
}

async function account(id: string, mail: string, name: string): Promise<Account> {
  const [a] = await db.query<Account>(
    `insert into accounts (user_id, email, display_name) values ($1, $2, $3)
     on conflict (user_id) do update set email = excluded.email returning user_id, email, display_name, role, site_id`,
    [id, mail, name],
  );
  return a;
}

await device('WM-01', 'PW6997');
await device('WM-02', 'Q3DGTK');
let me = await account(userId, email, 'Lilian');
await pairDevice(db, me, 'PW6997');
[me] = await db.query<Account>('select user_id, email, display_name, role, site_id from accounts where user_id = $1', [userId]);
const other = await account(randomUUID(), 'voisin@example.com', 'Voisin');
await pairDevice(db, other, 'Q3DGTK');

await addProfile(db, me, 'WM-01', { displayName: 'Arthur', role: 'ADULTE', targetLiters: '40' });
await addProfile(db, me, 'WM-01', { displayName: 'Léa', role: 'ENFANT', targetLiters: '25' });
await addProfile(db, me, 'WM-01', { displayName: 'Tom', role: 'ENFANT', targetLiters: '30' });

// slot → litres typiques ; une douche sur douze sans profil (bouton oublié)
const habits: Record<number, [number, number]> = { 1: [33, 8], 2: [44, 10], 3: [24, 6], 4: [34, 9] };
let rnd = 42;
const rand = () => ((rnd = (rnd * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);

const sessions: { secondsAgo: number; slot: number | null; liters: number; temp: number }[] = [];
for (let day = 44; day >= 0; day--) {
  for (const slot of [1, 2, 3, 4]) {
    if (rand() < 0.2) continue;
    const [mean, spread] = habits[slot];
    const trend = slot === 1 ? (day / 44) * 10 : 0; // Lilian progresse
    sessions.push({
      secondsAgo: day * 86400 + Math.round(3600 * (1 + slot * 1.5 + rand() * 2)),
      slot: rand() < 0.08 ? null : slot,
      liters: Math.max(8, Math.round((mean + trend + (rand() - 0.5) * 2 * spread) * 10) / 10),
      temp: Math.round((35.5 + rand() * 4) * 10) / 10,
    });
  }
}
sessions.sort((a, b) => b.secondsAgo - a.secondsAgo);

const [dev] = await db.query<DeviceRow>('select * from devices where device_id = $1', ['WM-01']);
for (const s of sessions) {
  await ingestSession(
    db,
    dev,
    {
      session_uuid: randomUUID(),
      device_id: 'WM-01',
      firmware_version: '1.2.0',
      profile_slot: s.slot,
      duration_active_sec: Math.round(s.liters * 6.5),
      duration_total_sec: Math.round(s.liters * 7.5),
      volume_liters: s.liters,
      avg_temp_c: s.temp,
      max_temp_c: s.temp + 1.2,
      seconds_ago: s.secondsAgo,
      battery_pct: 78,
      wifi_rssi: -64,
    },
    'simulator',
  );
}
const [o] = await db.query<DeviceRow>('select * from devices where device_id = $1', ['WM-02']);
await ingestSession(db, o, {
  session_uuid: randomUUID(), device_id: 'WM-02', profile_slot: 1, duration_active_sec: 300, duration_total_sec: 330,
  volume_liters: 50, avg_temp_c: 38, max_temp_c: 39, seconds_ago: 3600,
}, 'simulator');
await db.query(`update devices set last_seen_at = now() - interval '40 hours', battery_pct = 12, wifi_rssi = -83 where device_id = 'WM-02'`);
console.log(`seeded ${sessions.length} showers on WM-01 for ${email}`);
process.exit(0);
