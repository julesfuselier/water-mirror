// Applique les migrations SQL de supabase/migrations dans l'ordre, une seule fois chacune.
// Usage : DATABASE_URL=... npm run db:migrate

import { readFileSync, readdirSync } from 'node:fs';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is missing');
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });

await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));

for (const name of readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()) {
  if (done.has(name)) continue;
  await sql.begin(async (tx) => {
    await tx.unsafe(readFileSync(`supabase/migrations/${name}`, 'utf8'));
    await tx`insert into schema_migrations (name) values (${name})`;
  });
  console.log(`applied ${name}`);
}
console.log('database up to date');
await sql.end();
