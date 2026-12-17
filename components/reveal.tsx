'use client';

// Apparition au défilement des éléments `.reveal` (styles dans app/globals.css).
// Sans JavaScript ou avec le mouvement réduit, tout est visible tout de suite.

import { useEffect } from 'react';

export function RevealOnScroll() {
  useEffect(() => {
    const root = document.documentElement;
    const items = Array.from(document.querySelectorAll<HTMLElement>('.reveal'));
    // anything already on screen stays put; only what is below the fold animates in
    for (const el of items) if (el.getBoundingClientRect().top < innerHeight) el.classList.add('visible');
    root.classList.add('reveal-ready');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('visible');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    for (const el of items) if (!el.classList.contains('visible')) io.observe(el);
    return () => {
      io.disconnect();
      root.classList.remove('reveal-ready');
    };
  }, []);
  return null;
}
