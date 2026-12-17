// Formatage français, partagé serveur et client.

const nf = (digits: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export const fmtNumber = (v: number, digits = 0) => nf(digits).format(v);
export const fmtLiters = (v: number, digits = 0) => `${nf(digits).format(v)} L`;
export const fmtKwh = (v: number) => `${nf(v < 10 ? 1 : 0).format(v)} kWh`;
export const fmtEur = (v: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }).format(v);
export function fmtDuration(sec: number) {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m} min ${String(s).padStart(2, '0')}` : `${s} s`;
}
export const fmtDate = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short' });
export const fmtDateTime = (d: Date) =>
  d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function fmtRelative(d: Date, now = new Date()) {
  const min = Math.round((now.getTime() - d.getTime()) / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const days = Math.round(h / 24);
  return days === 1 ? 'hier' : `il y a ${days} jours`;
}
