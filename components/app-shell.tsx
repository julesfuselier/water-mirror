// Gabarit commun des espaces connectés : barre du haut (bureau), barre d'onglets (mobile), contenu.
// Chaque espace (utilisateur, B2B, admin) passe ses propres liens.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { signOut } from '@/app/(auth)/actions';
import { A11yPanel } from './a11y-panel';
import { TabBar, TopNav, type NavLink } from './nav-links';

export const USER_LINKS: NavLink[] = [
  { href: '/app/dashboard', label: 'Accueil', icon: 'home' },
  { href: '/app/companion', label: 'Compagnon', icon: 'drop' },
  { href: '/app/family', label: 'Famille', icon: 'people' },
  { href: '/app/impact', label: 'Impact', icon: 'globe' },
  { href: '/app/device', label: 'Boîtier', icon: 'device' },
];

export const B2B_LINKS: NavLink[] = [
  { href: '/b2b/overview', label: 'Vue d’ensemble', icon: 'home' },
  { href: '/b2b/rooms', label: 'Chambres', icon: 'device' },
];

export const ADMIN_LINKS: NavLink[] = [
  { href: '/admin/fleet', label: 'Flotte', icon: 'device' },
  { href: '/admin/accounts', label: 'Comptes', icon: 'people' },
  { href: '/admin/export', label: 'Export', icon: 'share' },
];

export function AppShell({ links, home, userName, children }: { links: NavLink[]; home: string; userName?: string; children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <Link className="brand" href={home}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/img/logo-mark.png" alt="" width={22} height={26} />
          Water Mirror
        </Link>
        <TopNav links={links} />
        <A11yPanel />
        {userName ? (
          <form action={signOut}>
            <button className="profile-chip" type="submit" title="Se déconnecter">
              {userName} · Déconnexion
            </button>
          </form>
        ) : null}
      </header>
      <main id="contenu" className="page">
        {children}
      </main>
      <TabBar links={links} />
    </>
  );
}
