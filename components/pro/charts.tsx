// Graphiques SVG simples, rendus côté serveur (aucune dépendance) et accessibles :
// rôle img + description, et le tableau des valeurs pour les lecteurs d'écran.

import { fmtNumber } from '@/lib/format';

export interface BarDatum {
  label: string; // short axis label
  title: string; // full label (tooltip / table)
  value: number | null;
}

function niceMax(v: number) {
  if (v <= 0) return 10;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v) ?? 10 * p;
}

export function BarChart({
  data,
  unit,
  caption,
  reference,
  labelEvery = 1,
}: {
  data: BarDatum[];
  unit: string;
  caption: string;
  reference?: { value: number; label: string };
  labelEvery?: number;
}) {
  // Bars are drawn in a stretchable SVG; every text (axes, reference) is HTML so it never distorts.
  const W = 1000;
  const H = 100;
  const max = niceMax(Math.max(reference?.value ?? 0, ...data.map((d) => d.value ?? 0)) * 1.05);
  const step = W / Math.max(1, data.length);
  const bw = Math.max(2, step * 0.62);
  const pct = (v: number) => 100 - (v / max) * 100; // top offset in %
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const filled = data.filter((d) => d.value !== null);

  return (
    <figure className="chart">
      <div className="chart-area">
        <div className="chart-y" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ top: `${pct(t)}%` }}>{fmtNumber(t)}</span>
          ))}
        </div>
        <div className="chart-plot">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`${caption} ${filled.length} jours avec des données sur ${data.length}.`}>
            {ticks.map((t) => (
              <line key={t} x1={0} x2={W} y1={(pct(t) * H) / 100} y2={(pct(t) * H) / 100} className="chart-grid" />
            ))}
            {data.map((d, i) =>
              d.value === null ? null : (
                <rect key={d.title} x={i * step + (step - bw) / 2} y={(pct(d.value) * H) / 100} width={bw} height={H - (pct(d.value) * H) / 100} className="chart-bar">
                  <title>{`${d.title} : ${fmtNumber(d.value, 1)} ${unit}`}</title>
                </rect>
              ),
            )}
            {reference ? <line x1={0} x2={W} y1={(pct(reference.value) * H) / 100} y2={(pct(reference.value) * H) / 100} className="chart-ref" /> : null}
          </svg>
          {reference ? (
            <span className="chart-ref-label" aria-hidden="true" style={{ top: `${pct(reference.value)}%` }}>
              {reference.label}
            </span>
          ) : null}
        </div>
        <div className="chart-x" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
          {data.map((d, i) => (
            <span key={d.title}>{i % labelEvery === 0 || i === data.length - 1 ? d.label : ''}</span>
          ))}
        </div>
      </div>
      <figcaption className="caption">{caption}</figcaption>
      <div className="sr-only">
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Jour</th>
              <th scope="col">Valeur ({unit})</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.title}>
                <th scope="row">{d.title}</th>
                <td>{d.value === null ? 'aucune douche' : fmtNumber(d.value, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Half-ring gauge, 0–1. The value is always written as text next to the arc. */
export function Gauge({ value, label, sub }: { value: number; label: string; sub?: string }) {
  const v = Math.max(0, Math.min(1, value));
  const r = 80;
  const len = Math.PI * r;
  return (
    <div className="gauge" role="img" aria-label={`${label} : ${Math.round(v * 100)} %`}>
      <svg viewBox="0 0 200 112" aria-hidden="true">
        <defs>
          <linearGradient id="gauge-brand" x1="0" x2="1">
            <stop offset="0" stopColor="#01dfea" />
            <stop offset="1" stopColor="#229af1" />
          </linearGradient>
        </defs>
        <path d="M20 100 A80 80 0 0 1 180 100" className="gauge-track" />
        <path d="M20 100 A80 80 0 0 1 180 100" className="gauge-fill" strokeDasharray={`${len * v} ${len}`} />
      </svg>
      <div className="gauge-value">
        <strong className="num">{Math.round(v * 100)} %</strong>
        <span>{label}</span>
        {sub ? <span className="caption">{sub}</span> : null}
      </div>
    </div>
  );
}
