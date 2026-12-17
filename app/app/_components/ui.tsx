// Petits composants partagés par les pages de l'espace utilisateur (rendus côté serveur).

import Link from 'next/link';
import type { AvatarMood } from '@/lib/domain/gamification';
import { Icon } from '@/components/icon';
import './user-space.css';

export { param, type SearchParams } from '@/app/(auth)/auth-card';

/** Compte sans boîtier : invitation à l'appairage. */
export function NoHome({ title }: { title: string }) {
  return (
    <section className="stack" style={{ maxWidth: 560, marginInline: 'auto' }}>
      <header className="page-header">
        <h1 className="title-1">{title}</h1>
      </header>
      <div className="card empty-state">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/img/goutti/neutre.webp" alt="" width={70} height={100} style={{ width: 70 }} />
        <h2 className="title-2">Aucun boîtier relié pour l’instant</h2>
        <p className="secondary">Relie ton boîtier Water Mirror avec le code affiché sur son écran, ou rejoins le foyer d’un proche avec le même code.</p>
        <Link className="btn btn-brand" href="/app/device/pair">
          Relier un boîtier <Icon name="arrow" />
        </Link>
      </div>
    </section>
  );
}

/** Message de retour d'une Server Action (?error= / ?ok=). */
export function FormFeedback({ error, ok }: { error?: string; ok?: string }) {
  if (error)
    return (
      <p className="form-error card-inline" role="alert">
        {error}
      </p>
    );
  if (ok)
    return (
      <p className="notice" role="status">
        <Icon name="check" size={18} /> {ok}
      </p>
    );
  return null;
}

const MOOD_IMAGE: Record<AvatarMood | 'NEUTRE' | 'COURONNE', { src: string; w: number }> = {
  RAYONNANTE: { src: '/img/goutti/rayonnante.webp', w: 341 },
  EQUILIBREE: { src: '/img/goutti/equilibree.webp', w: 312 },
  FATIGUEE: { src: '/img/goutti/fatiguee.webp', w: 245 },
  NEUTRE: { src: '/img/goutti/neutre.webp', w: 222 },
  COURONNE: { src: '/img/goutti/couronne.webp', w: 220 },
};

export const MOOD_LABEL: Record<AvatarMood, string> = {
  RAYONNANTE: 'Rayonnante',
  EQUILIBREE: 'Équilibrée',
  FATIGUEE: 'Fatiguée',
};

/** Goutti selon l'humeur (§6.3). La couronne récompense une série d'au moins 7 douches. */
export function Mascot({ mood, crowned = false, height = 160, className = '' }: { mood: AvatarMood | null; crowned?: boolean; height?: number; className?: string }) {
  const key = mood === 'RAYONNANTE' && crowned ? 'COURONNE' : (mood ?? 'NEUTRE');
  const img = MOOD_IMAGE[key];
  const alt = mood ? `Goutti, humeur ${MOOD_LABEL[mood].toLowerCase()}` : 'Goutti';
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={`mascot mood-${key.toLowerCase()} ${className}`} src={img.src} alt={alt} width={Math.round((img.w * height) / 320)} height={height} style={{ height }} />
  );
}

/** Barre de progression accessible. */
export function Meter({ value, max, label, done = false }: { value: number; max: number; label: string; done?: boolean }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={`progress${done ? ' done' : ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

const TINTS = ['#229af1', '#01b8c4', '#7a5af8', '#f5a524', '#ee46bc', '#12b76a'];

export function MemberAvatar({ name, slot, size = 44 }: { name: string; slot: number | null; size?: number }) {
  const tint = TINTS[((slot ?? 1) - 1) % TINTS.length];
  return (
    <span className="avatar" aria-hidden="true" style={{ ['--tint' as string]: tint, ['--size' as string]: `${size}px` }}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/**
 * Jauge demi-cercle : moyenne des 7 derniers jours face à l'objectif.
 * Le texte dit toujours si l'objectif est tenu (jamais la couleur seule).
 */
export function TargetGauge({ avg, target, reference }: { avg: number | null; target: number; reference: number }) {
  const max = Math.max(reference, (avg ?? 0) * 1.1, target * 1.5);
  const r = 80;
  const cx = 100;
  const cy = 96;
  const point = (v: number) => {
    const a = Math.PI * (1 - Math.min(v, max) / max);
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  };
  const arc = (v: number) => {
    const [x, y] = point(v);
    return `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
  };
  const [tx, ty] = point(target);
  const [tx2, ty2] = [cx + (tx - cx) * 1.18, cy + (ty - cy) * 1.18];
  const ok = avg !== null && avg <= target;
  const label =
    avg === null
      ? `Pas encore de douche ces 7 derniers jours. Objectif : ${Math.round(target)} litres.`
      : `Moyenne des 7 derniers jours : ${Math.round(avg)} litres par douche, pour un objectif de ${Math.round(target)} litres. ${ok ? 'Objectif tenu.' : 'Au-dessus de l’objectif.'}`;
  return (
    <div className="gauge">
      <svg viewBox="0 0 200 112" role="img" aria-label={label}>
        <defs>
          <linearGradient id="gauge-brand" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#01dfea" />
            <stop offset="1" stopColor="#229af1" />
          </linearGradient>
          <pattern id="gauge-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--warning)" />
            <rect width="2.5" height="6" fill="rgba(255,255,255,0.45)" />
          </pattern>
        </defs>
        <path d={arc(max)} className="gauge-track" />
        {avg !== null && avg > 0 ? <path d={arc(avg)} className="gauge-value" stroke={ok ? 'url(#gauge-brand)' : 'url(#gauge-hatch)'} /> : null}
        <line x1={tx} y1={ty} x2={tx2} y2={ty2} className="gauge-target" />
        <text x={cx} y={cy - 18} textAnchor="middle" className="gauge-number">
          {avg === null ? '—' : Math.round(avg)}
          <tspan className="gauge-unit" dx="3">L</tspan>
        </text>
        <text x={cx} y={cy} textAnchor="middle" className="gauge-caption">moyenne 7 jours</text>
      </svg>
      <p className={`gauge-status ${ok ? 'is-ok' : avg === null ? '' : 'is-over'}`}>
        {avg === null ? (
          <>Objectif : {Math.round(target)} L par douche</>
        ) : ok ? (
          <>
            <Icon name="check" size={16} /> Sous ton objectif de {Math.round(target)} L
          </>
        ) : (
          <>▲ {Math.round(avg - target)} L au-dessus de l’objectif ({Math.round(target)} L)</>
        )}
      </p>
    </div>
  );
}
