// Espace public (CDC §5.2 A) : vitrine, guide d'installation, informations légales.
// Pages statiques ; seule la suppression de compte (/legal) passe par une Server Action.

import './public.css';
import Link from 'next/link';
import type { ReactNode } from 'react';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="topbar public-topbar">
        <Link className="brand" href="/">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo-mark.png" alt="" width={22} height={26} />
          Water Mirror
        </Link>
        <nav className="public-nav" aria-label="Navigation principale">
          <Link href="/#fonctionnement">Fonctionnement</Link>
          <Link href="/#calculateur">Calculateur</Link>
          <Link href="/install">Installation</Link>
        </nav>
        <div className="public-actions">
          <Link className="btn btn-sm btn-plain" href="/login">
            Se connecter
          </Link>
          <Link className="btn btn-sm btn-brand public-cta" href="/register?next=/app/device/pair">
            Activer un boîtier
          </Link>
        </div>
      </header>
      <main id="contenu" className="public-main">
        {children}
      </main>
      <footer className="public-footer">
        <div className="public-footer-inner">
          <p className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/logo-mark.png" alt="" width={18} height={21} />
            Water Mirror
          </p>
          <nav aria-label="Liens du pied de page">
            <Link href="/install">Guide d’installation</Link>
            <Link href="/legal">Mentions légales et confidentialité</Link>
            <Link href="/legal#suppression">Supprimer mes données</Link>
            <Link href="/login">Connexion</Link>
          </nav>
          <p className="caption">Projet pilote — on ne réduit que ce qu’on voit.</p>
        </div>
      </footer>
    </>
  );
}
