// Secrets serveur (signature des sessions résidents, pseudonymes de l'export).
// Obligatoires en production ; en dev et en test, une valeur fixe évite toute configuration.

import { createHmac } from 'node:crypto';

export type SecretName = 'RESIDENT_SESSION_SECRET' | 'EXPORT_PSEUDONYM_SECRET';

export function secret(name: SecretName): string {
  const value = process.env[name];
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === 'production') throw new Error(`${name} is missing or shorter than 16 characters`);
  return `dev-only-${name}`;
}

export const hmac = (name: SecretName, data: string) => createHmac('sha256', secret(name)).update(data).digest();
