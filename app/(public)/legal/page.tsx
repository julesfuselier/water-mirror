// Informations légales (CDC §5.2 A) : mentions légales, confidentialité (ce que la plateforme stocke
// réellement), cookies, droits RGPD et suppression des données. Page statique ; la suppression passe
// par une Server Action (./actions.ts).

import '../install/install.css';
import './legal.css';
import type { ReactNode } from 'react';
import { DeleteForm } from './delete-form';

export const metadata = {
  title: 'Mentions légales et confidentialité',
  description: 'Éditeur, hébergement, données collectées, cookies, droits RGPD et suppression des données Water Mirror.',
};

const Todo = ({ children }: { children: ReactNode }) => <span className="placeholder">[à compléter : {children}]</span>;

const DATA: { what: string; detail: string; why: string; kept: string }[] = [
  {
    what: 'Compte',
    detail: 'Adresse e-mail, prénom, mot de passe (chiffré par Supabase Auth, jamais visible par l’équipe), rôle et foyer de rattachement.',
    why: 'Vous connecter et afficher vos données.',
    kept: 'Jusqu’à la suppression du compte.',
  },
  {
    what: 'Profils de douche',
    detail: 'Prénom affiché et nom court (écran du boîtier), mode Adulte ou Enfant, objectifs, points, série, accessoires de l’avatar.',
    why: 'Afficher votre profil sur le boîtier et dans l’appli.',
    kept: 'Jusqu’à la suppression ; ensuite détaché et renommé « Profil supprimé ».',
  },
  {
    what: 'Mesures des douches',
    detail: 'Date et heure, durée, volume d’eau, température moyenne et maximale, économies calculées.',
    why: 'Calculer litres, kWh et euros économisés ; statistiques du pilote.',
    kept: '24 mois (durée d’analyse du pilote), sous forme anonyme après suppression du compte.',
  },
  {
    what: 'État du boîtier',
    detail: 'Numéro WM-XX, niveau de batterie, qualité du signal Wi-Fi, version du logiciel, dernière connexion.',
    why: 'Maintenance des 15 boîtiers du pilote.',
    kept: 'Durée du pilote.',
  },
  {
    what: 'Avis pilote',
    detail: 'Note et commentaire que vous envoyez depuis « Mon boîtier ».',
    why: 'Améliorer le produit.',
    kept: '24 mois, supprimés avec le compte.',
  },
];

export default function LegalPage() {
  return (
    <div className="legal">
      <header className="doc-hero">
        <p className="eyebrow brand-text">Informations légales</p>
        <h1 className="display install-title">Vos données, en clair.</h1>
        <p>
          Water Mirror mesure l’eau, pas les personnes : aucun micro, aucune caméra, aucune géolocalisation. Voici ce qui est stocké,
          pourquoi, combien de temps, et comment tout supprimer.
        </p>
        <nav className="doc-toc" aria-label="Sommaire">
          <a href="#mentions">Mentions légales</a>
          <a href="#donnees">Données collectées</a>
          <a href="#cookies">Cookies</a>
          <a href="#droits">Vos droits</a>
          <a href="#suppression">Supprimer mes données</a>
        </nav>
      </header>

      <section id="mentions" className="doc-section" aria-labelledby="mentions-title">
        <h2 id="mentions-title" className="title-1">
          Mentions légales
        </h2>
        <div className="card prose">
          <h3 className="headline">Éditeur</h3>
          <p>
            Water Mirror — <Todo>nom ou raison sociale de l’éditeur</Todo>, <Todo>forme juridique et capital</Todo>,{' '}
            <Todo>adresse du siège</Todo>, <Todo>numéro SIREN / RCS, si applicable</Todo>.
          </p>
          <p>
            Directeur ou directrice de la publication : <Todo>nom</Todo>. Contact : <Todo>adresse e-mail de contact</Todo>.
          </p>
          <h3 className="headline">Hébergement</h3>
          <ul>
            <li>
              Application web : <strong>Vercel Inc.</strong> (vercel.com).
            </li>
            <li>
              Base de données et authentification : <strong>Supabase</strong> (supabase.com), données stockées dans l’Union
              européenne, région de Paris (France).
            </li>
          </ul>
          <h3 className="headline">Propriété intellectuelle</h3>
          <p>Les textes, illustrations, la mascotte Goutti et le logo Water Mirror sont la propriété de l’équipe Water Mirror.</p>
        </div>
      </section>

      <section id="donnees" className="doc-section" aria-labelledby="donnees-title">
        <h2 id="donnees-title" className="title-1">
          Données collectées
        </h2>
        <div className="prose legal-intro">
          <p>
            Responsable du traitement : l’éditeur ci-dessus. Les données servent uniquement au fonctionnement du service et à
            l’évaluation du pilote. Elles ne sont <strong>ni vendues, ni utilisées pour de la publicité</strong>.
          </p>
        </div>
        <div className="legal-table-wrap card">
          <table className="legal-table">
            <caption className="sr-only">Données stockées par la plateforme</caption>
            <thead>
              <tr>
                <th scope="col">Donnée</th>
                <th scope="col">Contenu</th>
                <th scope="col">Pourquoi</th>
                <th scope="col">Conservation</th>
              </tr>
            </thead>
            <tbody>
              {DATA.map((d) => (
                <tr key={d.what}>
                  <th scope="row">{d.what}</th>
                  <td>{d.detail}</td>
                  <td>{d.why}</td>
                  <td>{d.kept}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card prose legal-notes">
          <ul>
            <li>
              <strong>Pas de son ni d’image.</strong> Le boîtier ne contient qu’un débitmètre et une sonde de température.
            </li>
            <li>
              <strong>Enfants.</strong> Les profils Enfant sont créés et gérés par un adulte du foyer ; ils n’ont ni compte ni e-mail.
            </li>
            <li>
              <strong>Hôtels et auberges.</strong> Les voyageurs n’ont pas de compte : leurs douches sont rattachées au boîtier de la
              chambre, sans nom.
            </li>
            <li>
              <strong>Qui voit quoi.</strong> Vos données ne sont visibles que par vous et les membres de votre foyer ; le gestionnaire
              d’un établissement voit les boîtiers de son établissement ; l’équipe Water Mirror exporte des données anonymisées pour
              analyser le pilote.
            </li>
            <li>
              <strong>Bases légales.</strong> Exécution du service que vous demandez (compte, suivi des douches) ; intérêt légitime pour
              les statistiques anonymisées du pilote.
            </li>
            <li>
              <strong>Sous-traitants.</strong> Vercel et Supabase, liés par des contrats de traitement des données. Vercel étant une
              société américaine, d’éventuels transferts hors de l’UE sont encadrés par les clauses contractuelles types de la
              Commission européenne.
            </li>
          </ul>
        </div>
      </section>

      <section id="cookies" className="doc-section" aria-labelledby="cookies-title">
        <h2 id="cookies-title" className="title-1">
          Cookies et stockage local
        </h2>
        <div className="card prose">
          <p>
            Nous n’utilisons <strong>aucun cookie publicitaire ni de mesure d’audience</strong>. Seuls sont déposés :
          </p>
          <ul>
            <li>
              les <strong>cookies de session</strong> de Supabase Auth (noms commençant par <span className="mono">sb-</span>), qui
              vous gardent connecté ; ils disparaissent à la déconnexion ;
            </li>
            <li>
              vos <strong>préférences d’affichage</strong> (thème, taille du texte, mouvement réduit…), enregistrées dans le stockage
              local de votre navigateur sous la clé <span className="mono">wm_prefs</span> ; elles ne quittent jamais votre appareil.
            </li>
          </ul>
          <p>
            Ces éléments sont strictement nécessaires au service demandé : ils sont dispensés de consentement, c’est pourquoi aucun
            bandeau cookies ne s’affiche. Seule exception : si vous activez la police de lecture adaptée (Lexend), elle est chargée
            depuis Google Fonts, qui reçoit alors votre adresse IP.
          </p>
        </div>
      </section>

      <section id="droits" className="doc-section" aria-labelledby="droits-title">
        <h2 id="droits-title" className="title-1">
          Vos droits
        </h2>
        <div className="card prose">
          <p>
            Vous pouvez à tout moment accéder à vos données, les corriger, les exporter, vous opposer à leur traitement ou les faire
            effacer. Écrivez à <Todo>adresse e-mail de contact RGPD</Todo> ; nous répondons sous un mois.
          </p>
          <p>
            Prénom, objectifs et profils se modifient directement dans l’appli. En cas de désaccord, vous pouvez saisir la CNIL
            (cnil.fr).
          </p>
        </div>
      </section>

      <section id="suppression" className="doc-section" aria-labelledby="suppression-title">
        <h2 id="suppression-title" className="title-1">
          Supprimer mes données
        </h2>
        <div className="legal-delete">
          <div className="prose">
            <p>Connecté à votre compte, vous pouvez tout supprimer vous-même, tout de suite :</p>
            <ul>
              <li>
                votre <strong>compte</strong> (e-mail, prénom, rôle) est effacé ;
              </li>
              <li>
                vos <strong>profils de douche</strong> sont détachés, renommés « Profil supprimé » et retirés de l’écran du boîtier ;
              </li>
              <li>
                vos <strong>avis</strong> envoyés pendant le pilote sont effacés ;
              </li>
              <li>
                vos <strong>mesures de douche</strong> sont conservées uniquement sous forme anonyme (plus reliées à aucun nom ni compte)
                pour les statistiques du pilote ;
              </li>
              <li>
                votre <strong>identifiant de connexion</strong> (adresse e-mail et mot de passe chez Supabase Auth) n’est pas supprimé
                par ce bouton : l’équipe l’efface sur simple demande à <Todo>adresse e-mail de contact RGPD</Todo>, sous 30 jours. Sans
                compte associé, il ne donne plus accès à aucune donnée.
              </li>
            </ul>
            <p>Les autres membres de votre foyer et leurs données ne sont pas touchés.</p>
          </div>
          <DeleteForm />
        </div>
      </section>
    </div>
  );
}
