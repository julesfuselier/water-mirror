// Bilan instantané d'une chambre d'hôtel (CDC §5.2 C), ouvert par le QR code du boîtier.
// Public, sans compte, sans historique : seule la douche terminée il y a moins de 30 minutes est montrée.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Gauge } from '@/components/pro/charts';
import { Icon } from '@/components/icon';
import { fmtDuration, fmtNumber, fmtRelative } from '@/lib/format';
import { getDb } from '@/lib/server/db';
import { GUEST_WINDOW_MIN, guestView } from '@/lib/server/guest';
import '@/components/pro/pro.css';
import './guest.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Ma douche', robots: { index: false, follow: false } };

export default async function GuestPage({ params }: { params: Promise<{ deviceId: string }> }) {
  const { deviceId } = await params;
  const id = deviceId.toUpperCase();
  if (!/^WM-[0-9]{2}$/.test(id)) notFound();
  const now = new Date();
  const v = await guestView(getDb(), id, now);
  if (!v) notFound();

  return (
    <main id="contenu" className="guest">
      {!v.last ? <meta httpEquiv="refresh" content="20" /> : null}
      <header className="guest-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/logo-mark.png" alt="" width={22} height={26} />
        <span>Water Mirror</span>
        {v.siteName ? <span className="guest-site">{v.siteName}</span> : null}
      </header>

      {v.last ? (
        <section className="guest-card guest-hero" aria-labelledby="last-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="guest-goutti" src="/img/goutti.webp" alt="" width={84} height={84} />
          <h1 id="last-title" className="guest-kicker">Ta douche · {fmtRelative(v.last.endedAt, now)}</h1>
          <p className="hero-value">
            {fmtNumber(v.last.volumeLiters, v.last.volumeLiters < 10 ? 1 : 0)}
            <small>L</small>
          </p>
          <p className="guest-duration">en {fmtDuration(v.last.durationSec)}</p>
          {v.last.success ? (
            <p className="guest-badge guest-badge-ok">
              <Icon name="trophy" size={18} /> Défi relevé : moins de {fmtNumber(v.last.targetLiters)} L
            </p>
          ) : (
            <p className="guest-badge">
              <Icon name="target" size={18} /> Objectif du défi : {fmtNumber(v.last.targetLiters)} L. Presque !
            </p>
          )}
          {v.last.savedLiters > 0 ? (
            <p className="guest-note">
              Soit <strong>{fmtNumber(v.last.savedLiters)} L de moins</strong> qu’une douche moyenne de {v.refLiters} L.
            </p>
          ) : null}
        </section>
      ) : (
        <section className="guest-card guest-empty" aria-labelledby="empty-title">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="guest-goutti" src="/img/goutti.webp" alt="" width={96} height={96} />
          <h1 id="empty-title" className="title-2">Pas encore de douche</h1>
          <p className="secondary">
            Après ta douche, ton bilan s’affiche ici pendant {GUEST_WINDOW_MIN} minutes. Cette page se met à jour toute seule.
          </p>
        </section>
      )}

      {v.site ? (
        <section className="guest-card" aria-labelledby="site-title">
          <h2 id="site-title" className="guest-kicker">Le défi de l’établissement</h2>
          <Gauge
            value={Math.max(0, v.site.savingRate ?? 0)}
            label="d’eau économisée"
            sub={`par rapport à des douches de ${v.refLiters} L`}
          />
          <p className="guest-total">
            <strong className="num">{fmtNumber(Math.max(0, v.site.savedLiters))} L</strong> économisés ensemble
            <span className="secondary"> sur {fmtNumber(v.site.showers)} douche{v.site.showers > 1 ? 's' : ''}</span>
          </p>
        </section>
      ) : null}

      <footer className="guest-foot caption">
        Aucune donnée personnelle : pas de compte, pas d’historique. Le bilan disparaît {GUEST_WINDOW_MIN} minutes après la douche.
      </footer>
    </main>
  );
}
