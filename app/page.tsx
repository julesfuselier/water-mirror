// Vitrine provisoire — remplacée par la vraie page d'accueil en phase 4.
import Link from 'next/link';

export default function Home() {
  return (
    <main id="contenu" className="auth-page">
      <section className="card auth-card" style={{ textAlign: 'center' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/goutti.webp" alt="Goutti, la mascotte Water Mirror" width={120} style={{ margin: '0 auto' }} />
        <h1 className="title-1">Water Mirror</h1>
        <p className="secondary">On ne réduit que ce qu’on voit.</p>
        <Link className="btn btn-brand btn-block" href="/login">Se connecter</Link>
        <Link className="btn btn-plain btn-block" href="/register">Créer un compte</Link>
      </section>
    </main>
  );
}
