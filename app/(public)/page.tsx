// Vitrine (CDC §5.2 A) : le concept, l'écran sous la douche + le suivi web, le boîtier en vue éclatée,
// un calculateur d'économies et l'accès à la connexion ou à l'activation d'un boîtier.
// Aucun témoignage, partenaire ni chiffre inventé : les seuls chiffres viennent des règles de calcul.

import './home.css';
import Link from 'next/link';
import { Goutti } from '@/components/goutti';
import { Icon } from '@/components/icon';
import { RevealOnScroll } from '@/components/reveal';
import { companionMessage } from '@/lib/domain/gamification';
import { footprint } from '@/lib/domain/savings';
import { DEFAULT_SETTINGS as S } from '@/lib/domain/settings';
import { fmtEur, fmtKwh, fmtLiters } from '@/lib/format';
import { ExplodedDevice } from './exploded-device';
import { HeroGoutti } from './hero-goutti';
import { SavingsCalculator } from './savings-calculator';
import { ShowerScreenDemo } from './shower-screen-demo';

export const metadata = {
  title: { absolute: 'Water Mirror — on ne réduit que ce qu’on voit' },
  description:
    'Un boîtier connecté sur la douche affiche les litres en direct ; l’espace web transforme chaque douche en litres, kWh et euros économisés.',
};

const ACTIVATE = '/register?next=/app/device/pair';

// Example shown in the "web follow-up" card, computed with the real rules.
const EXAMPLE_L = 30;
const EXAMPLE_T = 37;
const example = footprint(EXAMPLE_L, EXAMPLE_T, S, { waterEurPerL: S.price_water_eur_per_l, energyEurPerKwh: S.price_energy_eur_per_kwh });

const SCREEN_STATES = [
  { title: 'Veille', text: 'Écran éteint tant que l’eau ne coule pas, pour ménager la batterie.' },
  { title: 'Choix du profil', text: 'En famille, un appui sur le bouton choisit qui se douche. Sans action, le profil affiché est validé après 3 secondes.' },
  { title: 'Douche en cours', text: 'Les litres en grand, la température et la durée, et un anneau qui passe du bleu à l’orange puis au rouge à l’approche de l’objectif.' },
  { title: 'Bilan', text: 'Pendant 30 secondes : volume, écart à l’objectif, points gagnés et un QR code vers l’appli.' },
];

const STEPS = [
  { n: 1, title: 'Clipser', text: 'Le débitmètre se visse entre le mitigeur et le flexible ; le boîtier se clipse à côté.' },
  { n: 2, title: 'Connecter', text: 'Depuis votre téléphone, rejoignez le Wi-Fi WaterMirror-Setup et indiquez celui du logement.' },
  { n: 3, title: 'Relier', text: 'Scannez le QR code du boîtier ou saisissez son code à 6 caractères dans votre compte.' },
];

export default function Home() {
  return (
    <>
      <RevealOnScroll />

      <section className="home-hero">
        <div className="home-hero-copy">
          <p className="badge badge-brand">Phase pilote · 15 boîtiers</p>
          <h1 className="display">
            On ne réduit que <em className="accent brand-text">ce qu’on voit.</em>
          </h1>
          <p className="home-lead">
            Water Mirror se clipse sur la douche et affiche les litres en direct. Ensuite, votre espace web transforme chaque douche en
            litres, kWh et euros économisés, avec Goutti pour garder le cap.
          </p>
          <div className="home-ctas">
            <Link className="btn btn-brand" href={ACTIVATE}>
              Activer un boîtier <Icon name="arrow" />
            </Link>
            <Link className="btn" href="/login">
              Se connecter
            </Link>
          </div>
          <p className="home-small">
            Pas encore de compte ? <Link href="/register">Créer un compte</Link>
          </p>
        </div>
        <div className="home-hero-visual">
          <ShowerScreenDemo />
          <HeroGoutti />
        </div>
      </section>

      <section id="fonctionnement" className="home-section" aria-labelledby="how-title">
        <header className="home-section-head reveal">
          <p className="eyebrow brand-text">Fonctionnement</p>
          <h2 id="how-title" className="title-1">
            Deux écrans, une seule habitude.
          </h2>
          <p>Le retour immédiat sous la douche, et le suivi dans la durée sur votre téléphone.</p>
        </header>

        <div className="how-grid">
          <article className="card how-card reveal">
            <div className="how-card-head">
              <span className="how-icon">
                <Icon name="drop" />
              </span>
              <div>
                <h3 className="title-2">Sous la douche</h3>
                <p className="secondary">L’écran du boîtier, lisible d’un coup d’œil.</p>
              </div>
            </div>
            <ol className="how-states">
              {SCREEN_STATES.map((s, i) => (
                <li key={s.title}>
                  <span className="how-state-n" aria-hidden="true">
                    {i}
                  </span>
                  <div>
                    <p className="headline">{s.title}</p>
                    <p className="secondary">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </article>

          <article className="card how-card reveal">
            <div className="how-card-head">
              <span className="how-icon">
                <Icon name="home" />
              </span>
              <div>
                <h3 className="title-2">Après, sur le téléphone</h3>
                <p className="secondary">Chaque douche, calculée depuis les vraies mesures.</p>
              </div>
            </div>
            <div className="mini-app" aria-label={`Exemple pour une douche de ${EXAMPLE_L} litres à ${EXAMPLE_T} degrés`} role="group">
              <p className="caption">Exemple : une douche de {EXAMPLE_L} L à {EXAMPLE_T} °C</p>
              <div className="mini-app-row">
                <Goutti mood="RAYONNANTE" size={72} label="Goutti, humeur rayonnante" />
                <p className="mini-bubble">{companionMessage(EXAMPLE_L, S.default_target_liters, null)}</p>
              </div>
              <dl className="mini-stats">
                <div>
                  <dt>Eau</dt>
                  <dd className="num">{fmtLiters(example.savedLiters)}</dd>
                </div>
                <div>
                  <dt>Énergie</dt>
                  <dd className="num">{fmtKwh(example.savedKwh)}</dd>
                </div>
                <div>
                  <dt>Budget</dt>
                  <dd className="num">{fmtEur(example.savedEur)}</dd>
                </div>
              </dl>
              <p className="caption">Par rapport à la douche de référence de {S.ref_volume_l} L à {S.ref_temp_c} °C.</p>
            </div>
            <ul className="how-list">
              <li>
                <strong>Tableau de bord.</strong> Dernière douche, évolution jour, semaine et mois, objectif.
              </li>
              <li>
                <strong>Compagnon.</strong> Goutti réagit à vos 3 dernières douches ; séries, XP et Water Coins.
              </li>
              <li>
                <strong>Famille.</strong> Jusqu’à 6 profils par boîtier et un classement équitable.
              </li>
            </ul>
          </article>
        </div>
      </section>

      <section className="home-section home-inside" aria-labelledby="inside-title">
        <header className="home-section-head reveal">
          <p className="eyebrow brand-text">À l’intérieur</p>
          <h2 id="inside-title" className="title-1">
            Un ESP32 qui compte chaque goutte.
          </h2>
          <p>
            Un débitmètre sur l’arrivée d’eau, une sonde de température, un écran couleur et une batterie. Le boîtier envoie le bilan
            de chaque douche en Wi-Fi, et le garde en mémoire si le réseau est coupé.
          </p>
        </header>
      </section>
      <ExplodedDevice />

      <section className="home-section feature reveal" aria-labelledby="buttons-title">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="home-device" src="/img/boitier1.webp" alt="Le boîtier vu de face, de côté, de dos et de trois quarts" width={1200} height={800} loading="lazy" />
        <div className="feature-copy">
          <p className="eyebrow brand-text">Le boîtier</p>
          <h2 id="buttons-title" className="title-1">
            Des boutons, même les mains mouillées.
          </h2>
          <ul className="feature-list">
            <li>
              <strong>Interrupteur.</strong> Coupe toute l’alimentation en cas d’absence.
            </li>
            <li>
              <strong>Sélection.</strong> Choisissez votre profil avant que l’eau coule.
            </li>
            <li>
              <strong>Haut et bas.</strong> Parcourez vos statistiques et l’historique des douches.
            </li>
          </ul>
        </div>
      </section>

      <section className="home-section" aria-labelledby="steps-title">
        <header className="home-section-head reveal">
          <p className="eyebrow brand-text">Mise en service</p>
          <h2 id="steps-title" className="title-1">
            Trois étapes pour démarrer.
          </h2>
        </header>
        <ol className="home-steps">
          {STEPS.map((s) => (
            <li key={s.n} className="card reveal">
              <span className="home-step-n" aria-hidden="true">
                {s.n}
              </span>
              <h3 className="title-2">{s.title}</h3>
              <p className="secondary">{s.text}</p>
            </li>
          ))}
        </ol>
        <p className="home-steps-more reveal">
          <Link className="btn" href="/install">
            Voir le guide d’installation illustré <Icon name="arrow" />
          </Link>
        </p>
      </section>

      <section className="home-section modes" aria-labelledby="modes-title">
        <div className="modes-copy reveal">
          <p className="eyebrow brand-text">Pour toute la famille</p>
          <h2 id="modes-title" className="title-1">
            Mode Pro ou mode Ludique, d’un clic.
          </h2>
          <p>
            Les adultes gardent des chiffres nets : litres, kWh, euros. Les enfants passent en mode Ludique : Goutti au centre, des
            couleurs plus vives et des Water Coins à dépenser dans une boutique de huit accessoires.
          </p>
          <ul className="feature-list">
            <li>
              <strong>Chaque douche sous l’objectif</strong> rapporte de l’XP et des Water Coins.
            </li>
            <li>
              <strong>Goutti change d’humeur</strong> : rayonnant, équilibré ou fatigué selon les 3 dernières douches.
            </li>
            <li>
              <strong>Couronne, bonnet, décors</strong> : de 30 à 150 Water Coins.
            </li>
          </ul>
        </div>
        <div className="modes-visual reveal">
          <Goutti mood="RAYONNANTE" wearable="couronne" decor="decor-plage" size={150} bubble="Objectif tenu trois fois de suite !" />
        </div>
      </section>

      <section id="calculateur" className="home-section" aria-labelledby="calc-title">
        <header className="home-section-head reveal">
          <p className="eyebrow brand-text">Calculateur</p>
          <h2 id="calc-title" className="title-1">
            Combien coûte <em className="accent brand-text">vraiment</em> votre douche ?
          </h2>
          <p>Eau et chauffage, sur une année. Les mêmes formules que la plateforme.</p>
        </header>
        <div className="reveal">
          <SavingsCalculator />
        </div>
      </section>

      <section className="home-section reveal" aria-labelledby="pilot-title">
        <div className="card card-brand pilot-cta">
          <div>
            <h2 id="pilot-title" className="title-1">
              Vous avez reçu un boîtier du pilote ?
            </h2>
            <p>
              Créez votre compte, puis reliez le boîtier avec son QR code ou son code à 6 caractères. Les autres membres du foyer
              utilisent le même code pour vous rejoindre.
            </p>
          </div>
          <div className="pilot-actions">
            <Link className="btn pilot-primary" href={ACTIVATE}>
              Activer un boîtier
            </Link>
            <Link className="btn pilot-secondary" href="/login">
              J’ai déjà un compte
            </Link>
            <Link className="btn pilot-secondary" href="/install">
              Guide d’installation
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
