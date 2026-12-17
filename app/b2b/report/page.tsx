// Bilan RSE imprimable (CDC §5.2 D) : une page A4 de synthèse, à imprimer ou enregistrer en PDF.

import Link from 'next/link';
import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { NoSite, SITE_TYPE_LABEL } from '@/components/pro/site-header';
import { fmtDate, fmtDuration, fmtEur, fmtKwh, fmtLiters, fmtNumber } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { proSite, roomsView, siteOverview } from '@/lib/server/b2b';
import { getDb } from '@/lib/server/db';
import { loadSettings } from '@/lib/server/settings';
import { PrintButton } from './print-button';
import './report.css';

export const metadata = { title: 'Bilan RSE' };

export default async function ReportPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(['MANAGER', 'ADMIN'], '/b2b/report');
  const db = getDb();
  const site = await proSite(db, account, param(sp, 'site'));
  if (!site) return <NoSite admin={account.role === 'ADMIN'} />;
  const now = new Date();
  const [o, rooms, settings, [prices]] = await Promise.all([
    siteOverview(db, site.site_id, now),
    roomsView(db, site.site_id, now, 3650),
    loadSettings(db),
    db.query<{ w: string | null; e: string | null }>('select price_water_eur_per_l as w, price_energy_eur_per_kwh as e from sites where site_id = $1', [site.site_id]),
  ]);
  const q = account.role === 'ADMIN' ? `?site=${site.site_id}` : '';
  const water = Number(prices?.w ?? settings.price_water_eur_per_l);
  const energy = Number(prices?.e ?? settings.price_energy_eur_per_kwh);

  return (
    <>
      <div className="report-actions toolbar no-print">
        <Link className="btn btn-sm" href={`/b2b/overview${q}`}>← Vue d’ensemble</Link>
        <PrintButton />
        <a className="btn btn-sm" href={`/api/b2b/daily${q}`} download>CSV quotidien</a>
        <a className="btn btn-sm" href={`/api/b2b/daily${q ? `${q}&` : '?'}format=excel`} download>Excel</a>
      </div>

      <article className="report">
        <header className="report-head">
          <div>
            <p className="eyebrow">Bilan RSE · {SITE_TYPE_LABEL[site.type] ?? site.type}{site.city ? ` · ${site.city}` : ''}</p>
            <h1 className="title-1">{site.name}</h1>
            <p className="secondary">
              {o.firstAt && o.lastAt ? `Période du ${fmtDate(o.firstAt)} au ${fmtDate(o.lastAt)}` : 'Aucune donnée sur la période'} · édité le{' '}
              {now.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo-mark.png" alt="Water Mirror" width={34} height={40} />
        </header>

        <section>
          <h2>Synthèse</h2>
          <div className="report-kpis">
            <div><span className="label">Douches mesurées</span><strong>{fmtNumber(o.validShowers)}</strong><span className="caption">sur {o.devices} boîtier{o.devices > 1 ? 's' : ''}</span></div>
            <div><span className="label">Volume moyen</span><strong>{o.avgLiters === null ? '—' : fmtLiters(o.avgLiters, 1)}</strong><span className="caption">référence {o.refLiters} L</span></div>
            <div><span className="label">Durée moyenne</span><strong>{o.avgDurationSec === null ? '—' : fmtDuration(o.avgDurationSec)}</strong><span className="caption">eau ouverte</span></div>
            <div><span className="label">Eau économisée</span><strong>{fmtLiters(o.savedLiters)}</strong><span className="caption">≈ {fmtNumber(Math.max(0, o.savedLiters) / o.refLiters)} douches de référence</span></div>
            <div><span className="label">Énergie économisée</span><strong>{fmtKwh(o.savedKwh)}</strong><span className="caption">chauffe de l’eau évitée</span></div>
            <div><span className="label">Économies</span><strong>{fmtEur(o.savedEur)}</strong><span className="caption">eau + énergie</span></div>
          </div>
        </section>

        <section>
          <h2>Projection sur 12 mois</h2>
          <p>
            Au rythme observé ({fmtNumber(Math.max(1, Math.round(o.periodDays)))} jours), l’établissement économiserait{' '}
            <strong>{fmtLiters(o.yearly.liters)}</strong> d’eau, <strong>{fmtKwh(o.yearly.kwh)}</strong> et <strong>{fmtEur(o.yearly.eur)}</strong> par an.
          </p>
        </section>

        {rooms.rooms.length ? (
          <section>
            <h2>Détail par {site.type === 'INTERNAT' ? 'chambre' : 'boîtier'}</h2>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th scope="col">Chambre</th>
                    <th scope="col">Étage</th>
                    <th scope="col" className="n">Douches</th>
                    <th scope="col" className="n">Moyenne</th>
                    <th scope="col" className="n">Eau consommée</th>
                  </tr>
                </thead>
                <tbody>
                  {rooms.rooms.map((r) => (
                    <tr key={r.deviceId}>
                      <th scope="row">{r.label ?? r.deviceId}</th>
                      <td>{r.floor ?? '—'}</td>
                      <td className="n">{r.showers}</td>
                      <td className="n">{r.avgLiters === null ? '—' : fmtLiters(r.avgLiters, 1)}</td>
                      <td className="n">{fmtLiters(r.waterLiters)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section className="report-method">
          <h2>Méthode</h2>
          <p>
            Mesures relevées douche par douche par les boîtiers Water Mirror (débitmètre et sonde de température). Économies calculées par
            rapport à une douche de référence de {settings.ref_volume_l} L à {settings.ref_temp_c} °C, eau froide à {settings.cold_water_temp_c} °C.
          </p>
          <p>
            Énergie = volume × {String(settings.water_heat_kwh_per_l_c).replace('.', ',')} kWh/L/°C × (température − {settings.cold_water_temp_c} °C).
            Tarifs : {fmtNumber(water * 1000, 2)} € le m³ d’eau, {fmtNumber(energy, 3)} € le kWh.
          </p>
          <p>
            Les micro-écoulements (moins de {settings.min_valid_duration_sec} s ou {settings.min_valid_volume_l} L) et les mesures aberrantes sont
            exclus des moyennes et des économies. Projection annuelle = économies observées ÷ nombre de jours × 365.
          </p>
        </section>
      </article>
    </>
  );
}
