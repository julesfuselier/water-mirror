// Espace résident d'internat (CDC §4.2) : pseudo + PIN, puis ses propres chiffres.

import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { fmtDuration, fmtEur, fmtLiters, fmtNumber, fmtRelative } from '@/lib/format';
import { getDb } from '@/lib/server/db';
import { internatDevice, readResidentSession, RESIDENT_COOKIE, residentView } from '@/lib/server/resident';
import { residentLoginAction, residentLogoutAction } from './actions';
import './resident.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Mon suivi', robots: { index: false, follow: false } };

export default async function ResidentPage({ params, searchParams }: { params: Promise<{ deviceId: string }>; searchParams: SearchParams }) {
  const { deviceId } = await params;
  const sp = await searchParams;
  const id = deviceId.toUpperCase();
  if (!/^WM-[0-9]{2}$/.test(id)) notFound();
  const db = getDb();
  const device = await internatDevice(db, id);
  if (!device) notFound();

  const session = readResidentSession((await cookies()).get(RESIDENT_COOKIE)?.value);
  const view = session && session.deviceId === id ? await residentView(db, session) : null;
  const room = device.label ?? device.device_id;

  if (!view) {
    const error = param(sp, 'error');
    return (
      <main id="contenu" className="auth-page">
        <section className="card auth-card">
          <header>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/goutti.webp" alt="" width={72} height={72} style={{ width: 72, height: 'auto' }} />
            <h1 className="title-2">{room}</h1>
            <p className="secondary">{device.site_name ? `${device.site_name} · ` : ''}Connecte-toi avec ton pseudo et ton code PIN.</p>
          </header>
          <form className="form" action={residentLoginAction}>
            <input type="hidden" name="device" value={id} />
            <label className="field">
              <span>Pseudo</span>
              <input className="input" name="pseudo" required maxLength={40} autoComplete="username" autoCapitalize="none" defaultValue={param(sp, 'pseudo')} />
            </label>
            <label className="field">
              <span>Code PIN (4 chiffres)</span>
              <input
                className="input input-code"
                name="pin"
                type="password"
                required
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                autoComplete="current-password"
                aria-describedby={error ? 'resident-error' : undefined}
              />
            </label>
            {error ? <p id="resident-error" className="form-error" role="alert">{error}</p> : null}
            <button className="btn btn-brand btn-block" type="submit">Voir mes douches</button>
          </form>
          <p className="form-note">Pas encore de code ? Demande-le à ton établissement.</p>
        </section>
      </main>
    );
  }

  const { profile, level, last, total, week } = view;
  return (
    <main id="contenu" className="resident">
      <header className="resident-head">
        <div>
          <p className="caption">{room}{device.site_name ? ` · ${device.site_name}` : ''}</p>
          <h1 className="title-1">Salut {profile.displayName}</h1>
        </div>
        <form action={residentLogoutAction}>
          <input type="hidden" name="device" value={id} />
          <button className="btn btn-sm" type="submit">Déconnexion</button>
        </form>
      </header>

      <section className="card card-brand resident-last">
        <p className="label">Dernière douche</p>
        {last ? (
          <>
            <p className="hero-value">{fmtNumber(last.volume_liters)}<small>L</small></p>
            <div className="meta-row">
              <span><strong>{fmtDuration(last.duration_active_sec)}</strong></span>
              <span>{fmtRelative(last.ended_at)}</span>
              <span>{last.volume_liters <= profile.targetLiters ? '✓ objectif tenu' : `objectif ${fmtNumber(profile.targetLiters)} L`}</span>
            </div>
          </>
        ) : (
          <p className="title-2" style={{ marginTop: 8 }}>Pas encore de douche enregistrée. Choisis ton profil sur le boîtier avant d’ouvrir l’eau !</p>
        )}
      </section>

      <section className="grid grid-2x2 grid-4">
        <div className="card">
          <p className="label">Série</p>
          <p className="stat-value">{profile.streak}<small> douche{profile.streak > 1 ? 's' : ''}</small></p>
          <p className="caption">record : {profile.bestStreak}</p>
        </div>
        <div className="card">
          <p className="label">Niveau {level.level}</p>
          <p className="stat-value">{fmtNumber(profile.xp)}<small> XP</small></p>
          <div className="progress" role="progressbar" aria-label="Progression vers le niveau suivant" aria-valuenow={Math.round(level.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${Math.round(level.progress * 100)}%` }} />
          </div>
          <p className="caption">{fmtNumber(level.next - profile.xp)} XP avant le niveau {level.level + 1}</p>
        </div>
        <div className="card">
          <p className="label">Cette semaine</p>
          <p className="stat-value">{week.count}<small> douche{week.count > 1 ? 's' : ''}</small></p>
          <p className="caption">{week.avgLiters === null ? '—' : `${fmtLiters(week.avgLiters, 1)} en moyenne`}</p>
        </div>
        <div className="card">
          <p className="label">Depuis le début</p>
          <p className="stat-value">{fmtNumber(Math.max(0, total.savedLiters))}<small>L</small></p>
          <p className="caption">économisés · {fmtEur(Math.max(0, total.savedEur))} · {total.count} douche{total.count > 1 ? 's' : ''}</p>
        </div>
      </section>
      <p className="caption" style={{ textAlign: 'center' }}>Objectif personnel : {fmtNumber(profile.targetLiters)} L par douche.</p>
    </main>
  );
}
