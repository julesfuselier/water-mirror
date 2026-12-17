// GET /api/b2b/daily?site=<uuid>&format=csv|excel — chiffres quotidiens agrégés d'un établissement
// (bilan RSE). MANAGER : son site uniquement ; ADMIN : le site demandé.

import { accountOrThrow } from '@/lib/server/auth';
import { proSite, siteDailyCsv } from '@/lib/server/b2b';
import { csvResponse } from '@/lib/server/csv';
import { getDb } from '@/lib/server/db';
import { ApiError, handle } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const account = await accountOrThrow(['MANAGER', 'ADMIN']);
  const q = new URL(req.url).searchParams;
  const db = getDb();
  const site = await proSite(db, account, q.get('site'));
  if (!site) throw new ApiError(404, 'no_site', 'Aucun établissement rattaché à ce compte.');
  const format = q.get('format') === 'excel' ? 'excel' : 'csv';
  const slug = site.name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'site';
  return csvResponse(await siteDailyCsv(db, site.site_id, format), `bilan-quotidien-${slug}${format === 'excel' ? '-excel' : ''}.csv`);
});
