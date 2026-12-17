import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { pairAction } from './actions';

export const metadata = { title: 'Relier un boîtier' };

export default async function PairPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const device = param(sp, 'device');
  const error = param(sp, 'error');
  return (
    <section className="stack" style={{ maxWidth: 520, marginInline: 'auto' }}>
      <header className="page-header">
        <h1 className="title-1">Relier {device ? `le boîtier ${device}` : 'ton boîtier'}</h1>
        <p>
          Sur l’écran du boîtier, appuie 3 secondes sur le bouton : un code de 6 caractères s’affiche. Si quelqu’un du foyer a déjà
          relié ce boîtier, le même code te fait rejoindre la famille.
        </p>
      </header>
      <form className="card form" action={pairAction}>
        <input type="hidden" name="device" value={device ?? ''} />
        <label className="field">
          <span>Code d’appairage</span>
          <input
            className="input input-code"
            name="code"
            required
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            maxLength={7}
            pattern="[A-Za-z0-9]{3}-?[A-Za-z0-9]{3}"
            placeholder="ABC123"
            aria-describedby={error ? 'pair-error' : undefined}
          />
        </label>
        {error ? (
          <p id="pair-error" className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-brand btn-block" type="submit">Relier le boîtier</button>
      </form>
    </section>
  );
}
