// Base Postgres locale en mémoire (PGlite), pour développer sans Supabase.
// Lance-la dans un terminal : npm run db:dev   puis   DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres npm run db:migrate
// Note : PGlite ne sert qu'une connexion à la fois — idéal pour `next dev`, pas pour plusieurs scripts en parallèle.

import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const db = await PGlite.create();
const server = new PGLiteSocketServer({ db, port: 5433, host: '127.0.0.1' });
await server.start();
console.log('Postgres de dev (PGlite, en mémoire) sur postgres://postgres@127.0.0.1:5433/postgres');
