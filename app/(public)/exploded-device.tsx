'use client';

// Vue éclatée pilotée par le défilement : le boîtier arrive fermé et s'ouvre de l'intérieur.
// Portage fidèle de legacy/public/assets/js/explode.js (constantes réglées avec l'équipe : ne pas
// les modifier sans revoir l'animation). Les pièces ont été découpées dans /img/device_hero.webp ;
// leurs positions sont des fractions de cette image 1024 × 1024.

import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '@/lib/client/motion';

interface Part {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  from: number;
  to: number;
  dy?: number;
  label?: string;
}

const PARTS: Part[] = [
  // name, box in the exploded picture, stacking order when closed, opening window [from, to], label
  { name: 'capot', x: 0.8018, y: 0.043, w: 0.1406, h: 0.4072, z: 1, from: 0.0, to: 0.55, label: 'Capot' },
  { name: 'coque', x: 0.623, y: 0.0381, w: 0.167, h: 0.4277, z: 2, from: 0.08, to: 0.62, label: 'Coque' },
  { name: 'support', x: 0.4404, y: 0.04, w: 0.1416, h: 0.0859, z: 3, from: 0.22, to: 0.78 },
  { name: 'batterie', x: 0.4863, y: 0.1377, w: 0.0752, h: 0.2588, z: 4, from: 0.28, to: 0.86 },
  { name: 'ressort', x: 0.4521, y: 0.2305, w: 0.0215, h: 0.0703, z: 4, from: 0.32, to: 0.9 },
  { name: 'carte', x: 0.3096, y: 0.0615, w: 0.1201, h: 0.3711, z: 5, from: 0.16, to: 0.74, label: 'Carte ESP32' },
  { name: 'ecran', x: 0.0801, y: 0.042, w: 0.1885, h: 0.4365, z: 6, from: 0.0, to: 0.58, label: 'Écran' },
  { name: 'debitmetre', x: 0.4121, y: 0.419, w: 0.1787, h: 0.581, z: 0, from: 0.05, to: 0.6, dy: -0.075, label: 'Débitmètre' },
];

const CLOSED_X = 0.5; // every part is centred here when the device is closed
const LABEL_ROW = 0.495;
const CROP = 0.66; // visible picture height / width, must match --crop on .explode-stage
const OPEN_DISTANCE = 0.55; // share of the screen height to scroll to open the device fully
const SMOOTHING = 0.08; // seconds: how softly the parts follow the scroll
const LABELS_AT = 0.85;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function ExplodedDevice() {
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const imgs = useRef<(HTMLImageElement | null)[]>([]);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (!ready) return;
    let target = 0;
    let shown = 0;
    let raf = 0;
    let last = 0;

    function draw(progress: number) {
      const size = stage.current?.clientWidth ?? 0;
      PARTS.forEach((p, i) => {
        const img = imgs.current[i];
        if (!img) return;
        const e = easeInOut(clamp01((progress - p.from) / (p.to - p.from)));
        const closed = 1 - e;
        const dx = CLOSED_X - (p.x + p.w / 2);
        const tx = dx * size * closed;
        const ty = (p.dy ?? 0) * size * closed;
        // a hint of depth: parts sit slightly smaller while packed inside
        const scale = 0.94 + 0.06 * e;
        img.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        labels.current[i]?.classList.toggle('show', progress > LABELS_AT);
      });
      if (hint.current) hint.current.style.opacity = progress > 0.04 ? '0' : '1';
    }

    // Progress starts the moment the stage pins under the top bar and ends after OPEN_DISTANCE of a
    // screen; the section is taller than that so the open device stays pinned a moment afterwards.
    function readScroll() {
      if (!section.current || !sticky.current) return;
      const pinTop = parseFloat(getComputedStyle(sticky.current).top) || 0;
      const scrolled = pinTop - section.current.getBoundingClientRect().top;
      target = clamp01(scrolled / (innerHeight * OPEN_DISTANCE));
    }

    // Frame-rate independent smoothing (same feel at 60 Hz and 120 Hz)
    function tick(now: number) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
      last = now;
      shown += (target - shown) * (1 - Math.exp(-dt / SMOOTHING));
      if (Math.abs(target - shown) < 0.001) shown = target;
      draw(shown);
      if (shown === target) {
        raf = 0;
        last = 0;
      } else {
        raf = requestAnimationFrame(tick);
      }
    }

    function onScroll() {
      if (reducedMotion()) {
        cancelAnimationFrame(raf);
        raf = 0;
        target = shown = 1;
        draw(1);
        return;
      }
      readScroll();
      if (!raf) raf = requestAnimationFrame(tick);
    }

    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    addEventListener('wm:prefs', onScroll);
    mq.addEventListener('change', onScroll);
    onScroll();
    shown = target;
    draw(shown);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener('scroll', onScroll);
      removeEventListener('resize', onScroll);
      removeEventListener('wm:prefs', onScroll);
      mq.removeEventListener('change', onScroll);
    };
  }, [ready]);

  return (
    <section ref={section} className={`explode${ready ? ' explode-ready' : ''}`} aria-labelledby="explode-title">
      <h2 id="explode-title" className="sr-only">
        Le boîtier Water Mirror, pièce par pièce
      </h2>
      <div ref={sticky} className="explode-sticky">
        <div ref={stage} className="explode-stage">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="explode-fallback"
            src="/img/device_hero.webp"
            alt="Vue éclatée du boîtier Water Mirror : écran, carte ESP32, batterie, coque, capot et débitmètre"
            width={1024}
            height={1024}
          />
          {ready ? (
            <>
              <p className="sr-only">
                Vue éclatée du boîtier Water Mirror : écran, carte ESP32, batterie, coque, capot et débitmètre.
              </p>
              {PARTS.map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={p.name}
                  ref={(el) => {
                    imgs.current[i] = el;
                  }}
                  src={`/img/explode/${p.name}.webp`}
                  alt=""
                  decoding="async"
                  draggable={false}
                  className={p.name === 'debitmetre' ? 'explode-part is-pipe' : 'explode-part'}
                  style={{
                    left: `${p.x * 100}%`,
                    top: `${(p.y / CROP) * 100}%`,
                    width: `${p.w * 100}%`,
                    height: `${(p.h / CROP) * 100}%`,
                    zIndex: p.z,
                  }}
                />
              ))}
              {PARTS.map((p, i) => {
                if (!p.label) return null;
                const isPipe = p.name === 'debitmetre';
                return (
                  <span
                    key={`l-${p.name}`}
                    aria-hidden="true"
                    ref={(el) => {
                      labels.current[i] = el;
                    }}
                    className="explode-label"
                    style={{
                      left: `${(isPipe ? p.x + p.w + 0.07 : p.x + p.w / 2) * 100}%`,
                      top: `${((isPipe ? p.y + 0.165 : LABEL_ROW) / CROP) * 100}%`, // one shared baseline under the device
                    }}
                  >
                    {p.label}
                  </span>
                );
              })}
            </>
          ) : null}
        </div>
        <p ref={hint} className="explode-hint caption">
          Faites défiler pour ouvrir le boîtier
        </p>
      </div>
    </section>
  );
}
