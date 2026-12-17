// Boutique d'accessoires (CDC §6.3) : 8 objets à acheter en Water Coins pour habiller Goutti,
// pour son propre profil ou celui d'un enfant du foyer. Achats et équipement via Server Actions.

import './shop.css';
import Link from 'next/link';
import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { DECOR_IMAGES } from '@/components/avatar-items';
import { Goutti } from '@/components/goutti';
import { avatarMood } from '@/lib/domain/gamification';
import { canPurchase, equippedFrom, SHOP_ITEMS, type ShopItem } from '@/lib/domain/shop';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { householdProfiles, recentVolumes } from '@/lib/server/shop';
import { buyAction, equipAction } from './actions';

export const metadata = { title: 'Boutique' };

function Coin({ size = 18 }: { size?: number }) {
  return (
    <svg className="coin" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="#f5b70b" />
      <circle cx="10" cy="10" r="6.5" fill="none" stroke="#fff3c4" strokeWidth="1.5" />
      <path d="M10 5.5c1.8 2 3 3.6 3 5a3 3 0 0 1-6 0c0-1.4 1.2-3 3-5z" fill="#fff" />
    </svg>
  );
}

const SECTIONS: { slot: ShopItem['slot']; title: string }[] = [
  { slot: 'WEARABLE', title: 'Accessoires' },
  { slot: 'DECOR', title: 'Décors' },
];

export default async function ShopPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(undefined, '/app/shop');
  const db = getDb();
  const profiles = await householdProfiles(db, account);

  if (!profiles.length) {
    return (
      <section className="card empty-state">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/goutti.webp" alt="" width={96} height={123} />
        <h1 className="title-2">La boutique ouvre après l’appairage</h1>
        <p className="secondary">Relie ton boîtier : chaque douche sous ton objectif rapporte des Water Coins.</p>
        <Link className="btn btn-brand" href="/app/device/pair">
          Relier un boîtier
        </Link>
      </section>
    );
  }

  const profile = profiles.find((p) => p.profile_id === param(sp, 'profile')) ?? profiles[0];
  const equipped = equippedFrom(profile.avatar_equipped, profile.avatar_items);
  const mood = avatarMood(await recentVolumes(db, profile.profile_id), profile.target_liters);
  const ok = param(sp, 'ok');
  const error = param(sp, 'error');
  const isMine = profile.user_id === account.user_id;
  const cheapestMissing = SHOP_ITEMS.filter((i) => !profile.avatar_items.includes(i.id)).sort((a, b) => a.price - b.price)[0];

  return (
    <div className="shop" id="boutique">
      <header className="page-header page-header-row">
        <div>
          <h1 className="title-1">Boutique</h1>
          <p>{isMine ? 'Dépense tes Water Coins pour habiller Goutti.' : `Les Water Coins de ${profile.display_name} habillent son Goutti.`}</p>
        </div>
        <p className="coins-pill" aria-label={`Solde : ${profile.coins} Water Coins`}>
          <Coin size={22} />
          <strong className="num">{profile.coins}</strong>
          <span>Water Coins</span>
        </p>
      </header>

      {profiles.length > 1 ? (
        <nav className="shop-profiles" aria-label="Profil à habiller">
          {profiles.map((p) => (
            <Link
              key={p.profile_id}
              href={`/app/shop?profile=${encodeURIComponent(p.profile_id)}`}
              aria-current={p.profile_id === profile.profile_id ? 'page' : undefined}
            >
              {p.display_name}
              {p.user_id === account.user_id ? ' (moi)' : p.role === 'ENFANT' ? ' · enfant' : ''}
            </Link>
          ))}
        </nav>
      ) : null}

      {ok || error ? (
        <p className={error ? 'notice shop-notice is-error' : 'notice shop-notice'} role={error ? 'alert' : 'status'}>
          {error ?? ok}
        </p>
      ) : null}

      <section className="card shop-preview" aria-label="Aperçu de Goutti">
        <Goutti
          mood={mood}
          wearable={equipped.wearable}
          decor={equipped.decor}
          size={150}
          bubble={
            cheapestMissing
              ? profile.coins >= cheapestMissing.price
                ? `Tu peux t’offrir : ${cheapestMissing.name.toLowerCase()} !`
                : `Encore ${cheapestMissing.price - profile.coins} pièces pour ${cheapestMissing.name.toLowerCase()}.`
              : 'Tu as toute la collection !'
          }
        />
        <div className="shop-preview-copy">
          <p className="headline">Comment gagner des Water Coins ?</p>
          <p className="secondary">
            Chaque douche valide rapporte 5 pièces, plus 1 pièce par litre sous l’objectif (jusqu’à 25). Un accessoire et un décor
            peuvent être portés en même temps.
          </p>
          <Link className="btn btn-sm" href="/app/settings">
            Mode Pro ou Ludique
          </Link>
        </div>
      </section>

      {SECTIONS.map((section) => (
        <section key={section.slot} className="section" aria-labelledby={`shop-${section.slot}`}>
          <h2 id={`shop-${section.slot}`} className="title-2 section-title">
            {section.title}
          </h2>
          <ul className="shop-grid">
            {SHOP_ITEMS.filter((i) => i.slot === section.slot).map((item) => {
              const owned = profile.avatar_items.includes(item.id);
              const worn = equipped.wearable === item.id || equipped.decor === item.id;
              const check = canPurchase(profile.coins, profile.avatar_items, item.id);
              const decor = DECOR_IMAGES[item.id];
              return (
                <li key={item.id} className={`card shop-item${worn ? ' is-worn' : ''}`}>
                  <div className="shop-thumb" aria-hidden="true">
                    {decor ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={decor} alt="" loading="lazy" />
                    ) : (
                      <Goutti wearable={item.id} size={92} label="" />
                    )}
                  </div>
                  <div className="shop-item-body">
                    <h3 className="headline">{item.name}</h3>
                    <p className="secondary shop-desc">{item.description}</p>
                    <p className="shop-price">
                      {owned ? (
                        <span className="badge badge-success">{worn ? '✓ Équipé' : '✓ Acquis'}</span>
                      ) : (
                        <span className="shop-cost">
                          <Coin /> <strong className="num">{item.price}</strong> <span className="sr-only">Water Coins</span>
                        </span>
                      )}
                    </p>
                    {owned ? (
                      <form action={equipAction}>
                        <input type="hidden" name="profile" value={profile.profile_id} />
                        <input type="hidden" name="item" value={item.id} />
                        <button className={`btn btn-sm btn-block${worn ? '' : ' btn-primary'}`} type="submit">
                          {worn ? 'Retirer' : 'Équiper'}
                          <span className="sr-only"> {item.name}</span>
                        </button>
                      </form>
                    ) : check.ok ? (
                      <form action={buyAction}>
                        <input type="hidden" name="profile" value={profile.profile_id} />
                        <input type="hidden" name="item" value={item.id} />
                        <button className="btn btn-sm btn-brand btn-block" type="submit">
                          Acheter<span className="sr-only"> {item.name} pour {item.price} Water Coins</span>
                        </button>
                      </form>
                    ) : (
                      <p className="shop-missing">Il manque {check.missing} pièces</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
