// Confirmation après suppression des données (page statique).

import Link from 'next/link';

export const metadata = { title: 'Données supprimées', robots: { index: false } };

export default function DeletedPage() {
  return (
    <div className="doc-hero" style={{ paddingBottom: 48 }}>
      <p className="eyebrow brand-text">Suppression effectuée</p>
      <h1 className="title-1">Vos données ont été supprimées.</h1>
      <p>
        Votre compte et vos profils ne sont plus liés à aucune donnée de douche, et vous avez été déconnecté. Pour effacer aussi votre
        identifiant de connexion, écrivez à l’équipe (adresse dans les <Link className="link" href="/legal#droits">informations légales</Link>).
      </p>
      <p>
        <Link className="btn" href="/">
          Retour à l’accueil
        </Link>
      </p>
    </div>
  );
}
