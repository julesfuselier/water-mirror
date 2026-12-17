// Crée les boîtiers WM-01 … WM-15 avec leur jeton API, leur code d'appairage et l'URL de leur QR code.
// Les jetons ne sont affichés qu'une fois : ils sont écrits dans un CSV à flasher sur les ESP32,
// puis seul leur hash reste en base. Un boîtier existant n'est pas touché (sauf --rotate WM-04).
//
//   DATABASE_URL=... npm run devices:provision                 → crée les boîtiers manquants
//   DATABASE_URL=... npm run devices:provision -- --rotate WM-04 → nouveau jeton pour WM-04

import { writeFileSync } from 'node:fs';
import postgres from 'postgres';
import { hashToken, newDeviceToken, newPairingCode } from '../lib/server/device-auth';

const url = process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is missing');
const APP_URL = process.env.APP_URL ?? 'https://app.watermirror.fr';
const COUNT = Number(process.env.DEVICE_COUNT ?? 15);
const sql = postgres(url, { prepare: false, max: 1 });

const rotate = process.argv.includes('--rotate') ? process.argv[process.argv.indexOf('--rotate') + 1] : null;
const ids = rotate ? [rotate] : Array.from({ length: COUNT }, (_, i) => `WM-${String(i + 1).padStart(2, '0')}`);
const out: string[] = ['device_id,api_token,pairing_code,qr_url'];

for (const id of ids) {
  const token = newDeviceToken();
  const [existing] = await sql`select pairing_code from devices where device_id = ${id}`;
  if (existing && !rotate) continue;
  if (existing) {
    await sql`update devices set api_token_hash = ${hashToken(token)} where device_id = ${id}`;
    out.push(`${id},${token},${existing.pairing_code},${APP_URL}/d/${id}`);
    continue;
  }
  const code = newPairingCode();
  await sql`insert into devices (device_id, api_token_hash, pairing_code) values (${id}, ${hashToken(token)}, ${code})`;
  out.push(`${id},${token},${code},${APP_URL}/d/${id}`);
}

if (out.length > 1) {
  const file = `device-secrets-${new Date().toISOString().slice(0, 10)}.csv`;
  writeFileSync(file, out.join('\n') + '\n', { mode: 0o600 });
  console.log(`${out.length - 1} device(s) written to ${file} — flash the tokens, then store this file somewhere safe and delete it here.`);
} else {
  console.log('Nothing to do: all devices already exist.');
}
await sql.end();
