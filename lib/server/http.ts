// Réponses JSON uniformes pour l'API.

import { ZodError } from 'zod';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const json = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Wraps a route handler: ApiError → its status, ZodError → 400, anything else → 500. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      if (err instanceof ApiError) return json(err.status, { error: err.code, message: err.message, details: err.details });
      if (err instanceof ZodError) return json(400, { error: 'invalid_payload', message: 'Malformed data.', details: err.flatten() });
      if (err instanceof SyntaxError) return json(400, { error: 'invalid_json', message: 'Body is not valid JSON.' });
      console.error(err);
      return json(500, { error: 'internal_error', message: 'Internal server error.' });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  return text ? JSON.parse(text) : {};
}
