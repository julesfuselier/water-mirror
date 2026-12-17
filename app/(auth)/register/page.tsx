import Link from 'next/link';
import { signUp } from '../actions';
import { AuthCard, param, type SearchParams } from '../auth-card';

export const metadata = { title: 'Créer un compte' };

export default async function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = param(sp, 'next') ?? '/app/device';
  const error = param(sp, 'error');
  return (
    <AuthCard title="Créer un compte" subtitle="Ensuite, tu relies ton boîtier avec son QR code ou son code à 6 caractères.">
      <form className="form" action={signUp}>
        <input type="hidden" name="next" value={next} />
        <label className="field">
          <span>Prénom</span>
          <input className="input" name="name" autoComplete="given-name" required maxLength={40} defaultValue={param(sp, 'name')} />
        </label>
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" name="email" autoComplete="email" required defaultValue={param(sp, 'email')} />
        </label>
        <label className="field">
          <span>Mot de passe (8 caractères minimum)</span>
          <input className="input" type="password" name="password" autoComplete="new-password" required minLength={8} />
        </label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="btn btn-brand btn-block" type="submit">Créer mon compte</button>
      </form>
      <p className="form-note">
        Déjà inscrit ? <Link href={`/login?next=${encodeURIComponent(next)}`}>Se connecter</Link>
      </p>
      <p className="form-note">
        En créant un compte, tu acceptes les <Link href="/legal">conditions et la politique de confidentialité</Link>.
      </p>
    </AuthCard>
  );
}
