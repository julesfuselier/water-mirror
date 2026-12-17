// Goutti, la mascotte, avec son humeur (CDC §6.3 : rayonnante, équilibrée, fatiguée) et les objets
// équipés depuis la boutique. Composant serveur réutilisable :
//   <Goutti mood="RAYONNANTE" wearable="couronne" decor="decor-plage" size={180} bubble="Bravo !" />

import './goutti.css';
import type { ReactNode } from 'react';
import type { AvatarMood } from '@/lib/domain/gamification';
import { findItem } from '@/lib/domain/shop';
import { DECOR_IMAGES, WEARABLES } from './avatar-items';

const MOOD_LABEL: Record<AvatarMood, string> = {
  RAYONNANTE: 'rayonnante',
  EQUILIBREE: 'équilibrée',
  FATIGUEE: 'fatiguée',
};

export interface GouttiProps {
  mood?: AvatarMood | null;
  wearable?: string | null;
  decor?: string | null;
  /** Width of Goutti in px (the frame around a décor is larger). */
  size?: number;
  bubble?: ReactNode;
  /** Accessible description; defaults to one built from the mood and items. */
  label?: string;
  className?: string;
}

export function gouttiLabel(mood?: AvatarMood | null, wearable?: string | null, decor?: string | null) {
  const parts = ['Goutti'];
  if (mood) parts.push(`humeur ${MOOD_LABEL[mood]}`);
  const w = wearable ? findItem(wearable) : undefined;
  if (w) parts.push(`avec ${w.name.toLowerCase()}`);
  const d = decor ? findItem(decor) : undefined;
  if (d) parts.push(`dans le ${d.name.toLowerCase()}`);
  return parts.join(', ');
}

export function Goutti({ mood = null, wearable = null, decor = null, size = 160, bubble, label, className }: GouttiProps) {
  const layers = wearable ? WEARABLES[wearable as keyof typeof WEARABLES] : undefined;
  const decorSrc = decor ? DECOR_IMAGES[decor as keyof typeof DECOR_IMAGES] : undefined;
  const moodClass = mood ? ` goutti--${mood.toLowerCase()}` : '';
  return (
    <figure
      className={`goutti${decorSrc ? ' goutti--decor' : ''}${moodClass}${className ? ` ${className}` : ''}`}
      style={{ '--goutti-size': `${size}px` } as React.CSSProperties}
    >
      {bubble ? <figcaption className="goutti-bubble">{bubble}</figcaption> : null}
      <div className="goutti-stage" role="img" aria-label={label ?? gouttiLabel(mood, wearable, decor)}>
        {decorSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="goutti-decor" src={decorSrc} alt="" draggable={false} />
        ) : null}
        <div className="goutti-figure" data-wearable={wearable ?? undefined}>
          {layers?.back}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="goutti-body" src="/img/goutti.webp" alt="" width={561} height={720} draggable={false} />
          {layers?.front}
          {mood === 'FATIGUEE' ? (
            <svg className="goutti-sweat" viewBox="0 0 20 28" aria-hidden="true">
              <path d="M10 2c4 6 8 11 8 16a8 8 0 0 1-16 0c0-5 4-10 8-16z" fill="#bfe9ff" stroke="#229af1" strokeWidth="2" />
            </svg>
          ) : null}
        </div>
      </div>
    </figure>
  );
}
