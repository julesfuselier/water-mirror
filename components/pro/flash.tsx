// Message de retour d'un formulaire (?ok= / ?error=), annoncé aux lecteurs d'écran.

export function Flash({ ok, error }: { ok?: string; error?: string }) {
  if (error) return <p className="flash flash-error" role="alert">{error}</p>;
  if (ok) return <p className="flash flash-ok" role="status">{ok}</p>;
  return null;
}
