// Accès des résidents d'internat (CDC §4.2) : pas d'e-mail, un pseudo + un PIN à 4 chiffres
// sur le boîtier de leur chambre. Le PIN est stocké hashé (scrypt + sel), les échecs sont comptés
// en base (5 essais par 15 minutes et par profil), la session est un cookie signé (HMAC).

import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { levelFromXp } from '../domain/gamification';
import type { Db } from './db';
import { ApiError } from './http';
import { hmac } from './secrets';
import { showers, summarize, type ShowerRow, type Summary } from './stats';

export const PIN_MAX_FAILURES = 5;
export const PIN_WINDOW_MIN = 15;
export const RESIDENT_COOKIE = 'wm_resident';
export const RESIDENT_SESSION_DAYS = 30;

// ---------------------------------------------------------------- PIN

export const isPin = (pin: string) => /^[0-9]{4}$/.test(pin);
export const newPin = () => String(randomInt(0, 10_000)).padStart(4, '0');

export function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(pin, salt, 32);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export function verifyPin(pin: string, stored: string | null): boolean {
  const [scheme, salt, key] = (stored ?? '').split('$');
  if (scheme !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const given = scryptSync(pin, Buffer.from(salt, 'base64'), expected.length);
  return timingSafeEqual(given, expected);
}

// ---------------------------------------------------------------- signed session cookie

export interface ResidentSession {
  profileId: string;
  deviceId: string;
  exp: number; // epoch seconds
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');

export function signResidentSession(s: Omit<ResidentSession, 'exp'>, now = Date.now()): string {
  const payload = b64(JSON.stringify({ ...s, exp: Math.floor(now / 1000) + RESIDENT_SESSION_DAYS * 86_400 }));
  return `${payload}.${b64(hmac('RESIDENT_SESSION_SECRET', payload))}`;
}

export function readResidentSession(cookie: string | undefined, now = Date.now()): ResidentSession | null {
  if (!cookie) return null;
  const [payload, sig] = cookie.split('.');
  if (!payload || !sig) return null;
  const expected = hmac('RESIDENT_SESSION_SECRET', payload);
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, 'base64url').toString()) as ResidentSession;
    if (typeof s.profileId !== 'string' || typeof s.deviceId !== 'string' || s.exp * 1000 < now) return null;
    return s;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- login

export async function internatDevice(db: Db, deviceId: string) {
  const [d] = await db.query<{ device_id: string; label: string | null; site_name: string | null }>(
    `select d.device_id, d.label, s.name as site_name from devices d left join sites s using (site_id)
      where d.device_id = $1 and d.mode = 'INTERNAT'`,
    [deviceId],
  );
  return d ?? null;
}

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

/** Checks pseudo + PIN on this device. Returns the profile id, or throws ApiError (401 / 429). */
export async function residentLogin(db: Db, deviceId: string, pseudo: string, pin: string, now = new Date()): Promise<string> {
  const wrong = new ApiError(401, 'invalid_credentials', 'Pseudo ou code PIN incorrect.');
  if (!pseudo.trim() || !isPin(pin)) throw wrong;
  const device = await internatDevice(db, deviceId);
  if (!device) throw new ApiError(404, 'not_internat', 'Ce boîtier n’est pas en mode internat.');

  const candidates = await db.query<{ profile_id: string; display_name: string; short_name: string; pin_hash: string | null }>(
    'select profile_id, display_name, short_name, pin_hash from profiles where device_id = $1 and is_active and pin_hash is not null order by slot',
    [deviceId],
  );
  const wanted = normalize(pseudo);
  const profile = candidates.find((p) => normalize(p.display_name) === wanted) ?? candidates.find((p) => normalize(p.short_name) === wanted);
  if (!profile) throw wrong;

  const since = new Date(now.getTime() - PIN_WINDOW_MIN * 60_000);
  const failures = await db.query<{ attempted_at: Date | string }>(
    'select attempted_at from resident_login_failures where profile_id = $1 and attempted_at > $2 order by attempted_at',
    [profile.profile_id, since],
  );
  if (failures.length >= PIN_MAX_FAILURES) {
    const unlock = new Date(new Date(failures[failures.length - PIN_MAX_FAILURES].attempted_at).getTime() + PIN_WINDOW_MIN * 60_000);
    const minutes = Math.max(1, Math.ceil((unlock.getTime() - now.getTime()) / 60_000));
    throw new ApiError(429, 'too_many_attempts', `Trop d’essais. Réessaie dans ${minutes} min, ou demande un nouveau code à ton établissement.`);
  }

  if (!verifyPin(pin, profile.pin_hash)) {
    await db.query('insert into resident_login_failures (profile_id, attempted_at) values ($1, $2)', [profile.profile_id, now]);
    throw wrong;
  }
  await db.query('delete from resident_login_failures where profile_id = $1', [profile.profile_id]);
  return profile.profile_id;
}

// ---------------------------------------------------------------- resident page

export interface ResidentView {
  profile: { profileId: string; displayName: string; xp: number; streak: number; bestStreak: number; targetLiters: number };
  level: ReturnType<typeof levelFromXp>;
  last: ShowerRow | null;
  total: Summary;
  week: Summary;
  device: { deviceId: string; label: string | null; siteName: string | null };
}

/** Null when the session no longer matches an active profile of this internat device. */
export async function residentView(db: Db, session: ResidentSession, now = new Date()): Promise<ResidentView | null> {
  const [p] = await db.query<{
    profile_id: string; display_name: string; xp: number; streak_count: number; best_streak: number;
    target_liters: string | null; default_target_liters: string; device_id: string; label: string | null; site_name: string | null;
  }>(
    `select p.profile_id, p.display_name, p.xp, p.streak_count, p.best_streak, p.target_liters,
            d.default_target_liters, d.device_id, d.label, s.name as site_name
       from profiles p join devices d using (device_id) left join sites s on s.site_id = d.site_id
      where p.profile_id = $1 and p.device_id = $2 and p.is_active and d.mode = 'INTERNAT'`,
    [session.profileId, session.deviceId],
  );
  if (!p) return null;
  const rows = await showers(db, { profileId: p.profile_id }, { limit: 100_000 });
  const weekAgo = now.getTime() - 7 * 86_400_000;
  return {
    profile: {
      profileId: p.profile_id,
      displayName: p.display_name,
      xp: p.xp,
      streak: p.streak_count,
      bestStreak: p.best_streak,
      targetLiters: Number(p.target_liters ?? p.default_target_liters),
    },
    level: levelFromXp(p.xp),
    last: rows[0] ?? null,
    total: summarize(rows),
    week: summarize(rows.filter((r) => r.ended_at.getTime() >= weekAgo)),
    device: { deviceId: p.device_id, label: p.label, siteName: p.site_name },
  };
}
