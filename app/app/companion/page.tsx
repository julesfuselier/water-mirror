import Link from 'next/link';
import { Icon } from '@/components/icon';
import { avatarMood, companionMessage, levelFromXp } from '@/lib/domain/gamification';
import { isThisWeek, weeklyQuests } from '@/lib/domain/insights';
import { fmtNumber } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { loadHousehold } from '@/lib/server/household';
import { loadSettings } from '@/lib/server/settings';
import { showers } from '@/lib/server/stats';
import { MOOD_LABEL, Mascot, MemberAvatar, Meter, NoHome, param, type SearchParams } from '../_components/ui';
import './companion.css';

export const metadata = { title: 'Compagnon' };

const DAY = 86_400_000;

const MOOD_TEXT = {
  RAYONNANTE: 'Tes 3 dernières douches sont sous l’objectif en moyenne : Goutti déborde d’énergie.',
  EQUILIBREE: 'Tes 3 dernières douches sont proches de l’objectif (moins de 10 % au-dessus). Encore un petit effort !',
  FATIGUEE: 'Tes 3 dernières douches dépassent l’objectif de plus de 10 %. Goutti a soif de progrès : une douche plus courte et il repart.',
} as const;

export default async function CompanionPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(undefined, '/app/companion');
  const db = getDb();
  const home = await loadHousehold(db, account);
  if (!home) return <NoHome title="Compagnon" />;

  // Par défaut son propre profil ; un parent peut regarder celui d'un enfant du foyer.
  const requested = param(sp, 'p');
  const profile = home.profiles.find((p) => p.profile_id === requested) ?? home.mine[0] ?? home.profiles[0];
  if (!profile) return <NoHome title="Compagnon" />;
  const isMe = profile.user_id === account.user_id;

  const rows = await showers(db, { profileId: profile.profile_id }, { limit: 200 });
  const settings = await loadSettings(db);
  const now = new Date();
  const target = profile.effective_target;
  const mood = avatarMood(rows.map((r) => r.volume_liters), target);
  const last = rows[0];
  const before = rows.slice(1).filter((r) => now.getTime() - r.ended_at.getTime() < 7 * DAY);
  const prevAvg = before.length ? before.reduce((a, r) => a + r.volume_liters, 0) / before.length : null;
  const message = last
    ? companionMessage(last.volume_liters, last.target_liters ?? target, prevAvg)
    : `Salut ${profile.display_name} ! Choisis le bouton ${profile.slot ?? ''} sur le boîtier avant ta prochaine douche, je compte les litres avec toi.`;
  const lvl = levelFromXp(profile.xp);
  const quests = weeklyQuests(rows.filter((r) => isThisWeek(r.ended_at, now)), target, profile.streak_count);
  const recentXp = rows.filter((r) => now.getTime() - r.ended_at.getTime() < 7 * DAY).reduce((a, r) => a + r.xp_awarded, 0);
  const ludique = profile.interface_mode === 'LUDIQUE';

  return (
    <div className={`stack companion${ludique ? ' is-ludique' : ''}`}>
      <header className="page-header page-header-row">
        <div>
          <h1 className="title-1">{isMe ? 'Ton compagnon' : `Le compagnon de ${profile.display_name}`}</h1>
          <p>Goutti réagit à tes 3 dernières douches par rapport à ton objectif de {fmtNumber(target)} L.</p>
        </div>
        <Link className="btn btn-brand" href="/app/shop">
          Boutique <Icon name="arrow" />
        </Link>
      </header>

      {home.profiles.length > 1 ? (
        <nav className="profile-switch" aria-label="Choisir un membre du foyer">
          {home.profiles.map((p) => (
            <Link key={p.profile_id} href={`/app/companion?p=${p.profile_id}`} aria-current={p.profile_id === profile.profile_id ? 'page' : undefined}>
              <MemberAvatar name={p.display_name} slot={p.slot} size={28} />
              {p.user_id === account.user_id ? 'Moi' : p.display_name}
            </Link>
          ))}
        </nav>
      ) : null}

      <section className="card stage" aria-labelledby="mood-title">
        <div className="stage-mascot">
          <Mascot mood={mood} crowned={profile.streak_count >= 7} height={ludique ? 220 : 190} />
        </div>
        <div className="stage-text">
          <p className="bubble stage-bubble">{message}</p>
          <h2 className="headline" id="mood-title">
            Humeur : {mood ? MOOD_LABEL[mood] : 'en attente de ta première douche'}
          </h2>
          {mood ? <p className="secondary">{MOOD_TEXT[mood]}</p> : null}
          {profile.streak_count >= 7 ? <p className="caption">Couronne gagnée : série d’au moins 7 douches sous l’objectif.</p> : null}
        </div>
      </section>

      <section className="grid grid-3" aria-label="Progression">
        <div className="card">
          <p className="label">Niveau</p>
          <p className="stat-value">
            {lvl.level}
            <small>{fmtNumber(profile.xp)} XP</small>
          </p>
          <div className="level-meter">
            <Meter value={profile.xp - lvl.current} max={lvl.next - lvl.current} label={`Progression vers le niveau ${lvl.level + 1}`} />
            <p className="caption">
              {fmtNumber(lvl.next - profile.xp)} XP avant le niveau {lvl.level + 1} · +{fmtNumber(recentXp)} XP en 7 jours
            </p>
          </div>
        </div>
        <div className="card">
          <p className="label">Série en cours</p>
          <p className="stat-value">
            {profile.streak_count}
            <small>{profile.streak_count > 1 ? 'douches' : 'douche'}</small>
          </p>
          <p className="caption stat-note">Record : {profile.best_streak} · la série tient {fmtNumber(settings.streak_reset_hours)} h sans douche.</p>
        </div>
        <div className="card">
          <p className="label">Water Coins</p>
          <p className="stat-value">
            <span className="coin" aria-hidden="true">
              ◎
            </span>
            {fmtNumber(profile.coins)}
          </p>
          <p className="caption stat-note">
            Gagnés à chaque douche valide.{' '}
            <Link className="link" href="/app/shop">
              Les dépenser
            </Link>
          </p>
        </div>
      </section>

      <section className="card" aria-labelledby="quests-title">
        <div className="card-header">
          <h2 className="headline" id="quests-title">Quêtes de la semaine</h2>
          <span className="badge">
            {quests.filter((q) => q.done).length}/{quests.length} terminées
          </span>
        </div>
        <ul className="quests">
          {quests.map((q) => (
            <li key={q.id} className={`quest${q.done ? ' is-done' : ''}`}>
              <span className="quest-icon" aria-hidden="true">
                <Icon name={q.done ? 'check' : q.id === 'streak-5' ? 'star' : q.id === 'saved-100' ? 'drop' : 'target'} size={20} />
              </span>
              <div className="grow">
                <p className="headline">
                  {q.title}
                  {q.done ? <span className="badge badge-success quest-badge">Terminée</span> : null}
                </p>
                <p className="caption">{q.detail}</p>
              </div>
              <span className="quest-count num">
                {fmtNumber(q.value)}/{fmtNumber(q.goal)} {q.unit}
              </span>
              <div className="quest-meter">
                <Meter value={q.value} max={q.goal} label={q.title} done={q.done} />
              </div>
            </li>
          ))}
        </ul>
        <p className="caption quests-note">Calculées à partir des douches reçues par le boîtier ; elles repartent à zéro chaque lundi.</p>
      </section>
    </div>
  );
}
