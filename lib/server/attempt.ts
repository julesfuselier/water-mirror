// Server Actions : exécute une opération et renvoie le message d'erreur à afficher (ou null).
// La redirection se fait ensuite, hors du try (redirect() lève une exception interne à Next).

import { ApiError } from './http';

export async function attempt(fn: () => Promise<unknown>, fallback = 'Opération impossible pour le moment.'): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof ApiError) return e.message;
    console.error(e);
    return fallback;
  }
}

export const withParams = (path: string, params: Record<string, string | null | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
};

export const str = (form: FormData, key: string) => {
  const v = form.get(key);
  return typeof v === 'string' ? v : '';
};
