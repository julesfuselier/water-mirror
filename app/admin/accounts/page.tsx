import Link from 'next/link';
import { headers } from 'next/headers';
import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { Flash } from '@/components/pro/flash';
import { SITE_TYPE_LABEL } from '@/components/pro/site-header';
import { fmtDate, fmtNumber } from '@/lib/format';
import { listAccounts, pendingInvitations, signupLink, sitesSummary } from '@/lib/server/admin';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { attachDeviceAction, createSiteAction, inviteAction, revokeInvitationAction, setRoleAction } from './actions';
import './accounts.css';

export const metadata = { title: 'Comptes et sites' };

const ROLE_LABEL = { ADMIN: 'Équipe (admin)', MANAGER: 'Gestionnaire', MEMBER: 'Particulier' } as const;

export default async function AccountsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(['ADMIN'], '/admin/accounts');
  const db = getDb();
  const [sites, accounts, invitations, devices] = await Promise.all([
    sitesSummary(db, account),
    listAccounts(db, account),
    pendingInvitations(db, account),
    db.query<{ device_id: string; site_id: string | null }>('select device_id, site_id from devices order by device_id'),
  ]);
  const h = await headers();
  const appUrl = process.env.APP_URL ?? `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host') ?? 'localhost'}`;
  const establishments = sites.filter((s) => s.type !== 'FOYER');

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Super-admin</p>
        <h1 className="title-1">Comptes et sites partenaires</h1>
        <p>Créer un établissement, y rattacher ses boîtiers, puis inviter son gestionnaire.</p>
      </header>
      <Flash ok={param(sp, 'ok')} error={param(sp, 'error')} />

      <section className="section" id="sites" aria-labelledby="sites-title" style={{ marginTop: 16 }}>
        <div className="page-header-row section-title">
          <h2 className="title-2" id="sites-title">Sites</h2>
          <span className="caption">{establishments.length} établissement{establishments.length > 1 ? 's' : ''} · {sites.length - establishments.length} foyer{sites.length - establishments.length > 1 ? 's' : ''}</span>
        </div>

        <details className="card disclosure create-site" open={!establishments.length}>
          <summary>Nouveau site partenaire</summary>
          <form action={createSiteAction} className="stack" style={{ gap: 10, marginTop: 12 }}>
            <div className="inline-form">
              <label className="field" style={{ flexBasis: 220 }}>
                <span>Nom</span>
                <input className="input input-sm" name="name" required maxLength={80} placeholder="Hôtel du Lac" />
              </label>
              <label className="field" style={{ flex: '0 1 150px' }}>
                <span>Type</span>
                <select className="select" name="type" defaultValue="HOTEL">
                  <option value="HOTEL">Hôtel</option>
                  <option value="AUBERGE">Auberge</option>
                  <option value="INTERNAT">Internat</option>
                  <option value="FOYER">Foyer</option>
                </select>
              </label>
              <label className="field">
                <span>Ville</span>
                <input className="input input-sm" name="city" maxLength={60} />
              </label>
            </div>
            <div className="inline-form">
              <label className="field">
                <span>Prix de l’eau (€/m³, facultatif)</span>
                <input className="input input-sm" name="price_water_m3" inputMode="decimal" placeholder="4,50" />
              </label>
              <label className="field">
                <span>Prix de l’énergie (€/kWh, facultatif)</span>
                <input className="input input-sm" name="price_energy" inputMode="decimal" placeholder="0,25" />
              </label>
              <button className="btn btn-sm btn-primary" type="submit">Créer le site</button>
            </div>
          </form>
        </details>

        <div className="grid grid-2" style={{ marginTop: 16 }}>
          {sites.map((s) => {
            const others = devices.filter((d) => d.site_id !== s.siteId);
            return (
              <article key={s.siteId} className="card site-card">
                <div className="page-header-row" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <h3 className="title-2" style={{ fontSize: '1.0625rem' }}>{s.name}</h3>
                    <p className="caption">
                      {SITE_TYPE_LABEL[s.type] ?? s.type}
                      {s.city ? ` · ${s.city}` : ''}
                      {s.priceWater !== null ? ` · eau ${fmtNumber(s.priceWater * 1000, 2)} €/m³` : ''}
                      {s.priceEnergy !== null ? ` · ${fmtNumber(s.priceEnergy, 3)} €/kWh` : ''}
                    </p>
                  </div>
                  {s.type !== 'FOYER' ? (
                    <Link className="btn btn-sm btn-plain" href={`/b2b/overview?site=${s.siteId}`}>Tableau B2B →</Link>
                  ) : null}
                </div>
                <div className="site-devices">
                  {s.devices.length ? (
                    s.devices.map((id) => (
                      <form key={id} action={attachDeviceAction} className="device-chip">
                        <input type="hidden" name="device" value={id} />
                        <input type="hidden" name="site" value="" />
                        <span className="num">{id}</span>
                        <button type="submit" aria-label={`Détacher ${id} de ${s.name}`} title="Détacher">×</button>
                      </form>
                    ))
                  ) : (
                    <span className="caption">Aucun boîtier</span>
                  )}
                </div>
                <form action={attachDeviceAction} className="inline-form">
                  <input type="hidden" name="site" value={s.siteId} />
                  <label className="field">
                    <span className="sr-only">Boîtier à rattacher à {s.name}</span>
                    <select className="select" name="device" required defaultValue="">
                      <option value="" disabled>Rattacher un boîtier…</option>
                      {others.map((d) => (
                        <option key={d.device_id} value={d.device_id}>
                          {d.device_id}{d.site_id ? ` (déjà sur ${sites.find((x) => x.siteId === d.site_id)?.name ?? 'un autre site'})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="btn btn-sm" type="submit">Rattacher</button>
                </form>
                <p className="caption">Gestionnaire{s.managers.length > 1 ? 's' : ''} : {s.managers.length ? s.managers.join(', ') : 'aucun'}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section" id="access" aria-labelledby="access-title">
        <h2 className="title-2 section-title" id="access-title">Donner un accès</h2>
        <div className="card stack">
          <form action={inviteAction} className="inline-form">
            <label className="field" style={{ flexBasis: 240 }}>
              <span>E-mail</span>
              <input className="input input-sm" type="email" name="email" required placeholder="direction@hotel.fr" />
            </label>
            <label className="field" style={{ flex: '0 1 170px' }}>
              <span>Rôle</span>
              <select className="select" name="role" defaultValue="MANAGER">
                <option value="MANAGER">Gestionnaire</option>
                <option value="ADMIN">Équipe (admin)</option>
              </select>
            </label>
            <label className="field">
              <span>Établissement</span>
              <select className="select" name="site" defaultValue={establishments[0]?.siteId ?? ''}>
                <option value="">— (admin)</option>
                {establishments.map((s) => (
                  <option key={s.siteId} value={s.siteId}>{s.name}</option>
                ))}
              </select>
            </label>
            <button className="btn btn-sm btn-primary" type="submit">Inviter</button>
          </form>
          <p className="caption">
            Si la personne a déjà un compte, l’accès est immédiat. Sinon, elle crée son compte avec le lien d’inscription : le rôle et
            l’établissement lui sont attribués à sa première connexion.
          </p>
          {invitations.length ? (
            <div className="table-wrap">
              <table className="data stack-sm">
                <thead>
                  <tr>
                    <th scope="col">Invitation en attente</th>
                    <th scope="col">Rôle</th>
                    <th scope="col">Lien d’inscription à envoyer</th>
                    <th scope="col"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {invitations.map((i) => (
                    <tr key={i.invitation_id}>
                      <th scope="row">
                        {i.email}
                        <div className="caption">le {fmtDate(new Date(i.created_at))}</div>
                      </th>
                      <td data-label="Rôle">{ROLE_LABEL[i.role]}{i.site_name ? ` · ${i.site_name}` : ''}</td>
                      <td><code className="code">{signupLink(appUrl, i.email, i.role)}</code></td>
                      <td>
                        <form action={revokeInvitationAction}>
                          <input type="hidden" name="invitation" value={i.invitation_id} />
                          <button className="btn btn-sm btn-danger" type="submit" aria-label={`Retirer l’invitation de ${i.email}`}>Retirer</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </section>

      <section className="section" id="accounts" aria-labelledby="accounts-title">
        <h2 className="title-2 section-title" id="accounts-title">Comptes ({accounts.length})</h2>
        <div className="card table-wrap">
          <table className="data stack-sm">
            <thead>
              <tr>
                <th scope="col">Compte</th>
                <th scope="col">Rôle et site</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.user_id}>
                  <th scope="row">
                    {a.display_name}
                    {a.user_id === account.user_id ? <span className="chip chip-info" style={{ marginLeft: 6 }}>toi</span> : null}
                    <div className="caption">{a.email}</div>
                  </th>
                  <td>
                    <form action={setRoleAction} className="inline-form role-form">
                      <input type="hidden" name="user" value={a.user_id} />
                      <input type="hidden" name="email" value={a.email} />
                      <label className="field">
                        <span className="sr-only">Rôle de {a.email}</span>
                        <select className="select" name="role" defaultValue={a.role} disabled={a.user_id === account.user_id}>
                          <option value="MEMBER">Particulier</option>
                          <option value="MANAGER">Gestionnaire</option>
                          <option value="ADMIN">Équipe (admin)</option>
                        </select>
                      </label>
                      <label className="field">
                        <span className="sr-only">Site de {a.email}</span>
                        <select className="select" name="site" defaultValue={a.site_id ?? ''} disabled={a.user_id === account.user_id}>
                          <option value="">Aucun site</option>
                          {sites.map((s) => (
                            <option key={s.siteId} value={s.siteId}>{s.name}</option>
                          ))}
                        </select>
                      </label>
                      {a.user_id === account.user_id ? null : <button className="btn btn-sm" type="submit">Enregistrer</button>}
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="caption" style={{ marginTop: 10 }}>
          Le premier compte admin se crée en SQL : <code className="code">update accounts set role = &apos;ADMIN&apos; where email = &apos;…&apos;;</code>
        </p>
      </section>
    </>
  );
}
