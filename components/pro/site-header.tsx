// En-tête des pages B2B : établissement affiché et, pour l'équipe (ADMIN), choix du site.

import type { ReactNode } from 'react';
import type { SiteRow } from '@/lib/server/b2b';

export const SITE_TYPE_LABEL: Record<string, string> = {
  HOTEL: 'Hôtel',
  AUBERGE: 'Auberge',
  INTERNAT: 'Internat',
  FOYER: 'Foyer',
};

export function SiteHeader({ site, sites, path, title, children }: { site: SiteRow; sites?: SiteRow[]; path: string; title?: string; children?: ReactNode }) {
  return (
    <header className="page-header page-header-row">
      <div>
        <p className="eyebrow">
          {SITE_TYPE_LABEL[site.type] ?? site.type}
          {site.city ? ` · ${site.city}` : ''}
        </p>
        <h1 className="title-1">{title ?? site.name}</h1>
        {title ? <p>{site.name}</p> : null}
      </div>
      <div className="toolbar">
        {sites ? (
          <form className="site-switch" action={path} method="get">
            <label className="sr-only" htmlFor="site">Établissement</label>
            <select className="select" id="site" name="site" defaultValue={site.site_id}>
              {sites.map((s) => (
                <option key={s.site_id} value={s.site_id}>
                  {s.name} ({SITE_TYPE_LABEL[s.type] ?? s.type})
                </option>
              ))}
            </select>
            <button className="btn btn-sm" type="submit">Afficher</button>
          </form>
        ) : null}
        {children}
      </div>
    </header>
  );
}

export function NoSite({ admin }: { admin: boolean }) {
  return (
    <section className="card empty-state">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/img/goutti.webp" alt="" />
      <h1 className="title-2">Aucun établissement rattaché</h1>
      <p className="secondary">
        {admin
          ? 'Crée un site partenaire dans « Comptes », puis rattaches-y ses boîtiers.'
          : 'Ton compte n’est pas encore rattaché à un établissement. Contacte l’équipe Water Mirror.'}
      </p>
    </section>
  );
}
