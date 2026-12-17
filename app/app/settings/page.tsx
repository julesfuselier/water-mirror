// Réglages d'affichage : bascule de son propre profil entre le mode Pro et le mode Ludique (CDC §5.3).

import './settings.css';
import Link from 'next/link';
import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { Goutti } from '@/components/goutti';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { ownProfile } from '@/lib/server/shop';
import { equippedFrom } from '@/lib/domain/shop';
import { setModeAction } from './actions';

export const metadata = { title: 'Réglages' };

const MODES = [
  { id: 'PRO', title: 'Mode Pro', text: 'Sobre et structuré : les litres, kWh et euros d’abord.' },
  { id: 'LUDIQUE', title: 'Mode Ludique', text: 'Goutti au centre, couleurs vives, gros boutons et bulles de dialogue. Idéal pour les enfants.' },
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(undefined, '/app/settings');
  const profile = await ownProfile(getDb(), account);
  const current = profile?.interface_mode ?? 'PRO';
  const saved = param(sp, 'saved');
  const error = param(sp, 'error');
  const eq = profile ? equippedFrom(profile.avatar_equipped, profile.avatar_items) : null;

  return (
    <div className="settings">
      <header className="page-header">
        <h1 className="title-1">Réglages</h1>
        <p>Choisis l’apparence de ton espace. Les autres membres du foyer gardent la leur.</p>
      </header>

      {saved ? (
        <p className="notice settings-notice" role="status">
          {saved === 'LUDIQUE' ? 'Mode Ludique activé. Amuse-toi bien !' : 'Mode Pro activé.'}
        </p>
      ) : null}
      {error ? (
        <p className="form-error settings-notice" role="alert">
          {error}
        </p>
      ) : null}

      {!profile ? (
        <section className="card empty-state">
          <p className="secondary">Le mode d’interface est lié à ton profil de douche : relie d’abord un boîtier.</p>
          <Link className="btn btn-brand" href="/app/device/pair">
            Relier un boîtier
          </Link>
        </section>
      ) : (
        <form action={setModeAction} className="settings-modes" aria-label="Mode d’interface">
          {MODES.map((m) => {
            const active = current === m.id;
            return (
              <button key={m.id} type="submit" name="mode" value={m.id} className={`card mode-card mode-${m.id.toLowerCase()}`} aria-pressed={active}>
                <span className="mode-preview" aria-hidden="true">
                  {m.id === 'LUDIQUE' ? (
                    <Goutti size={64} wearable={eq?.wearable} label="" />
                  ) : (
                    <span className="mode-bars">
                      <span />
                      <span />
                      <span />
                    </span>
                  )}
                </span>
                <span className="mode-copy">
                  <span className="title-2">{m.title}</span>
                  <span className="secondary">{m.text}</span>
                </span>
                <span className="mode-state">{active ? '✓ Activé' : 'Choisir'}</span>
              </button>
            );
          })}
        </form>
      )}

      <p className="settings-links">
        <Link className="btn" href="/app/shop">
          Boutique de Goutti
        </Link>
        <Link className="btn btn-plain" href="/legal#suppression">
          Mes données et leur suppression
        </Link>
      </p>
    </div>
  );
}
