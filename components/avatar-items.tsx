// Illustrations des accessoires de Goutti (originales, SVG). La couronne et les décors sont des images
// (public/img/shop). Les positions sont en % de l'image de Goutti (561 × 720).

import type { ReactNode } from 'react';
import type { ShopItemId } from '@/lib/domain/shop';

function Bonnet() {
  return (
    <svg viewBox="0 0 120 64" className="gi gi-bonnet" aria-hidden="true">
      <defs>
        <linearGradient id="gi-bonnet" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ff7a59" />
          <stop offset="1" stopColor="#e8483a" />
        </linearGradient>
      </defs>
      <path d="M6 58C4 26 28 4 60 4s56 22 54 54c-16 4-36 6-54 6S22 62 6 58z" fill="url(#gi-bonnet)" />
      <path d="M60 4c-6 18-7 38-6 59M60 4c6 18 7 38 6 59" stroke="#fff" strokeWidth="4" fill="none" opacity=".9" />
      <path d="M6 58c16 4 36 6 54 6s38-2 54-6" stroke="#c23a2c" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M22 22c7-9 16-13 26-14" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" opacity=".35" fill="none" />
    </svg>
  );
}

function Lunettes() {
  return (
    <svg viewBox="0 0 160 40" className="gi gi-lunettes" aria-hidden="true">
      <path d="M2 18c10-2 18-3 26-3M132 15c8 0 16 1 26 3" stroke="#1d2b3a" strokeWidth="6" strokeLinecap="round" fill="none" />
      <rect x="26" y="3" width="108" height="34" rx="16" fill="#ffc83d" />
      <rect x="32" y="8" width="44" height="24" rx="11" fill="#7fe3f0" fillOpacity=".55" stroke="#1d2b3a" strokeWidth="2.5" />
      <rect x="84" y="8" width="44" height="24" rx="11" fill="#7fe3f0" fillOpacity=".55" stroke="#1d2b3a" strokeWidth="2.5" />
      <path d="M40 14l10-3M92 14l10-3" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <rect x="76" y="15" width="8" height="8" rx="3" fill="#e0a920" />
    </svg>
  );
}

// The ring goes around Goutti's waist: back half drawn behind the body, front half in front.
function BoueeBack() {
  return (
    <svg viewBox="0 0 200 70" className="gi gi-bouee-back" aria-hidden="true">
      <path d="M14 36C14 18 54 6 100 6s86 12 86 30" stroke="#e6403a" strokeWidth="20" fill="none" strokeLinecap="round" />
    </svg>
  );
}
function BoueeFront() {
  return (
    <svg viewBox="0 0 200 70" className="gi gi-bouee-front" aria-hidden="true">
      <defs>
        <pattern id="gi-stripes" width="44" height="70" patternUnits="userSpaceOnUse">
          <rect width="22" height="70" fill="#ff5a4e" />
          <rect x="22" width="22" height="70" fill="#ffffff" />
        </pattern>
      </defs>
      <path d="M14 36c0 16 40 28 86 28s86-12 86-28" stroke="url(#gi-stripes)" strokeWidth="20" fill="none" strokeLinecap="round" />
      <path d="M30 46c20 9 46 12 70 12" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".5" fill="none" />
    </svg>
  );
}

function Couronne() {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/img/shop/couronne.webp" alt="" className="gi gi-couronne" width={320} height={279} draggable={false} />;
}

/** Layers of a wearable: `back` sits behind Goutti, `front` on top. */
export const WEARABLES: Partial<Record<ShopItemId, { back?: ReactNode; front: ReactNode }>> = {
  bonnet: { front: <Bonnet /> },
  lunettes: { front: <Lunettes /> },
  bouee: { back: <BoueeBack />, front: <BoueeFront /> },
  couronne: { front: <Couronne /> },
};

export const DECOR_IMAGES: Partial<Record<ShopItemId, string>> = {
  'decor-plage': '/img/shop/decor-plage.webp',
  'decor-foret': '/img/shop/decor-foret.webp',
  'decor-abysses': '/img/shop/decor-abysses.webp',
  'decor-espace': '/img/shop/decor-espace.webp',
};
