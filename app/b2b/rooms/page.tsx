import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { Flash } from '@/components/pro/flash';
import { NoSite, SiteHeader } from '@/components/pro/site-header';
import { fmtDateTime, fmtDuration, fmtLiters, fmtNumber, fmtRelative } from '@/lib/format';
import { ONLINE_WITHIN_HOURS } from '@/lib/server/admin';
import { requireAccount } from '@/lib/server/auth';
import { LEAK_MIN_DURATION_SEC, LEAK_MIN_VOLUME_L, listSites, proSite, roomsView, type FlagKind, type RoomRow } from '@/lib/server/b2b';
import { getDb } from '@/lib/server/db';
import { removeResidentAction } from './actions';
import { AddResidentForm, ResetPinForm } from './resident-forms';
import './rooms.css';

export const metadata = { title: 'Suivi par chambre' };

const FLAG: Record<FlagKind, { label: string; cls: string; sign: string }> = {
  fuite: { label: 'Fuite possible', cls: 'chip-danger', sign: '!' },
  longue: { label: 'Douche anormalement longue', cls: 'chip-warn', sign: '⏱' },
  anomalie: { label: 'Anomalie capteur', cls: 'chip-warn', sign: '?' },
};

const rankLabel = (i: number) => (i === 0 ? '1er' : `${i + 1}e`);

function RoomFlags({ room }: { room: RoomRow }) {
  const items: [FlagKind, number][] = [['fuite', room.leaks], ['longue', room.longShowers], ['anomalie', room.anomalies]];
  const shown = items.filter(([, n]) => n > 0);
  if (!shown.length) return <span className="chip chip-ok">✓ RAS</span>;
  return (
    <span className="chips">
      {shown.map(([k, n]) => (
        <span key={k} className={`chip ${FLAG[k].cls}`}>
          <span aria-hidden="true">{FLAG[k].sign}</span> {FLAG[k].label} ×{n}
        </span>
      ))}
    </span>
  );
}

export default async function RoomsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(['MANAGER', 'ADMIN'], '/b2b/rooms');
  const db = getDb();
  const site = await proSite(db, account, param(sp, 'site'));
  if (!site) return <NoSite admin={account.role === 'ADMIN'} />;
  const now = new Date();
  const v = await roomsView(db, site.site_id, now, 30);
  const internatRooms = v.rooms.filter((r) => r.mode === 'INTERNAT');
  const isOnline = (r: RoomRow) => !!r.lastSeenAt && now.getTime() - r.lastSeenAt.getTime() <= ONLINE_WITHIN_HOURS * 3_600_000;
  const siteParam = account.role === 'ADMIN' ? site.site_id : '';

  return (
    <>
      <SiteHeader
        site={site}
        title={site.type === 'INTERNAT' ? 'Suivi par chambre et par étage' : 'Suivi par chambre'}
        sites={account.role === 'ADMIN' ? await listSites(db) : undefined}
        path="/b2b/rooms"
      />
      <Flash ok={param(sp, 'ok')} error={param(sp, 'error')} />

      <section className="card section" style={{ marginTop: 0 }} aria-labelledby="alerts-title">
        <div className="page-header-row" style={{ marginBottom: 12 }}>
          <h2 className="title-2" id="alerts-title">À vérifier</h2>
          <span className="caption">30 derniers jours</span>
        </div>
        {v.flags.length ? (
          <ul className="list">
            {v.flags.map((f) => (
              <li key={`${f.sessionUuid}-${f.kind}`} className="list-row flag-row">
                <span className={`chip ${FLAG[f.kind].cls}`}>
                  <span aria-hidden="true">{FLAG[f.kind].sign}</span> {FLAG[f.kind].label}
                </span>
                <div className="grow">
                  <strong>{f.label ?? f.deviceId}</strong>
                  <span className="secondary"> · {fmtDateTime(f.endedAt)}</span>
                </div>
                <span className="num secondary">
                  {fmtLiters(f.volumeLiters)} · {fmtDuration(f.durationSec)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="secondary">Aucune fuite ni douche anormale détectée. </p>
        )}
        <p className="caption" style={{ marginTop: 12 }}>
          Fuite possible : plus de {LEAK_MIN_VOLUME_L} L ou eau ouverte plus de {LEAK_MIN_DURATION_SEC / 60} min. Douche anormalement longue : plus de
          2 fois la durée médiane de l’établissement{v.medianDurationSec ? ` (${fmtDuration(v.medianDurationSec)})` : ''}.
        </p>
      </section>

      {v.isInternat && v.floors.length > 1 ? (
        <section className="card section" style={{ marginTop: 16 }} aria-labelledby="floors-title">
          <h2 className="title-2" id="floors-title" style={{ marginBottom: 4 }}>Classement des étages</h2>
          <p className="caption" style={{ marginBottom: 12 }}>Économie moyenne par rapport à l’objectif de chaque douche, puis série en cours.</p>
          <ol className="list floors">
            {v.floors.map((f, i) => (
              <li key={f.floor} className="list-row">
                <span className={`rank rank-${i + 1}`}>{rankLabel(i)}</span>
                <div className="grow">
                  <strong>{/^\d+$/.test(f.floor) ? `Étage ${f.floor}` : f.floor}</strong>
                  <span className="secondary"> · {f.rooms} chambre{f.rooms > 1 ? 's' : ''} · {f.showers} douche{f.showers > 1 ? 's' : ''}</span>
                </div>
                <span className="num floor-score">
                  {f.savingRate === null
                    ? '—'
                    : `${fmtNumber(Math.abs(f.savingRate) * 100)} % ${f.savingRate >= 0 ? 'sous' : 'au-dessus de'} l’objectif`}
                  {f.avgStreak ? <span className="secondary"> · série {fmtNumber(f.avgStreak, 1)}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="card section" style={{ marginTop: 16 }} aria-labelledby="rooms-title">
        <div className="page-header-row" style={{ marginBottom: 8 }}>
          <h2 className="title-2" id="rooms-title">Consommation par boîtier</h2>
          <span className="caption">30 derniers jours</span>
        </div>
        {v.rooms.length ? (
          <div className="table-wrap">
            <table className="data stack-sm">
              <thead>
                <tr>
                  <th scope="col">Chambre</th>
                  <th scope="col">Étage</th>
                  <th scope="col" className="n">Douches</th>
                  <th scope="col" className="n">Moyenne</th>
                  <th scope="col" className="n">Eau</th>
                  <th scope="col">Dernière douche</th>
                  <th scope="col">Alertes</th>
                </tr>
              </thead>
              <tbody>
                {v.rooms.map((r) => (
                  <tr key={r.deviceId}>
                    <th scope="row">
                      {r.label ?? r.deviceId}
                      <span className="caption room-id"> {r.label ? r.deviceId : ''}</span>
                      {!isOnline(r) ? <span className="chip chip-danger room-offline">Hors ligne</span> : null}
                    </th>
                    <td data-label="Étage">{r.floor ?? '—'}</td>
                    <td className="n" data-label="Douches">{r.showers}</td>
                    <td className="n" data-label="Moyenne">{r.avgLiters === null ? '—' : fmtLiters(r.avgLiters, 1)}</td>
                    <td className="n" data-label="Eau">{fmtLiters(r.waterLiters)}</td>
                    <td data-label="Dernière douche">{r.lastShowerAt ? fmtRelative(r.lastShowerAt, now) : 'jamais'}</td>
                    <td data-label="Alertes"><RoomFlags room={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="secondary">Aucun boîtier n’est encore rattaché à cet établissement.</p>
        )}
      </section>

      {internatRooms.length ? (
        <section className="section" id="residents" aria-labelledby="residents-title">
          <h2 className="title-2 section-title" id="residents-title">Résidents</h2>
          <p className="secondary" style={{ marginTop: -6, marginBottom: 14 }}>
            Chaque résident se connecte en scannant le QR code de sa chambre, avec son pseudo et son code PIN à 4 chiffres. Retirer un résident
            libère son bouton sans effacer l’historique de la chambre.
          </p>
          <div className="grid grid-2">
            {internatRooms.map((r) => {
              const used = new Set(r.residents.map((p) => p.slot));
              const free = [1, 2, 3, 4, 5, 6].filter((s) => !used.has(s));
              return (
                <article key={r.deviceId} className="card stack resident-card" style={{ gap: 12 }}>
                  <h3 className="title-2" style={{ fontSize: '1.0625rem' }}>
                    {r.label ?? r.deviceId} <span className="caption">{r.label ? r.deviceId : ''}</span>
                  </h3>
                  {r.residents.length ? (
                    <ul className="list">
                      {r.residents.map((p) => (
                        <li key={p.profileId} className="list-row resident-row">
                          <span className="avatar" aria-hidden="true" style={{ ['--size' as string]: '36px' }}>{p.slot ?? '·'}</span>
                          <div className="grow">
                            <strong>{p.displayName}</strong>
                            <div className="caption">
                              Bouton {p.slot ?? '—'} · {p.hasPin ? 'PIN défini' : 'pas de PIN'}
                              {p.streak ? ` · série ${p.streak}` : ''}
                            </div>
                          </div>
                          <div className="resident-actions">
                            <ResetPinForm profileId={p.profileId} name={p.displayName} />
                            <form action={removeResidentAction}>
                              <input type="hidden" name="profile" value={p.profileId} />
                              <input type="hidden" name="name" value={p.displayName} />
                              <input type="hidden" name="site" value={siteParam} />
                              <button className="btn btn-sm btn-danger" type="submit" aria-label={`Retirer ${p.displayName}`}>Retirer</button>
                            </form>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="secondary">Aucun résident sur ce boîtier.</p>
                  )}
                  <div className="add-resident">
                    <p className="label">Ajouter un résident</p>
                    <AddResidentForm deviceId={r.deviceId} freeSlots={free} />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </>
  );
}
