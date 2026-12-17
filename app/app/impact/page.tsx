import { Icon, type IconName } from '@/components/icon';
import { projectYearly } from '@/lib/domain/savings';
import { equivalences, treeLevel, TREE_THRESHOLDS } from '@/lib/domain/insights';
import { fmtDate, fmtEur, fmtKwh, fmtLiters, fmtNumber } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { loadHousehold } from '@/lib/server/household';
import { loadSettings } from '@/lib/server/settings';
import { showers, summarize, type ShowerRow } from '@/lib/server/stats';
import { Meter, NoHome } from '../_components/ui';
import './impact.css';

export const metadata = { title: 'Impact' };

const DAY = 86_400_000;
const MIN_DAYS_FOR_PROJECTION = 7;

function totals(rows: ShowerRow[], now: Date) {
  const s = summarize(rows);
  const first = rows.at(-1)?.ended_at ?? null; // rows are most recent first
  const days = first ? (now.getTime() - first.getTime()) / DAY : 0;
  const canProject = days >= MIN_DAYS_FOR_PROJECTION;
  return {
    ...s,
    first,
    days,
    yearly: canProject
      ? { liters: projectYearly(s.savedLiters, days), kwh: projectYearly(s.savedKwh, days), eur: projectYearly(s.savedEur, days) }
      : null,
  };
}

const signed = (v: number, f: (n: number) => string) => (v < 0 ? `−${f(-v)}` : f(v));

export default async function ImpactPage() {
  const account = await requireAccount(undefined, '/app/impact');
  const db = getDb();
  const home = await loadHousehold(db, account);
  if (!home) return <NoHome title="Impact" />;

  const settings = await loadSettings(db);
  const now = new Date();
  const all = await showers(db, { siteId: home.siteId }, { limit: 20000 });
  const myIds = new Set(home.mine.map((p) => p.profile_id));
  const house = totals(all, now);
  const me = totals(all.filter((r) => r.profile_id && myIds.has(r.profile_id)), now);
  const eq = equivalences(house.savedLiters, house.savedKwh);
  const tree = treeLevel(house.savedLiters);

  const EQ: { icon: IconName; value: number; digits: number; label: string }[] = [
    { icon: 'bottle', value: eq.bottles, digits: 0, label: 'bouteilles d’eau de 1,5 L' },
    { icon: 'pool', value: eq.baths, digits: 1, label: 'bains d’environ 150 L' },
    { icon: 'bulb', value: eq.phoneCharges, digits: 0, label: 'recharges de smartphone (~12 Wh)' },
    { icon: 'sprout', value: eq.ledHours, digits: 0, label: 'heures d’ampoule LED de 10 W' },
  ];

  const rows: { label: string; house: string; me: string }[] = [
    { label: 'Litres préservés', house: signed(house.savedLiters, (v) => fmtLiters(v)), me: signed(me.savedLiters, (v) => fmtLiters(v)) },
    { label: 'Énergie évitée', house: signed(house.savedKwh, fmtKwh), me: signed(me.savedKwh, fmtKwh) },
    { label: 'Euros économisés', house: signed(house.savedEur, fmtEur), me: signed(me.savedEur, fmtEur) },
    { label: 'Douches mesurées', house: fmtNumber(house.count), me: fmtNumber(me.count) },
    {
      label: 'Litres sur 12 mois, à ce rythme',
      house: house.yearly ? signed(house.yearly.liters, (v) => fmtLiters(v)) : '—',
      me: me.yearly ? signed(me.yearly.liters, (v) => fmtLiters(v)) : '—',
    },
    {
      label: 'Euros sur 12 mois, à ce rythme',
      house: house.yearly ? signed(house.yearly.eur, fmtEur) : '—',
      me: me.yearly ? signed(me.yearly.eur, fmtEur) : '—',
    },
  ];

  return (
    <div className="stack impact">
      <header className="page-header">
        <h1 className="title-1">Impact</h1>
        <p>
          {house.first
            ? `Bilan du foyer depuis la première douche mesurée, le ${fmtDate(house.first)}, par rapport à des douches de référence de ${fmtNumber(settings.ref_volume_l)} L.`
            : 'Le bilan du foyer apparaîtra dès la première douche mesurée.'}
        </p>
      </header>

      <section className="card card-brand impact-hero" aria-labelledby="saved-title">
        <h2 className="label" id="saved-title">
          Litres préservés par le foyer
        </h2>
        <p className="hero-value num">
          {signed(house.savedLiters, (v) => fmtNumber(v))}
          <small>L</small>
        </p>
        <p className="impact-sub">
          <strong>{signed(house.savedKwh, fmtKwh)}</strong> d’énergie de chauffage évitée · <strong>{signed(house.savedEur, fmtEur)}</strong> économisés
        </p>
        <p className="impact-proj">
          {house.yearly
            ? `Projection sur 12 mois à ce rythme : ${signed(house.yearly.liters, (v) => fmtLiters(v))}, ${signed(house.yearly.kwh, fmtKwh)}, ${signed(house.yearly.eur, fmtEur)}.`
            : `Projection sur 12 mois disponible après ${MIN_DAYS_FOR_PROJECTION} jours de mesures.`}
        </p>
      </section>

      <div className="grid impact-grid">
        <section className="card" aria-labelledby="split-title">
          <h2 className="headline section-title" id="split-title">
            Le foyer et moi
          </h2>
          <table className="split">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Indicateur</span>
                </th>
                <th scope="col">Foyer</th>
                <th scope="col">Moi</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td className="num">{r.house}</td>
                  <td className="num">{r.me}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {house.savedLiters > 0 && me.count ? (
            <p className="caption split-note">
              Ta part : {fmtNumber(Math.max(0, Math.min(100, (me.savedLiters / house.savedLiters) * 100)))} % des litres préservés par le foyer.
            </p>
          ) : null}
          <p className="caption split-note">Un chiffre précédé de « − » signifie plus d’eau ou d’énergie qu’une douche de référence.</p>
        </section>

        <section className="card tree" aria-labelledby="tree-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/img/arbre_lvl${tree.level}.png`} alt={`Arbre du foyer, niveau ${tree.level} sur 5`} width={140} height={140} />
          <div className="grow">
            <div className="card-header tree-head">
              <h2 className="headline" id="tree-title">
                L’arbre du foyer
              </h2>
              <span className="badge badge-brand">Niveau {tree.level}/5</span>
            </div>
            <Meter value={tree.progress * 100} max={100} label={`Progression vers le niveau ${Math.min(5, tree.level + 1)}`} done={tree.next === null} />
            <p className="caption tree-goal">
              {tree.next === null
                ? 'Niveau maximal atteint. Bravo à tout le foyer !'
                : `Encore ${fmtLiters(tree.remaining)} préservés pour le niveau ${tree.level + 1} (palier à ${fmtLiters(tree.next)}).`}
            </p>
            <p className="caption">Paliers : {TREE_THRESHOLDS.slice(1).map((t) => fmtLiters(t)).join(' · ')}</p>
          </div>
        </section>
      </div>

      <section className="section" aria-labelledby="eq-title">
        <h2 className="title-2 section-title" id="eq-title">
          Concrètement
        </h2>
        <div className="grid grid-2x2 grid-4">
          {EQ.map((e) => (
            <div key={e.label} className="card equivalent">
              <span className="equivalent-icon" aria-hidden="true">
                <Icon name={e.icon} />
              </span>
              <div>
                <p className="stat-value equivalent-value">≈ {fmtNumber(e.value, e.value < 10 ? e.digits : 0)}</p>
                <p className="label">{e.label}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="caption eq-note">Ordres de grandeur arrondis, calculés à partir des litres et kWh préservés par le foyer.</p>
      </section>
    </div>
  );
}
