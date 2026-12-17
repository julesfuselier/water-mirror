import Link from 'next/link';
import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { Icon } from '@/components/icon';
import { BarChart } from '@/components/pro/charts';
import { NoSite, SiteHeader } from '@/components/pro/site-header';
import { fmtDate, fmtDuration, fmtEur, fmtKwh, fmtLiters, fmtNumber } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { listSites, proSite, siteOverview } from '@/lib/server/b2b';
import { getDb } from '@/lib/server/db';

export const metadata = { title: 'Vue d’ensemble' };

export default async function OverviewPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(['MANAGER', 'ADMIN'], '/b2b/overview');
  const db = getDb();
  const site = await proSite(db, account, param(sp, 'site'));
  if (!site) return <NoSite admin={account.role === 'ADMIN'} />;
  const o = await siteOverview(db, site.site_id);
  const q = account.role === 'ADMIN' ? `site=${site.site_id}` : '';
  const vsRef = o.avgLiters !== null ? (o.avgLiters - o.refLiters) / o.refLiters : null;

  return (
    <>
      <SiteHeader site={site} sites={account.role === 'ADMIN' ? await listSites(db) : undefined} path="/b2b/overview">
        <Link className="btn btn-sm btn-primary" href={`/b2b/report${q ? `?${q}` : ''}`}>
          <Icon name="share" /> Bilan RSE
        </Link>
      </SiteHeader>

      <p className="secondary" style={{ marginTop: -12, marginBottom: 20 }}>
        {o.firstAt ? `Depuis le ${fmtDate(o.firstAt)}` : 'Aucune douche reçue pour l’instant'} · {o.devices} boîtier{o.devices > 1 ? 's' : ''}
      </p>

      <section className="kpis" aria-label="Indicateurs clés">
        <div className="card kpi">
          <p className="label">Douches enregistrées</p>
          <p className="stat-value">{fmtNumber(o.validShowers)}</p>
          <p className="caption">{o.microFlows ? `+ ${fmtNumber(o.microFlows)} micro-écoulements` : 'douches valides'}</p>
        </div>
        <div className="card kpi">
          <p className="label">Volume moyen / douche</p>
          <p className="stat-value">{o.avgLiters === null ? '—' : fmtNumber(o.avgLiters, 1)}<small>L</small></p>
          <p className="caption">
            {vsRef === null ? `référence ${o.refLiters} L` : `${vsRef <= 0 ? '−' : '+'}${fmtNumber(Math.abs(vsRef) * 100)} % vs ${o.refLiters} L`}
          </p>
        </div>
        <div className="card kpi">
          <p className="label">Eau économisée</p>
          <p className="stat-value">{fmtNumber(o.savedLiters)}<small>L</small></p>
          <p className="caption">vs douches de {o.refLiters} L</p>
        </div>
        <div className="card kpi">
          <p className="label">Énergie économisée</p>
          <p className="stat-value">{fmtNumber(o.savedKwh, o.savedKwh < 10 ? 1 : 0)}<small>kWh</small></p>
          <p className="caption">eau chaude non produite</p>
        </div>
      </section>

      <section className="grid grid-2 section" style={{ marginTop: 16 }}>
        <div className="card card-brand">
          <p className="label">Économies cumulées</p>
          <p className="stat-value" style={{ fontSize: '2.25rem' }}>{fmtEur(o.savedEur)}</p>
          <p className="secondary">eau + énergie, aux tarifs de l’établissement</p>
        </div>
        <div className="card">
          <p className="label">Projection sur 12 mois</p>
          <p className="stat-value">{fmtEur(o.yearly.eur)}</p>
          <div className="meta-row">
            <span><strong>{fmtLiters(o.yearly.liters)}</strong> d’eau</span>
            <span><strong>{fmtKwh(o.yearly.kwh)}</strong></span>
          </div>
          <p className="caption" style={{ marginTop: 8 }}>
            Au rythme observé sur {fmtNumber(Math.max(1, Math.round(o.periodDays)))} jour{o.periodDays >= 1.5 ? 's' : ''}.
          </p>
        </div>
      </section>

      <section className="card section" style={{ marginTop: 16 }}>
        <div className="page-header-row" style={{ marginBottom: 12 }}>
          <h2 className="title-2">Tendance</h2>
          <span className="caption">30 derniers jours</span>
        </div>
        <BarChart
          data={o.daily.map((d) => ({ label: d.date.slice(8), title: fmtDate(new Date(`${d.date}T12:00:00Z`)), value: d.avgLiters }))}
          unit="L"
          caption="Volume moyen par douche et par jour, en litres. La ligne pointillée marque la douche de référence."
          reference={{ value: o.refLiters, label: `Référence ${o.refLiters} L` }}
          labelEvery={5}
        />
      </section>

      <section className="grid grid-3 section" style={{ marginTop: 16 }}>
        <div className="card">
          <p className="label">Objectif tenu</p>
          <p className="stat-value">{o.underTargetRate === null ? '—' : `${fmtNumber(o.underTargetRate * 100)} %`}</p>
          <p className="caption">des douches sous l’objectif du boîtier</p>
        </div>
        <div className="card">
          <p className="label">Durée moyenne</p>
          <p className="stat-value">{o.avgDurationSec === null ? '—' : fmtDuration(o.avgDurationSec)}</p>
          <p className="caption">eau ouverte, pauses exclues</p>
        </div>
        <div className="card">
          <p className="label">Eau consommée</p>
          <p className="stat-value">{fmtNumber(o.totalWaterLiters)}<small>L</small></p>
          <p className="caption">
            {o.anomalies ? (
              <Link href={`/b2b/rooms${q ? `?${q}` : ''}`} style={{ color: 'var(--blue)' }}>
                {o.anomalies} anomalie{o.anomalies > 1 ? 's' : ''} capteur à vérifier
              </Link>
            ) : (
              'micro-écoulements compris'
            )}
          </p>
        </div>
      </section>

      <section className="toolbar section" style={{ marginTop: 24 }}>
        <span className="label">Chiffres quotidiens :</span>
        <a className="btn btn-sm" href={`/api/b2b/daily?${q}`} download>
          CSV
        </a>
        <a className="btn btn-sm" href={`/api/b2b/daily?${q ? `${q}&` : ''}format=excel`} download>
          Excel
        </a>
      </section>
    </>
  );
}
