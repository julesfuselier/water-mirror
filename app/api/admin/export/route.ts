// GET /api/admin/export?from=AAAA-MM-JJ&to=AAAA-MM-JJ&site=<uuid>&format=csv|excel
// Export anonymisé de toutes les douches (ADMIN uniquement, CDC recette n° 4).

import { accountOrThrow } from '@/lib/server/auth';
import { csvResponse } from '@/lib/server/csv';
import { getDb } from '@/lib/server/db';
import { exportSessions } from '@/lib/server/export';
import { handle } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req: Request) => {
  const account = await accountOrThrow(['ADMIN']);
  const q = new URL(req.url).searchParams;
  const format = q.get('format') === 'excel' ? 'excel' : 'csv';
  const filters = { from: q.get('from') || null, to: q.get('to') || null, siteId: q.get('site') || null };
  const body = await exportSessions(getDb(), account, filters, format);
  const stamp = new Date().toISOString().slice(0, 10);
  return csvResponse(body, `water-mirror-douches-${stamp}${format === 'excel' ? '-excel' : ''}.csv`);
});
