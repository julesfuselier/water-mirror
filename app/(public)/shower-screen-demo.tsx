'use client';

// Démonstration de l'écran du boîtier (CDC §7.2, thème « Clean ») : le volume monte, l'anneau
// passe du bleu à l'orange puis au rouge selon l'objectif, puis le bilan s'affiche.
// Simple illustration de l'interface : aucune donnée réelle. Figée quand le mouvement est réduit.

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/lib/client/motion';

const TARGET = 35;
const END = 31.6; // the demo shower ends just under the target
const FLOW_LPS = 0.16; // ~9.6 L/min
const RING = 2 * Math.PI * 42;

type Phase = 'shower' | 'summary';

function color(ratio: number) {
  if (ratio < 0.75) return 'var(--screen-ok)';
  if (ratio < 1) return 'var(--screen-warn)';
  return 'var(--screen-over)';
}

const mmss = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function ShowerScreenDemo() {
  const reduce = useReducedMotion();
  const [liters, setLiters] = useState(18.4); // static frame = the example of CDC §7.2
  const [phase, setPhase] = useState<Phase>('shower');
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduce) {
      setLiters(18.4);
      setPhase('shower');
      return;
    }
    let raf = 0;
    let visible = false;
    let start = 0;
    let pausedAt = 0;
    const SHOWER_S = END / FLOW_LPS / 12; // time-lapse: 12× faster than real life
    const SUMMARY_S = 3.2;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = (now - start) / 1000;
      if (t < SHOWER_S) {
        setPhase('shower');
        setLiters((t / SHOWER_S) * END);
      } else if (t < SHOWER_S + SUMMARY_S) {
        setPhase('summary');
        setLiters(END);
      } else {
        start = now;
      }
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !visible) {
        visible = true;
        if (pausedAt && start) start += performance.now() - pausedAt;
        raf = requestAnimationFrame(tick);
      } else if (!e.isIntersecting && visible) {
        visible = false;
        pausedAt = performance.now();
        cancelAnimationFrame(raf);
      }
    });
    if (root.current) io.observe(root.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [reduce]);

  const ratio = liters / TARGET;
  const seconds = (liters / FLOW_LPS);
  const temp = 36.5 + Math.min(1, liters / 6) * 0.8;

  return (
    <div ref={root} className="screen-demo" role="img" aria-label="Illustration de l’écran du boîtier pendant la douche : volume en litres au centre, température et durée en haut, anneau de progression vers l’objectif.">
      <div className="screen-device" aria-hidden="true">
        <div className="screen">
          {phase === 'shower' ? (
            <>
              <div className="screen-top num">
                <span>{temp.toFixed(1).replace('.', ',')} °C</span>
                <span>{mmss(seconds)}</span>
              </div>
              <svg className="screen-ring" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" className="screen-ring-track" />
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  className="screen-ring-fill"
                  style={{ stroke: color(ratio), strokeDasharray: RING, strokeDashoffset: RING * (1 - Math.min(1, ratio)) }}
                />
              </svg>
              <div className="screen-value num">
                <strong>{liters.toFixed(1).replace('.', ',')}</strong>
                <span>litres</span>
              </div>
              <div className="screen-bottom">objectif {TARGET} L</div>
            </>
          ) : (
            <div className="screen-summary">
              <span className="screen-check">✓</span>
              <strong className="num">{END.toFixed(1).replace('.', ',')} L</strong>
              <span>Objectif tenu</span>
              <span className="screen-qr" />
            </div>
          )}
        </div>
        <span className="screen-button" />
      </div>
    </div>
  );
}
