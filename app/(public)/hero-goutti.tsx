'use client';

// Goutti dans la vitrine : il suit doucement le pointeur et saute quand on l'appuie.
// Ressorts interruptibles (un nouvel appui repart de la position et de la vitesse courantes).

import { useEffect, useRef } from 'react';
import { createSpring, reducedMotion } from '@/lib/client/motion';

export function HeroGoutti() {
  const button = useRef<HTMLButtonElement>(null);
  const img = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const el = img.current;
    const btn = button.current;
    if (!el || !btn) return;
    const pose = { y: 0, tilt: 0, squash: 0 };
    const paint = () => {
      el.style.transform = `translateY(${pose.y.toFixed(2)}px) rotate(${pose.tilt.toFixed(2)}deg) scale(${(1 + pose.squash).toFixed(4)}, ${(1 - pose.squash).toFixed(4)})`;
    };
    const y = createSpring((v) => ((pose.y = v), paint()), { damping: 0.55, response: 0.55 });
    const tilt = createSpring((v) => ((pose.tilt = v), paint()), { damping: 0.7, response: 0.6 });
    const squash = createSpring((v) => ((pose.squash = v), paint()), { damping: 0.4, response: 0.35 });

    const onMove = (e: PointerEvent) => {
      if (reducedMotion() || e.pointerType !== 'mouse') return;
      const r = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) / innerWidth;
      tilt.to(Math.max(-8, Math.min(8, dx * 18)));
    };
    const jump = () => {
      if (reducedMotion()) return;
      squash.kick(0.9);
      y.kick(-520);
    };
    addEventListener('pointermove', onMove, { passive: true });
    btn.addEventListener('click', jump);
    return () => {
      removeEventListener('pointermove', onMove);
      btn.removeEventListener('click', jump);
      y.stop();
      tilt.stop();
      squash.stop();
    };
  }, []);

  return (
    <button ref={button} type="button" className="hero-goutti" aria-label="Goutti, la mascotte Water Mirror : appuyez pour le faire sauter">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} src="/img/goutti.webp" alt="" width={561} height={720} draggable={false} />
    </button>
  );
}
