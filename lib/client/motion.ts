'use client';

// Mouvement « à la Apple » : ressorts interruptibles (amortissement + temps de réponse),
// coupés net quand l'utilisateur demande moins d'animations (système ou panneau d'accessibilité).

import { useEffect, useRef, useState } from 'react';

export function reducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return document.documentElement.dataset.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Re-renders when the reduced-motion preference changes (system setting or the site panel). */
export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const update = () => setReduce(reducedMotion());
    update();
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener('change', update);
    addEventListener('wm:prefs', update);
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    return () => {
      mq.removeEventListener('change', update);
      removeEventListener('wm:prefs', update);
      obs.disconnect();
    };
  }, []);
  return reduce;
}

export interface SpringOptions {
  /** 1 = no overshoot, < 1 = bouncy. */
  damping?: number;
  /** Seconds to (roughly) settle. */
  response?: number;
}

/**
 * Imperative spring for gestures: `to()` changes the target, `kick()` adds velocity (a tap, a flick).
 * Both keep the motion going from where it is, so it can be interrupted at any time.
 */
export function createSpring(onUpdate: (x: number) => void, { damping = 1, response = 0.45 }: SpringOptions = {}) {
  let x = 0;
  let v = 0;
  let target = 0;
  let raf = 0;
  let last = 0;
  const stiffness = ((2 * Math.PI) / response) ** 2;
  const friction = (4 * Math.PI * damping) / response;
  const step = (now: number) => {
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    v += (-stiffness * (x - target) - friction * v) * dt;
    x += v * dt;
    if (Math.abs(v) < 0.01 && Math.abs(x - target) < 0.01) {
      x = target;
      v = 0;
      raf = 0;
      last = 0;
      onUpdate(x);
      return;
    }
    onUpdate(x);
    raf = requestAnimationFrame(step);
  };
  const run = () => {
    if (reducedMotion()) {
      x = target;
      v = 0;
      onUpdate(x);
      return;
    }
    if (!raf) raf = requestAnimationFrame(step);
  };
  return {
    to(t: number) {
      target = t;
      run();
    },
    kick(velocity: number) {
      v += velocity;
      run();
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

/**
 * Animates a number toward `target` with a spring. A new target keeps the current position and
 * velocity, so changes mid-flight never jump (interruptible).
 */
export function useSpring(target: number, { damping = 1, response = 0.45 }: SpringOptions = {}): number {
  const [value, setValue] = useState(target);
  const state = useRef({ x: target, v: 0, raf: 0, last: 0 });

  useEffect(() => {
    const s = state.current;
    cancelAnimationFrame(s.raf);
    if (reducedMotion()) {
      s.x = target;
      s.v = 0;
      setValue(target);
      return;
    }
    const stiffness = ((2 * Math.PI) / response) ** 2;
    const friction = (4 * Math.PI * damping) / response;
    const scale = Math.max(1, Math.abs(target - s.x));
    s.last = 0;
    const step = (now: number) => {
      const dt = s.last ? Math.min((now - s.last) / 1000, 1 / 30) : 1 / 60;
      s.last = now;
      s.v += (-stiffness * (s.x - target) - friction * s.v) * dt;
      s.x += s.v * dt;
      if (Math.abs(s.v) < 0.002 * scale && Math.abs(s.x - target) < 0.001 * scale) {
        s.x = target;
        s.v = 0;
        setValue(target);
        return;
      }
      setValue(s.x);
      s.raf = requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(s.raf);
  }, [target, damping, response]);

  return value;
}
