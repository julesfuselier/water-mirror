// Simulateur de boîtier : envoie des douches à l'API exactement comme l'ESP32 (CDC §9.1),
// avec file d'attente hors-ligne, renvois en double et synchronisation de la config.
//
//   API_URL=http://localhost:3000 DEVICE_ID=WM-04 DEVICE_TOKEN=wm_live_... npm run simulate -- --showers 5
//   options : --showers N  --offline (les N douches partent en différé)  --duplicate  --slot 2  --liters 28

import { randomUUID } from 'node:crypto';

const API = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const ID = process.env.DEVICE_ID ?? 'WM-01';
const TOKEN = process.env.DEVICE_TOKEN;
if (!TOKEN) throw new Error('DEVICE_TOKEN is missing');

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? 'true') : fallback;
};
const showers = Number(arg('showers', '1'));
const offline = process.argv.includes('--offline');
const duplicate = process.argv.includes('--duplicate');
const slot = Number(arg('slot', '1'));
const fixedLiters = arg('liters');

const headers = { 'x-device-id': ID, authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' };
let localConfigVersion = 0;

function fakeShower(i: number) {
  const active = Math.round(150 + Math.random() * 300);
  const flow = 6 + Math.random() * 4; // L/min, douche économe à classique
  return {
    session_uuid: randomUUID(),
    device_id: ID,
    firmware_version: 'sim-1.0.0',
    profile_slot: slot,
    duration_active_sec: active,
    duration_total_sec: active + Math.round(Math.random() * 90),
    volume_liters: fixedLiters ? Number(fixedLiters) : Math.round((active / 60) * flow * 10) / 10,
    avg_temp_c: Math.round((35 + Math.random() * 4) * 10) / 10,
    max_temp_c: 40,
    // offline: the showers happened over the last hours and are flushed now, oldest first
    seconds_ago: offline ? (showers - i) * 3600 : 0,
    battery_pct: 80,
    wifi_rssi: -60,
  };
}

async function send(body: unknown) {
  const res = await fetch(`${API}/api/v1/sessions`, { method: 'POST', headers, body: JSON.stringify(body) });
  const data = await res.json();
  console.log(res.status, JSON.stringify(data));
  if (res.ok && data.config_version > localConfigVersion) {
    const cfg = await (await fetch(`${API}/api/v1/devices/${ID}/config`, { headers })).json();
    localConfigVersion = cfg.config_version;
    console.log(`  ↳ config v${cfg.config_version}: ${cfg.profiles.map((p: { slot: number; short_name: string }) => `${p.slot}:${p.short_name}`).join(', ') || '(aucun profil)'}`);
  }
  return res;
}

for (let i = 0; i < showers; i++) {
  const s = fakeShower(i);
  await send(s);
  if (duplicate) await send(s); // network glitch: same session sent twice
}
