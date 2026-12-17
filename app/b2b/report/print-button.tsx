'use client';

export function PrintButton() {
  return (
    <button className="btn btn-sm btn-primary" type="button" onClick={() => window.print()}>
      Imprimer / PDF
    </button>
  );
}
