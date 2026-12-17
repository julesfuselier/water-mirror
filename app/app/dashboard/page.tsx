import Link from 'next/link';
import { Icon } from '@/components/icon';
import { avatarMood, companionMessage } from '@/lib/domain/gamification';
import { didYouKnow, periodSeries } from '@/lib/domain/insights';
import { fmtDateTime, fmtDuration, fmtEur, fmtKwh, fmtNumber, fmtRelative } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { loadHousehold } from '@/lib/server/household';
import { loadSettings } from '@/lib/server/settings';
import { showers } from '@/lib/server/stats';
import { DidYouKnow, EvolutionChart } from '../_components/evolution-chart';
import { Mascot, NoHome, TargetGauge, param, type SearchParams } from '../_components/ui';
import './dashboard.css';

export const metadata = { title: 'Accueil' };

const DAY = 86_400_000;

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(undefined, '/app/dashboard');
  const db = getDb();
  const home = await loadHousehold(db, account);
  if (!home) return <NoHome title={`Bonjour ${account.display_name}`} />;

  const settings = await loadSettings(db);
  const me = home.mine[0] ?? null;
  const myIds = home.mine.map((p) => p.profile_id);
  const scope = myIds.length ? { profileIds: myIds } : { siteId: home.siteId };
  const rows = await showers(db, scope, { limit: 5000 });
  const target = me?.effective_target ?? home.devices[0]?.default_target_liters ?? settings.default_target_liters;
  const now = new Date();
  const last = rows[0] ?? null;
  const week = rows.filter((r) => now.getTime() - r.ended_at.getTime() < 7 * DAY);
  const weekAvg = week.length ? week.reduce((a, r) => a + r.volume_liters, 0) / week.length : null;
  const previousWeek = week.slice(1);
  const prevAvg = previousWeek.length ? previousWeek.reduce((a, r) => a + r.volume_liters, 0) / previousWeek.length : null;
  const mood = avatarMood(rows.map((r) => r.volume_liters), target);
  const series = {
    day: periodSeries(rows, 'day', now),
    week: periodSeries(rows, 'week', now),
    month: periodSeries(rows, 'month', now),
  };
  const facts = didYouKnow(settings);
  const dayOfYear = Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 1)) / DAY);
  const welcome = param(sp, 'welcome') === '1';
  const hour = Number(now.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }));
  const device = home.devices.find((d) => d.device_id === me?.device_id) ?? home.devices[0];

  return (
    <div className="stack dashboard">
      <header className="page-header">
        <h1 className="title-1">
          {hour >= 18 || hour < 5 ? 'Bonsoir' : 'Bonjour'}, {account.display_name}
        </h1>
        <p>{myIds.length ? 'Tes douches, tes économies, ta progression.' : `Les douches du foyer « ${home.siteName} ».`}</p>
      </header>

      {welcome ? (
        <section className="card card-brand welcome" aria-labelledby="welcome-title">
          <div>
            <h2 className="title-2" id="welcome-title">Bienvenue dans ton espace</h2>
            <p className="secondary">
              Le boîtier {device?.device_id} est relié.
              {me?.slot ? ` Sous la douche, choisis le bouton ${me.slot} (« ${me.short_name} ») avant d’ouvrir l’eau : tes douches arriveront ici.` : ''}
            </p>
            <div className="welcome-actions">
              <Link className="btn btn-sm welcome-btn" href="/app/family">
                Ajouter ma famille
              </Link>
              <Link className="btn btn-sm btn-plain welcome-link" href="/app/companion">
                Découvrir Goutti <Icon name="arrow" />
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {last ? (
        <section className="card hero-card" aria-labelledby="last-title">
          <div>
            <h2 className="label" id="last-title">
              Dernière douche · <time dateTime={last.ended_at.toISOString()} title={fmtDateTime(last.ended_at)}>{fmtRelative(last.ended_at, now)}</time>
            </h2>
            <p className="hero-value">
              {fmtNumber(last.volume_liters, 1)}
              <small>L</small>
            </p>
            <div className="meta-row">
              <span>
                <strong>{fmtDuration(last.duration_active_sec)}</strong> d’eau
              </span>
              {last.avg_temp_c !== null ? (
                <span>
                  <strong>{fmtNumber(last.avg_temp_c, 1)} °C</strong> en moyenne
                </span>
              ) : null}
              <span>
                <strong>{fmtEur(last.cost_eur)}</strong> · <strong>{fmtKwh(last.energy_kwh)}</strong>
              </span>
            </div>
            <p className={`versus ${last.saved_liters >= 0 ? 'is-good' : 'is-bad'}`}>
              {last.saved_liters >= 0 ? <Icon name="check" size={16} /> : <span aria-hidden="true">▲</span>}
              {last.saved_liters >= 0
                ? `${fmtNumber(last.saved_liters)} L, ${fmtEur(last.saved_eur)} et ${fmtKwh(last.saved_kwh)} de moins qu’une douche de référence (${fmtNumber(settings.ref_volume_l)} L)`
                : `${fmtNumber(-last.saved_liters)} L de plus qu’une douche de référence (${fmtNumber(settings.ref_volume_l)} L)`}
            </p>
          </div>
          <Link className="mascot-zone" href="/app/companion" aria-label="Voir Goutti, ton compagnon">
            <span className="bubble">{companionMessage(last.volume_liters, last.target_liters ?? target, prevAvg)}</span>
            <Mascot mood={mood} crowned={(me?.streak_count ?? 0) >= 7} height={130} />
          </Link>
        </section>
      ) : (
        <section className="card empty-state" aria-labelledby="empty-title">
          <Mascot mood={null} height={110} />
          <h2 className="title-2" id="empty-title">Pas encore de douche</h2>
          <p className="secondary">
            {me?.slot
              ? `Sous la douche, appuie sur le bouton ${me.slot} (« ${me.short_name} ») avant d’ouvrir l’eau. Ta première douche apparaîtra ici quelques secondes après la fin.`
              : 'La première douche apparaîtra ici quelques secondes après la fin.'}
          </p>
        </section>
      )}

      <section className="grid grid-2x2 grid-4" aria-label="Chiffres clés">
        <div className="card">
          <p className="label">Douches</p>
          <p className="stat-value">{fmtNumber(rows.length)}</p>
        </div>
        <div className="card">
          <p className="label">Moyenne</p>
          <p className="stat-value">
            {rows.length ? fmtNumber(rows.reduce((a, r) => a + r.volume_liters, 0) / rows.length) : '—'}
            <small>L</small>
          </p>
        </div>
        <div className="card">
          <p className="label">Économisé</p>
          <p className="stat-value">{fmtEur(rows.reduce((a, r) => a + r.saved_eur, 0))}</p>
        </div>
        <div className="card">
          <p className="label">Série</p>
          <p className="stat-value">
            {me?.streak_count ?? 0}
            <small>{(me?.streak_count ?? 0) > 1 ? 'douches' : 'douche'}</small>
          </p>
        </div>
      </section>

      {rows.length ? (
        <div className="grid dash-grid">
          <section className="card">
            <EvolutionChart series={series} target={target} />
          </section>
          <section className="card gauge-card" aria-labelledby="gauge-title">
            <h2 className="headline" id="gauge-title">Objectif éco</h2>
            <TargetGauge avg={weekAvg} target={target} reference={settings.ref_volume_l} />
            <p className="caption gauge-note">
              {week.length} douche{week.length > 1 ? 's' : ''} ces 7 derniers jours ·{' '}
              <Link href="/app/family" className="link">
                changer l’objectif
              </Link>
            </p>
          </section>
        </div>
      ) : null}

      <DidYouKnow facts={facts} start={dayOfYear} />
    </div>
  );
}
