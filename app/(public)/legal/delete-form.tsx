'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { deleteMyData, type DeletionState } from './actions';

const WORD = 'SUPPRIMER';

export function DeleteForm() {
  const [state, action, pending] = useActionState<DeletionState, FormData>(deleteMyData, {});
  const [typed, setTyped] = useState('');
  const ready = typed.trim() === WORD;
  return (
    <form className="card form delete-form" action={action}>
      <label className="field">
        <span>
          Pour confirmer, tapez <strong className="delete-word">{WORD}</strong>
        </span>
        <input
          className="input"
          name="confirm"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          aria-describedby={state.error ? 'delete-error' : 'delete-help'}
        />
      </label>
      <p id="delete-help" className="caption">
        Action immédiate et définitive. Vous serez déconnecté.
      </p>
      {state.error ? (
        <p id="delete-error" className="form-error" role="alert">
          {state.error}{' '}
          {state.needLogin ? (
            <Link className="link" href="/login?next=%2Flegal%23suppression">
              Se connecter
            </Link>
          ) : null}
        </p>
      ) : null}
      <button className="btn btn-block delete-button" type="submit" disabled={pending} aria-disabled={!ready}>
        {pending ? 'Suppression…' : 'Supprimer mes données'}
      </button>
    </form>
  );
}
