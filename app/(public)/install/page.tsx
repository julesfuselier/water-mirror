// Guide d'installation et de paramétrage (CDC §5.2 A) : montage, Wi-Fi de configuration,
// Wi-Fi du logement, test de synchronisation, puis appairage au compte. Page statique.

import './install.css';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { HomeWifiIllustration, MountIllustration, PairIllustration, SetupWifiIllustration, SyncIllustration } from './illustrations';

export const metadata = {
  title: 'Guide d’installation',
  description: 'Installer le boîtier Water Mirror sur la douche, le connecter au Wi-Fi et le relier à votre compte.',
};

interface Step {
  id: string;
  title: string;
  art: ReactNode;
  body: ReactNode;
}

const STEPS: Step[] = [
  {
    id: 'montage',
    title: 'Monter le boîtier sur le mitigeur',
    art: <MountIllustration />,
    body: (
      <>
        <ol className="install-list">
          <li>Fermez le mitigeur et posez une serviette dans le bac : un peu d’eau peut couler.</li>
          <li>Dévissez le flexible de douche à la sortie du mitigeur.</li>
          <li>
            Vissez le <strong>débitmètre</strong> à sa place, joint bien en place, <strong>à la main</strong> et sans forcer.
          </li>
          <li>Revissez le flexible sous le débitmètre.</li>
          <li>Clipsez le boîtier à côté, écran face à vous, puis ouvrez l’eau et vérifiez qu’il n’y a pas de fuite.</li>
        </ol>
        <p className="install-tip">
          Boîtier installé tête en bas ? Maintenez <strong>Sélection</strong> cinq secondes : l’écran se retourne.
        </p>
      </>
    ),
  },
  {
    id: 'wifi-setup',
    title: 'Se connecter au Wi-Fi du boîtier',
    art: <SetupWifiIllustration />,
    body: (
      <ol className="install-list">
        <li>
          Allumez le boîtier avec son <strong>interrupteur</strong>. Tant qu’il ne connaît aucun Wi-Fi, il crée son propre réseau de
          configuration.
        </li>
        <li>
          Sur votre téléphone, ouvrez les réglages Wi-Fi et choisissez <strong className="mono">WaterMirror-Setup</strong>.
        </li>
        <li>
          La page de configuration s’ouvre toute seule. Sinon, ouvrez le navigateur à l’adresse{' '}
          <strong className="mono">http://192.168.4.1</strong>.
        </li>
      </ol>
    ),
  },
  {
    id: 'wifi-logement',
    title: 'Indiquer le Wi-Fi du logement',
    art: <HomeWifiIllustration />,
    body: (
      <>
        <ol className="install-list">
          <li>Choisissez le réseau de votre logement dans la liste.</li>
          <li>Saisissez son mot de passe, puis touchez « Enregistrer ».</li>
          <li>Le boîtier redémarre et rejoint votre réseau ; le téléphone retrouve son Wi-Fi habituel.</li>
        </ol>
        <p className="install-tip">
          Le boîtier utilise uniquement le <strong>Wi-Fi 2,4 GHz</strong>. Les réseaux « 5 GHz » n’apparaissent pas dans la liste.
        </p>
      </>
    ),
  },
  {
    id: 'test',
    title: 'Tester la première synchronisation',
    art: <SyncIllustration />,
    body: (
      <>
        <ol className="install-list">
          <li>Faites couler la douche au moins 30 secondes : le volume s’affiche en direct sur l’écran.</li>
          <li>Coupez l’eau : le bilan s’affiche pendant 30 secondes, puis le boîtier l’envoie au serveur en Wi-Fi.</li>
          <li>
            L’icône Wi-Fi reste allumée sur l’écran : le boîtier est connecté. Une fois le boîtier relié à votre compte (étape suivante),
            chaque douche apparaît dans votre tableau de bord.
          </li>
        </ol>
        <p className="install-tip">
          Réseau coupé ? Rien n’est perdu : le boîtier garde jusqu’à 100 douches en mémoire et les renvoie à la connexion suivante.
        </p>
      </>
    ),
  },
  {
    id: 'appairage',
    title: 'Relier le boîtier à votre compte',
    art: <PairIllustration />,
    body: (
      <>
        <ol className="install-list">
          <li>
            Scannez le <strong>QR code</strong> collé sur le boîtier : il ouvre la page <span className="mono">/d/WM-XX</span> de votre
            boîtier (WM-01 à WM-15).
          </li>
          <li>Connectez-vous ou créez votre compte : l’appairage se fait dans la foulée.</li>
          <li>
            Pas de QR code sous la main ? Appuyez 3 secondes sur le bouton du boîtier : un <strong>code à 6 caractères</strong>{' '}
            s’affiche. Saisissez-le dans « Activer un boîtier ».
          </li>
          <li>Les autres membres du foyer saisissent le même code pour vous rejoindre : chacun reçoit son bouton de profil.</li>
        </ol>
        <div className="install-actions">
          <Link className="btn btn-brand" href="/register?next=/app/device/pair">
            Activer un boîtier
          </Link>
          <Link className="btn" href="/login?next=/app/device/pair">
            J’ai déjà un compte
          </Link>
        </div>
      </>
    ),
  },
];

const TROUBLES: { q: string; a: ReactNode }[] = [
  {
    q: 'Je ne trouve pas mon réseau dans la liste',
    a: (
      <>
        Le boîtier (une puce ESP32) ne capte que le <strong>Wi-Fi 2,4 GHz</strong>. Si votre box mélange 2,4 et 5 GHz sous un même nom,
        activez la bande 2,4 GHz ou créez un réseau 2,4 GHz séparé dans les réglages de la box. Un réseau masqué n’apparaît pas non
        plus.
      </>
    ),
  },
  {
    q: 'La page de configuration ne s’ouvre pas',
    a: (
      <>
        Restez connecté à <span className="mono">WaterMirror-Setup</span> et ouvrez <span className="mono">http://192.168.4.1</span> dans
        le navigateur. Si le téléphone propose de « rester connecté sans Internet », acceptez ; coupez les données mobiles le temps de
        la configuration si la page refuse de charger.
      </>
    ),
  },
  {
    q: 'Le réseau WaterMirror-Setup n’apparaît pas',
    a: (
      <>
        Vérifiez que l’interrupteur est sur marche et que l’écran s’allume (batterie chargée). Rapprochez le téléphone, attendez une
        minute, puis éteignez et rallumez le boîtier. S’il connaît déjà un Wi-Fi qui fonctionne, il s’y connecte directement et ne crée
        pas de réseau de configuration.
      </>
    ),
  },
  {
    q: 'Wi-Fi d’hôtel, de résidence ou d’université avec page de connexion',
    a: (
      <>
        Le boîtier ne peut pas valider ces pages de connexion (portails captifs). Pendant le pilote, il se connecte à un réseau privé
        protégé par mot de passe (WPA2) ou à un routeur 4G de poche installé sur place.
      </>
    ),
  },
  {
    q: 'Le mot de passe est refusé',
    a: (
      <>
        Vérifiez majuscules et caractères spéciaux. Si le boîtier n’arrive pas à rejoindre le réseau, rallumez-le : le réseau{' '}
        <span className="mono">WaterMirror-Setup</span> doit réapparaître pour recommencer.
      </>
    ),
  },
  {
    q: 'Mes douches n’apparaissent pas dans l’appli',
    a: (
      <>
        Vérifiez que le boîtier est relié à votre compte (onglet « Boîtier ») et que votre profil est sélectionné sur l’écran avant
        d’ouvrir l’eau. Une douche oubliée peut être réattribuée dans « Famille ». Les douches de moins de 30 secondes ou de moins de
        3 litres ne comptent pas.
      </>
    ),
  },
  {
    q: 'Une petite fuite au niveau du débitmètre',
    a: <>Fermez l’eau, dévissez, vérifiez que le joint est bien à plat, puis revissez fermement à la main.</>,
  },
];

export default function InstallPage() {
  return (
    <div className="install">
      <header className="doc-hero">
        <p className="eyebrow brand-text">Guide d’installation</p>
        <h1 className="display install-title">Installé en cinq étapes.</h1>
        <p>
          Il vous faut le boîtier, votre téléphone et le mot de passe du Wi-Fi du logement. Ouvrez ce guide avant de commencer : à
          l’étape 2, le téléphone n’a plus Internet le temps de la configuration.
        </p>
        <nav className="doc-toc" aria-label="Étapes">
          {STEPS.map((s, i) => (
            <a key={s.id} href={`#${s.id}`}>
              {i + 1}. {s.title}
            </a>
          ))}
          <a href="#depannage">Dépannage</a>
        </nav>
      </header>

      <ol className="install-steps">
        {STEPS.map((s, i) => (
          <li key={s.id} id={s.id} className="card install-step">
            <div className="install-art">{s.art}</div>
            <div className="install-copy">
              <p className="install-n">
                <span aria-hidden="true">{i + 1}</span>
                <span className="sr-only">Étape {i + 1}</span>
              </p>
              <h2 className="title-2">{s.title}</h2>
              {s.body}
            </div>
          </li>
        ))}
      </ol>

      <section id="depannage" className="doc-section" aria-labelledby="depannage-title">
        <h2 id="depannage-title" className="title-1">
          Dépannage
        </h2>
        <div className="card install-faq">
          {TROUBLES.map((t) => (
            <details key={t.q}>
              <summary>{t.q}</summary>
              <p>{t.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
