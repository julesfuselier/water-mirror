import { readFileSync, readdirSync } from 'node:fs';
import { PGlite, type Transaction } from '@electric-sql/pglite';
import type { Db } from '@/lib/server/db';
import { setDb } from '@/lib/server/db';
import { hashToken } from '@/lib/server/device-auth';

function adapter(pg: PGlite | Transaction): Db {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await pg.query<T>(text, params as never[])).rows;
    },
    async transaction<R>(fn: (tx: Db) => Promise<R>) {
      if ('transaction' in pg) return (pg as PGlite).transaction((tx) => fn(adapter(tx)));
      return fn(adapter(pg));
    },
  };
}

export async function freshDb(): Promise<{ db: Db; pg: PGlite }> {
  const pg = new PGlite();
  for (const file of readdirSync('supabase/migrations').sort()) {
    await pg.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'));
  }
  const db = adapter(pg);
  setDb(db);
  return { db, pg };
}

export const TOKENS: Record<string, string> = {};

/** Creates a device with a known token (and optionally a site). */
export async function addDevice(db: Db, id: string, opts: { mode?: string; siteId?: string | null; pairingCode?: string } = {}) {
  const token = `wm_live_${id.replace('-', '').toLowerCase().padEnd(32, '0')}`;
  TOKENS[id] = token;
  await db.query(
    `insert into devices (device_id, api_token_hash, pairing_code, mode, site_id) values ($1, $2, $3, $4, $5)`,
    [id, hashToken(token), opts.pairingCode ?? `P${id.slice(3)}AAA`.slice(0, 6).toUpperCase(), opts.mode ?? 'PARTICULIER', opts.siteId ?? null],
  );
  return token;
}

export function deviceRequest(url: string, id: string, body?: unknown, method = body ? 'POST' : 'GET', token = TOKENS[id]) {
  return new Request(`http://localhost${url}`, {
    method,
    headers: { 'x-device-id': id, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

let n = 0;
export function session(device: string, over: Record<string, unknown> = {}) {
  n += 1;
  return {
    session_uuid: `550e8400-e29b-41d4-a716-${String(n).padStart(12, '0')}`,
    device_id: device,
    firmware_version: '1.2.0',
    profile_slot: 1,
    duration_active_sec: 245,
    duration_total_sec: 310,
    volume_liters: 32.4,
    avg_temp_c: 37.2,
    max_temp_c: 39.0,
    seconds_ago: 0,
    battery_pct: 84,
    wifi_rssi: -62,
    ...over,
  };
}

export const params = (deviceId: string) => ({ params: Promise.resolve({ deviceId }) });
