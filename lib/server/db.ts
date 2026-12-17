// Accès Postgres. En production : postgres.js sur DATABASE_URL (Supabase).
// En test : un adaptateur PGlite est injecté avec setDb().

import postgres from 'postgres';

export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs `fn` in a transaction; everything inside sees the same connection. */
  transaction<R>(fn: (tx: Db) => Promise<R>): Promise<R>;
}

let current: Db | null = null;

export function setDb(db: Db | null) {
  current = db;
}

function fromPostgresJs(sql: postgres.Sql | postgres.TransactionSql): Db {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await sql.unsafe(text, params as postgres.ParameterOrJSON<never>[])) as unknown as T[];
    },
    async transaction<R>(fn: (tx: Db) => Promise<R>) {
      if ('begin' in sql) return (await sql.begin((tx) => fn(fromPostgresJs(tx)))) as R;
      return fn(fromPostgresJs(sql)); // already inside a transaction
    },
  };
}

export function getDb(): Db {
  if (current) return current;
  const url = process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not configured');
  // `prepare: false` : compatible avec le pooler de Supabase (mode transaction).
  // DB_POOL_MAX=1 pour la base de dev PGlite, qui ne sert qu'une connexion à la fois.
  current = fromPostgresJs(postgres(url, { prepare: false, max: Number(process.env.DB_POOL_MAX) || 5, idle_timeout: 20 }));
  return current;
}
