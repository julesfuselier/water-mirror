'use client';

// Graphique d'évolution (jour / semaine / mois) en SVG : moyenne de litres par douche, ligne d'objectif.
// Barres au-dessus de l'objectif hachurées et marquées « ▲ » : l'information ne passe jamais par la couleur seule.

import { useEffect, useId, useRef, useState } from 'react';
import type { Period, SeriesPoint } from '@/lib/domain/insights';

const PERIODS: { value: Period; label: string; caption: string }[] = [
  { value: 'day', label: 'Jour', caption: '14 derniers jours' },
  { value: 'week', label: 'Semaine', caption: '8 dernières semaines' },
  { value: 'month', label: 'Mois', caption: '6 derniers mois' },
];

const fmt = (v: number) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(v);

export function EvolutionChart({ series, target }: { series: Record<Period, SeriesPoint[]>; target: number }) {
  const [period, setPeriod] = useState<Period>('day');
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const id = useId();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const points = series[period];
  const meta = PERIODS.find((p) => p.value === period)!;
  const height = 220;
  const pad = { top: 22, right: 8, bottom: 26, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const maxV = Math.max(target * 1.25, ...points.map((p) => p.avgLiters ?? 0)) || 1;
  const step = maxV > 120 ? 50 : maxV > 60 ? 20 : 10;
  const top = Math.ceil(maxV / step) * step;
  const y = (v: number) => pad.top + innerH - (v / top) * innerH;
  const slot = innerW / points.length;
  const barW = Math.min(36, slot * 0.62);
  const labelEvery = Math.max(1, Math.ceil(42 / slot));
  const showValues = slot >= 30;
  const ticks = Array.from({ length: Math.floor(top / step) + 1 }, (_, i) => i * step);

  const withData = points.filter((p) => p.avgLiters !== null);
  const over = withData.filter((p) => p.avgLiters! > target).length;
  const summary = withData.length
    ? `${meta.caption} : ${withData.length} période${withData.length > 1 ? 's' : ''} avec des douches, ${withData.length - over} sous l’objectif de ${fmt(target)} L, ${over} au-dessus.`
    : `${meta.caption} : aucune douche.`;

  return (
    <figure className="evo">
      <div className="card-header">
        <div>
          <h2 className="headline" id={`${id}-title`}>Évolution</h2>
          <p className="caption">Litres par douche en moyenne · {meta.caption}</p>
        </div>
        <div className="segmented segmented-static" role="group" aria-label="Période du graphique">
          {PERIODS.map((p) => (
            <button key={p.value} type="button" aria-pressed={period === p.value} onClick={() => setPeriod(p.value)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div ref={wrap} className="evo-wrap">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title ${id}-desc`}>
          <desc id={`${id}-desc`}>{summary}</desc>
          <defs>
            <linearGradient id={`${id}-bar`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#229af1" />
              <stop offset="1" stopColor="#01dfea" />
            </linearGradient>
            <pattern id={`${id}-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="7" height="7" fill="var(--warning)" />
              <rect width="3" height="7" fill="rgba(255,255,255,0.5)" />
            </pattern>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} className="evo-grid" />
              <text x={pad.left - 8} y={y(t) + 4} textAnchor="end" className="evo-tick">
                {t}
              </text>
            </g>
          ))}
          {points.map((p, i) => {
            const cx = pad.left + slot * i + slot / 2;
            const v = p.avgLiters;
            const isOver = v !== null && v > target;
            return (
              <g key={p.key}>
                {v !== null ? (
                  <>
                    <rect
                      x={cx - barW / 2}
                      y={y(v)}
                      width={barW}
                      height={Math.max(2, pad.top + innerH - y(v))}
                      rx={Math.min(6, barW / 3)}
                      fill={isOver ? `url(#${id}-hatch)` : `url(#${id}-bar)`}
                    >
                      <title>{`${p.longLabel} : ${fmt(v)} L en moyenne, ${p.count} douche${p.count > 1 ? 's' : ''}${isOver ? ', au-dessus de l’objectif' : ''}`}</title>
                    </rect>
                    {showValues ? (
                      <text x={cx} y={y(v) - 6} textAnchor="middle" className="evo-value">
                        {isOver ? '▲' : ''}
                        {fmt(v)}
                      </text>
                    ) : isOver ? (
                      <text x={cx} y={y(v) - 5} textAnchor="middle" className="evo-value">
                        ▲
                      </text>
                    ) : null}
                  </>
                ) : (
                  <circle cx={cx} cy={pad.top + innerH - 2} r={1.6} className="evo-empty" />
                )}
                {i % labelEvery === (points.length - 1) % labelEvery ? (
                  <text x={cx} y={height - 8} textAnchor="middle" className="evo-tick">
                    {p.label}
                  </text>
                ) : null}
              </g>
            );
          })}
          <line x1={pad.left} x2={width - pad.right} y1={y(target)} y2={y(target)} className="evo-target" />
        </svg>
      </div>
      <figcaption className="evo-legend caption">
        <span>
          <i className="evo-key" /> sous l’objectif
        </span>
        <span>
          <i className="evo-key evo-key-over" /> ▲ au-dessus
        </span>
        <span>
          <i className="evo-key evo-key-target" /> objectif ({fmt(target)} L)
        </span>
      </figcaption>
      <table className="sr-only">
        <caption>Évolution, {meta.caption}</caption>
        <thead>
          <tr>
            <th scope="col">Période</th>
            <th scope="col">Douches</th>
            <th scope="col">Litres par douche</th>
            <th scope="col">Objectif tenu</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.key}>
              <th scope="row">{p.longLabel}</th>
              <td>{p.count}</td>
              <td>{p.avgLiters === null ? '—' : `${fmt(p.avgLiters)} L`}</td>
              <td>{p.avgLiters === null ? '—' : p.avgLiters <= target ? 'oui' : 'non'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** « Le saviez-vous ? » : un fait par jour, et un bouton pour passer au suivant. */
export function DidYouKnow({ facts, start }: { facts: string[]; start: number }) {
  const [i, setI] = useState(start % facts.length);
  return (
    <section className="card tip" aria-labelledby="tip-title">
      <span className="tip-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 17h6M10 20h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" />
        </svg>
      </span>
      <div className="grow">
        <h2 className="headline" id="tip-title">Le saviez-vous ?</h2>
        <p className="secondary tip-text" aria-live="polite">
          {facts[i]}
        </p>
        <button type="button" className="btn btn-plain btn-sm tip-next" onClick={() => setI((i + 1) % facts.length)}>
          Un autre fait
        </button>
      </div>
    </section>
  );
}
