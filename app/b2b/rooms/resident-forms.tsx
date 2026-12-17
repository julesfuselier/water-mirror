'use client';

// Formulaires résidents : le nouveau PIN est affiché une seule fois, dans la réponse de l'action.

import { useActionState } from 'react';
import { addResidentAction, resetPinAction, type PinState } from './actions';

function PinNotice({ state }: { state: PinState }) {
  if (state.error) return <p className="flash flash-error" role="alert">{state.error}</p>;
  if (!state.pin) return null;
  return (
    <p className="flash flash-ok" role="status">
      Code PIN de <strong>{state.who}</strong> : <strong className="pin-once num">{state.pin}</strong>
      <br />
      <span className="caption">À noter et à remettre maintenant : il ne sera plus affiché.</span>
    </p>
  );
}

export function AddResidentForm({ deviceId, freeSlots }: { deviceId: string; freeSlots: number[] }) {
  const [state, action, pending] = useActionState(addResidentAction, {});
  if (!freeSlots.length) return <p className="caption">Les 6 boutons du boîtier sont occupés.</p>;
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      <input type="hidden" name="device" value={deviceId} />
      <div className="inline-form">
        <label className="field">
          <span>Pseudo</span>
          <input className="input input-sm" name="pseudo" required minLength={2} maxLength={40} autoComplete="off" />
        </label>
        <label className="field" style={{ flex: '0 1 110px' }}>
          <span>Bouton</span>
          <select className="select" name="slot" defaultValue={freeSlots[0]}>
            {freeSlots.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="field" style={{ flex: '0 1 130px' }}>
          <span>PIN (facultatif)</span>
          <input className="input input-sm num" name="pin" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="auto" autoComplete="off" />
        </label>
        <button className="btn btn-sm btn-primary" type="submit" disabled={pending}>Ajouter</button>
      </div>
      <PinNotice state={state} />
    </form>
  );
}

export function ResetPinForm({ profileId, name }: { profileId: string; name: string }) {
  const [state, action, pending] = useActionState(resetPinAction, {});
  return (
    <form action={action} className="reset-pin">
      <input type="hidden" name="profile" value={profileId} />
      <input type="hidden" name="name" value={name} />
      <button className="btn btn-sm" type="submit" disabled={pending} aria-label={`Nouveau code PIN pour ${name}`}>
        Nouveau PIN
      </button>
      <PinNotice state={state} />
    </form>
  );
}
