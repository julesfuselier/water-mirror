// Authentification des boîtiers (CDC §9.1 A) : en-têtes X-Device-ID + Authorization: Bearer <jeton>.
// Le jeton n'est stocké qu'en sha256 ; la comparaison est en temps constant.

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Db } from './db';
import { ApiError } from './http';

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export const newDeviceToken = () => `wm_live_${randomBytes(16).toString('hex')}`;

const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans 0/O ni 1/I, pour la saisie à la main
export function newPairingCode(): string {
  const bytes = randomBytes(6);
  return [...bytes].map((b) => PAIRING_ALPHABET[b % PAIRING_ALPHABET.length]).join('');
}

export interface DeviceRow {
  device_id: string;
  api_token_hash: string;
  site_id: string | null;
  mode: 'PARTICULIER' | 'INTERNAT' | 'HOTEL';
  screen_theme: 'CLEAN' | 'AQUARIUM';
  pause_timeout_sec: number;
  default_target_liters: string;
  config_version: number;
  firmware_version: string | null;
  ota_target_version: string | null;
}

/** Returns the authenticated device, or throws 401. `expectedId` is the id named in the URL or body. */
export async function authenticateDevice(db: Db, req: Request, expectedId?: string): Promise<DeviceRow> {
  const deviceId = req.headers.get('x-device-id')?.trim();
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!deviceId || !token) throw new ApiError(401, 'missing_credentials', 'X-Device-ID and Authorization: Bearer are required.');

  const [device] = await db.query<DeviceRow>('select * from devices where device_id = $1', [deviceId]);
  const given = Buffer.from(hashToken(token), 'hex');
  const stored = Buffer.from(device?.api_token_hash ?? '0'.repeat(64), 'hex');
  // compare even when the device is unknown, so timing does not reveal which ids exist
  const ok = given.length === stored.length && timingSafeEqual(given, stored) && !!device;
  if (!ok) throw new ApiError(401, 'invalid_token', 'Unknown device or invalid token.');

  if (expectedId && expectedId !== device.device_id) {
    throw new ApiError(403, 'device_mismatch', 'The token does not belong to this device.');
  }
  return device;
}
