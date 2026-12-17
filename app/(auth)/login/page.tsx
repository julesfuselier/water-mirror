import Link from 'next/link';
import { signIn } from '../actions';
import { AuthCard, param, type SearchParams } from '../auth-card';

export const metadata = { title: 'Connexion' };

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = param(sp, 'next') ?? '/app';
  const error = param(sp, 'error');
  const info = param(sp, 'info');
  return (
    <AuthCard title="Connexion" subtitle="Retrouve tes douches, ta famille et ton impact.">
      {info ? <p className="notice" role="status">{info}</p> : null}
      <form className="form" action={signIn}>
        <input type="hidden" name="next" value={next} />
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" name="email" autoComplete="email" required defaultValue={param(sp, 'email')} />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input className="input" type="password" name="password" autoComplete="current-password" required minLength={8} />
        </label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <button className="btn btn-brand btn-block" type="submit">Se connecter</button>
      </form>
      <p className="form-note">
        Pas encore de compte ? <Link href={`/register?next=${encodeURIComponent(next)}`}>Créer un compte</Link>
      </p>
    </AuthCard>
  );
}
