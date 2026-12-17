import { SITE_TYPE_LABEL } from '@/components/pro/site-header';
import { fmtNumber } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { listSites } from '@/lib/server/b2b';
import { getDb } from '@/lib/server/db';
import { countSessions, EXPORT_COLUMNS, EXPORT_DICTIONARY } from '@/lib/server/export';
import './export.css';

export const metadata = { title: 'Export des données' };

export default async function ExportPage() {
  const account = await requireAccount(['ADMIN'], '/admin/export');
  const db = getDb();
  const [sites, total, [range]] = await Promise.all([
    listSites(db),
    countSessions(db, account, {}),
    db.query<{ first: string | null; last: string | null }>(
      `select to_char(min(ended_at) at time zone 'Europe/Paris', 'YYYY-MM-DD') as first,
              to_char(max(ended_at) at time zone 'Europe/Paris', 'YYYY-MM-DD') as last from shower_sessions`,
    ),
  ]);

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Super-admin</p>
        <h1 className="title-1">Export des données du pilote</h1>
        <p>
          Toutes les douches, anonymisées : ni nom, ni e-mail, ni identifiant de compte. Profils et sites sont remplacés par des pseudonymes
          stables d’un export à l’autre.
        </p>
      </header>

      <section className="card stack" aria-labelledby="export-title">
        <div className="page-header-row">
          <h2 className="title-2" id="export-title">Télécharger</h2>
          <span className="caption">
            {fmtNumber(total)} douche{total > 1 ? 's' : ''} en base{range?.first ? ` · du ${range.first} au ${range.last}` : ''}
          </span>
        </div>
        <form action="/api/admin/export" method="get" className="stack" style={{ gap: 12 }}>
          <div className="inline-form">
            <label className="field">
              <span>Du</span>
              <input className="input input-sm" type="date" name="from" defaultValue={range?.first ?? ''} />
            </label>
            <label className="field">
              <span>Au</span>
              <input className="input input-sm" type="date" name="to" defaultValue={range?.last ?? ''} />
            </label>
            <label className="field" style={{ flexBasis: 220 }}>
              <span>Site</span>
              <select className="select" name="site" defaultValue="">
                <option value="">Tous les sites</option>
                {sites.map((s) => (
                  <option key={s.site_id} value={s.site_id}>
                    {s.name} ({SITE_TYPE_LABEL[s.type] ?? s.type})
                  </option>
                ))}
              </select>
            </label>
          </div>
          <fieldset className="formats">
            <legend className="label">Format</legend>
            <label className="check">
              <input type="radio" name="format" value="csv" defaultChecked /> CSV standard <span className="caption">(virgules, point décimal, dates ISO UTC)</span>
            </label>
            <label className="check">
              <input type="radio" name="format" value="excel" /> Excel France <span className="caption">(points-virgules, virgule décimale, accents conservés)</span>
            </label>
          </fieldset>
          <div>
            <button className="btn btn-primary" type="submit">Télécharger l’export</button>
          </div>
        </form>
      </section>

      <section className="card section" aria-labelledby="dico-title" style={{ marginTop: 16 }}>
        <h2 className="title-2" id="dico-title" style={{ marginBottom: 12 }}>Dictionnaire des colonnes</h2>
        <div className="table-wrap">
          <table className="data stack-sm dico">
            <thead>
              <tr>
                <th scope="col">Colonne</th>
                <th scope="col">Contenu</th>
              </tr>
            </thead>
            <tbody>
              {EXPORT_COLUMNS.map((c) => (
                <tr key={c}>
                  <th scope="row"><code className="code">{c}</code></th>
                  <td>{EXPORT_DICTIONARY[c]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
