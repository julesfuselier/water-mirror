import { Icon } from '@/components/icon';
import { fairRanking, type RankEntry } from '@/lib/domain/insights';
import { fmtDateTime, fmtDuration, fmtNumber } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { loadHousehold, recentHouseholdShowers, type HouseholdProfile } from '@/lib/server/household';
import { showers } from '@/lib/server/stats';
import { FormFeedback, MemberAvatar, Meter, NoHome, param, type SearchParams } from '../_components/ui';
import { addProfileAction, reassignAction, removeProfileAction, updateProfileAction } from './actions';
import './family.css';

export const metadata = { title: 'Famille' };

const DAY = 86_400_000;

function ProfileFields({ p, idPrefix }: { p?: HouseholdProfile; idPrefix: string }) {
  const role = p?.role === 'ENFANT' ? 'ENFANT' : 'ADULTE';
  return (
    <>
      <label className="field">
        <span>Prénom</span>
        <input className="input" name="displayName" required maxLength={40} defaultValue={p?.display_name} autoComplete="off" />
      </label>
      <label className="field">
        <span>Nom sur l’écran du boîtier</span>
        <input
          className="input"
          name="shortName"
          maxLength={10}
          defaultValue={p?.short_name}
          placeholder="Laisser vide : déduit du prénom"
          aria-describedby={`${idPrefix}-short-help`}
          autoComplete="off"
        />
        <small className="caption" id={`${idPrefix}-short-help`}>
          10 caractères max, sans accents.
        </small>
      </label>
      <fieldset className="field role-choice">
        <legend>Profil</legend>
        <label>
          <input type="radio" name="role" value="ADULTE" defaultChecked={role === 'ADULTE'} />
          <span>
            <strong>Adulte</strong> · mode Pro, chiffres détaillés
          </span>
        </label>
        <label>
          <input type="radio" name="role" value="ENFANT" defaultChecked={role === 'ENFANT'} />
          <span>
            <strong>Enfant</strong> · mode Ludique, Goutti au centre
          </span>
        </label>
      </fieldset>
      <label className="field">
        <span>Objectif par douche (litres)</span>
        <input
          className="input"
          name="targetLiters"
          type="number"
          inputMode="decimal"
          min={5}
          max={200}
          step={1}
          defaultValue={p?.target_liters ?? ''}
          placeholder={p ? `${fmtNumber(p.effective_target)} (réglage du boîtier)` : 'Réglage du boîtier'}
        />
      </label>
    </>
  );
}

const medal = (rank: number) => ['or', 'argent', 'bronze'][rank - 1];

function Score({ e }: { e: RankEntry }) {
  if (e.avgPctOfTarget === null) return <p className="caption">Pas de douche cette semaine · série {e.streak}</p>;
  const pct = Math.round(e.avgPctOfTarget);
  return (
    <>
      <p className="score">
        <strong className="num">{pct} %</strong> de son objectif
      </p>
      <p className="caption">
        {pct <= 100 ? `${100 - pct} % sous` : `${pct - 100} % au-dessus`} · {e.showers} douche{e.showers > 1 ? 's' : ''} · série {e.streak}
      </p>
    </>
  );
}

export default async function FamilyPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(undefined, '/app/family');
  const db = getDb();
  const home = await loadHousehold(db, account);
  if (!home) return <NoHome title="Famille" />;

  const now = new Date();
  const week = await showers(db, { siteId: home.siteId }, { since: new Date(now.getTime() - 7 * DAY) });
  const ranking = fairRanking(
    home.profiles.map((p) => ({ profileId: p.profile_id, name: p.display_name, targetLiters: p.effective_target, streak: p.streak_count })),
    week,
  );
  const bySlot = new Map(home.profiles.map((p) => [p.profile_id, p]));
  const podium = ranking.filter((e) => e.rank !== null && e.rank <= 3);
  const recent = await recentHouseholdShowers(db, account, 15);
  const unassigned = recent.filter((r) => !r.profile_id).length;
  const shown = [...recent.filter((r) => !r.profile_id), ...recent.filter((r) => r.profile_id).slice(0, 5)].sort(
    (a, b) => b.ended_at.getTime() - a.ended_at.getTime(),
  );
  const folded = recent.filter((r) => !shown.includes(r));
  const deviceProfiles = (deviceId: string) => home.profiles.filter((p) => p.device_id === deviceId);
  const multiDevice = home.devices.length > 1;

  const row = (s: (typeof recent)[number]) => {
              const options = deviceProfiles(s.device_id);
              const current = s.profile_id && options.some((o) => o.profile_id === s.profile_id) ? s.profile_id : '';
              const label = `${fmtDateTime(s.ended_at)}, ${fmtNumber(s.volume_liters, 1)} L`;
              return (
                <li key={s.session_uuid} className={`list-row shower-row${s.profile_id ? '' : ' is-unassigned'}`}>
                  <div className="grow">
                    <p className="shower-main">
                      <strong className="num">{fmtNumber(s.volume_liters, 1)} L</strong> · {fmtDuration(s.duration_active_sec)}
                      {!s.is_valid_shower ? <span className="badge">micro-écoulement</span> : null}
                    </p>
                    <p className="caption">
                      {fmtDateTime(s.ended_at)}
                      {multiDevice ? ` · ${s.device_id}` : ''} ·{' '}
                      {s.profile_name ? s.profile_name : <strong className="unassigned">⚠ sans profil</strong>}
                    </p>
                  </div>
                  <form action={reassignAction} className="reassign-form">
                    <input type="hidden" name="sessionUuid" value={s.session_uuid} />
                    <label className="sr-only" htmlFor={`r-${s.session_uuid}`}>
                      Profil pour la douche du {label}
                    </label>
                    <select className="input input-sm" id={`r-${s.session_uuid}`} name="profileId" defaultValue={current}>
                      <option value="">Sans profil</option>
                      {options.map((o) => (
                        <option key={o.profile_id} value={o.profile_id}>
                          {o.display_name}
                        </option>
                      ))}
                    </select>
                    <button className="btn btn-sm" type="submit">
                      Attribuer
                    </button>
                  </form>
                </li>
              );
            };

  return (
    <div className="stack family">
      <header className="page-header">
        <h1 className="title-1">Famille</h1>
        <p>Les membres du foyer « {home.siteName} », leur classement et les douches à attribuer.</p>
      </header>

      <FormFeedback error={param(sp, 'error')} ok={param(sp, 'ok')} />

      <section className="card" aria-labelledby="ranking-title">
        <div className="card-header">
          <div>
            <h2 className="headline" id="ranking-title">Classement de la semaine</h2>
            <p className="caption">7 derniers jours · au pourcentage de l’objectif de chacun, pour que petits et grands soient comparables</p>
          </div>
        </div>
        {podium.length ? (
          <ol className="podium" aria-label="Podium">
            {podium.map((e) =>
              e ? (
                <li key={e.profileId} className={`podium-place place-${e.rank}`}>
                  <span className={`medal medal-${e.rank}`} aria-hidden="true">
                    {e.rank}
                  </span>
                  <MemberAvatar name={e.name} slot={bySlot.get(e.profileId)?.slot ?? null} size={e.rank === 1 ? 60 : 48} />
                  <span className="name">{e.name}</span>
                  <span className="sr-only">{`${e.rank === 1 ? '1re' : `${e.rank}e`} place, médaille d’${medal(e.rank!)}.`}</span>
                  <span className="num podium-score">{Math.round(e.avgPctOfTarget!)} %</span>
                  <span className="podium-block" aria-hidden="true" />
                </li>
              ) : null,
            )}
          </ol>
        ) : (
          <p className="secondary">Aucune douche attribuée ces 7 derniers jours.</p>
        )}
        <ol className="list ranking-list" aria-label="Classement complet">
          {ranking.map((e) => (
            <li key={e.profileId} className={`list-row${bySlot.get(e.profileId)?.user_id === account.user_id ? ' me' : ''}`}>
              <span className="rank num" aria-label={e.rank ? `${e.rank}e` : 'non classé'}>
                {e.rank ?? '–'}
              </span>
              <MemberAvatar name={e.name} slot={bySlot.get(e.profileId)?.slot ?? null} size={36} />
              <div className="grow">
                <p className="member-name">
                  {e.name}
                  {bySlot.get(e.profileId)?.user_id === account.user_id ? <span className="caption"> (toi)</span> : null}
                </p>
                <Score e={e} />
              </div>
              <div className="rank-side">
                {e.avgPctOfTarget !== null ? (
                  <Meter value={Math.min(e.avgPctOfTarget, 150)} max={150} label={`${e.name} : ${Math.round(e.avgPctOfTarget)} % de son objectif`} done={e.avgPctOfTarget <= 100} />
                ) : null}
              </div>
            </li>
          ))}
        </ol>
        <p className="caption note">
          100 % = pile l’objectif ; plus le chiffre est bas, mieux c’est. À égalité, la série en cours départage.
        </p>
      </section>

      <section className="card" aria-labelledby="members-title" id="membres">
        <div className="card-header">
          <h2 className="headline" id="members-title">Membres</h2>
          <span className="badge">{home.profiles.length} profil{home.profiles.length > 1 ? 's' : ''}</span>
        </div>
        {home.devices.map((d) => (
          <div key={d.device_id} className="device-group">
            {multiDevice ? <h3 className="label device-title">Boîtier {d.device_id}{d.label ? ` · ${d.label}` : ''}</h3> : null}
            <ul className="list">
              {deviceProfiles(d.device_id).map((p) => (
                <li key={p.profile_id} className="list-row member-row">
                  <div className="member">
                    <MemberAvatar name={p.display_name} slot={p.slot} />
                    <div className="grow">
                      <p className="member-name">
                        {p.display_name}
                        {p.user_id === account.user_id ? <span className="caption"> (toi)</span> : null}
                      </p>
                      <div className="badges">
                        {p.slot ? <span className="badge badge-brand">Bouton {p.slot} · « {p.short_name} »</span> : null}
                        <span className="badge">{p.role === 'ENFANT' ? 'Enfant · Ludique' : 'Adulte · Pro'}</span>
                        <span className="badge">
                          Objectif {fmtNumber(p.effective_target)} L{p.target_liters === null ? ' (boîtier)' : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                  <details className="edit">
                    <summary className="btn btn-sm">Modifier</summary>
                    <form className="form edit-form" action={updateProfileAction}>
                      <input type="hidden" name="profileId" value={p.profile_id} />
                      <ProfileFields p={p} idPrefix={p.profile_id} />
                      <button className="btn btn-primary" type="submit">
                        Enregistrer
                      </button>
                    </form>
                    {p.user_id ? (
                      <p className="caption remove-note">
                        {p.user_id === account.user_id ? 'C’est ton profil : il ne peut pas être retiré.' : 'Profil relié au compte d’un membre : il ne peut pas être retiré d’ici.'}
                      </p>
                    ) : (
                      <form action={removeProfileAction} className="remove-form">
                        <input type="hidden" name="profileId" value={p.profile_id} />
                        <button className="btn btn-danger btn-sm" type="submit">
                          <Icon name="trash" /> Retirer {p.display_name}
                        </button>
                        <p className="caption">Le bouton est libéré ; ses douches restent dans l’historique.</p>
                      </form>
                    )}
                  </details>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <details className="add" open={home.profiles.length < 2}>
          <summary className="btn btn-brand">
            <Icon name="plus" /> Ajouter un membre
          </summary>
          <form className="form add-form" action={addProfileAction}>
            {multiDevice ? (
              <label className="field">
                <span>Boîtier</span>
                <select className="input" name="deviceId">
                  {home.devices.map((d) => (
                    <option key={d.device_id} value={d.device_id}>
                      {d.device_id}
                      {d.label ? ` · ${d.label}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <input type="hidden" name="deviceId" value={home.devices[0]?.device_id ?? ''} />
            )}
            <ProfileFields idPrefix="new" />
            <p className="caption">Le nouveau membre reçoit le premier bouton libre (6 au maximum par boîtier). Il apparaît sur l’écran à la prochaine synchronisation.</p>
            <button className="btn btn-primary" type="submit">
              Ajouter
            </button>
          </form>
        </details>
      </section>

      <section className="card" aria-labelledby="reassign-title" id="reattribution">
        <div className="card-header">
          <div>
            <h2 className="headline" id="reassign-title">Réattribuer une douche</h2>
            <p className="caption">Quelqu’un a oublié de choisir son bouton ? Rends la douche à la bonne personne.</p>
          </div>
          {unassigned ? <span className="badge badge-warning">{unassigned} sans profil</span> : null}
        </div>
        {recent.length ? (
          <ul className="list">
            {shown.map(row)}
          </ul>
        ) : (
          <p className="secondary">Aucune douche pour l’instant.</p>
        )}
        {folded.length ? (
          <details className="more">
            <summary className="btn btn-plain btn-sm">Voir {folded.length} douches de plus</summary>
            <ul className="list">{folded.map(row)}</ul>
          </details>
        ) : null}
        <p className="caption note">
          La réattribution change seulement le propriétaire de la douche dans l’historique et les statistiques : l’XP, les Water Coins et les séries déjà calculés ne sont
          pas recalculés.
        </p>
      </section>
    </div>
  );
}
