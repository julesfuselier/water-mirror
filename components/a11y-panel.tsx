'use client';

// Panneau « Affichage et accessibilité », repris du site historique (legacy a11y.js + prefs.js).
// Mêmes clés `wm_prefs` dans localStorage, appliquées avant le premier rendu par le script de app/layout.tsx.
// <dialog> natif : piège du focus, Échap pour fermer, retour du focus au bouton.

import { useEffect, useRef, useState } from 'react';
import { Icon } from './icon';
import './a11y-panel.css';

type Theme = 'light' | 'dark' | 'auto';
type TextSize = 'm' | 'l' | 'xl';
interface Prefs {
  theme: Theme;
  text: TextSize;
  cvd: boolean;
  dys: boolean;
  motion: boolean;
  contrast: boolean;
}

const KEY = 'wm_prefs';
const DEFAULTS: Prefs = { theme: 'light', text: 'm', cvd: false, dys: false, motion: false, contrast: false };
const LEXEND = 'https://fonts.googleapis.com/css2?family=Lexend:wght@400..700&display=swap';

const SWITCHES: { key: 'cvd' | 'dys' | 'motion' | 'contrast'; title: string; text: string }[] = [
  { key: 'cvd', title: 'Couleurs pour daltoniens', text: 'Remplace le vert et le rouge par du bleu et de l’orange, et ajoute des motifs.' },
  { key: 'dys', title: 'Lecture facilitée', text: 'Police plus lisible, lettres et lignes plus espacées, pas d’italique. Pensé pour la dyslexie et la dysorthographie.' },
  { key: 'motion', title: 'Réduire les animations', text: 'Supprime les mouvements et les effets de rebond.' },
  { key: 'contrast', title: 'Contraste renforcé', text: 'Textes plus foncés et contours plus marqués.' },
];

function readPrefs(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? 'null') };
  } catch {
    return { ...DEFAULTS };
  }
}

function applyPrefs(p: Prefs) {
  const d = document.documentElement.dataset;
  d.theme = p.theme;
  d.text = p.text;
  if (p.cvd) d.cvd = 'on';
  else delete d.cvd;
  if (p.dys) d.dys = 'on';
  else delete d.dys;
  if (p.motion) d.motion = 'reduce';
  else delete d.motion;
  if (p.contrast) d.contrast = 'more';
  else delete d.contrast;
  if (p.dys && !document.getElementById('font-lexend')) {
    document.head.append(Object.assign(document.createElement('link'), { id: 'font-lexend', rel: 'stylesheet', href: LEXEND }));
  }
  const dark = p.theme === 'dark' || (p.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  document.head.append(Object.assign(document.createElement('meta'), { name: 'theme-color', content: dark ? '#000000' : '#f4f7fb' }));
  window.dispatchEvent(new CustomEvent('wm:prefs', { detail: p }));
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const id = `seg-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="setting">
      <p className="headline" id={id}>
        {label}
      </p>
      <div className="segmented a11y-segmented" role="group" aria-labelledby={id}>
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function A11yPanel() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);

  useEffect(() => setPrefs(readPrefs()), []);

  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* stockage indisponible : l'effet vaut pour la page en cours */
    }
    applyPrefs(next);
    setPrefs(next);
  };

  const reset = () => {
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    applyPrefs(DEFAULTS);
    setPrefs(DEFAULTS);
  };

  const open = () => {
    setPrefs(readPrefs());
    dialog.current?.showModal();
  };
  const close = () => dialog.current?.close();

  return (
    <>
      <button className="a11y-button" type="button" onClick={open} aria-label="Affichage et accessibilité" title="Affichage et accessibilité" aria-haspopup="dialog">
        <Icon name="access" />
      </button>
      <dialog
        ref={dialog}
        className="a11y-dialog"
        aria-labelledby="a11y-title"
        onClick={(e) => {
          if (e.target === dialog.current) close(); // clic sur le fond
        }}
      >
        <div className="a11y-body">
          <div className="a11y-head">
            <h2 className="title-2" id="a11y-title">
              Affichage et accessibilité
            </h2>
            <button type="button" className="a11y-close" onClick={close} aria-label="Fermer">
              <span aria-hidden="true">×</span>
            </button>
          </div>

          <Segmented
            label="Thème"
            value={prefs.theme}
            options={[['light', 'Clair'], ['dark', 'Sombre'], ['auto', 'Auto']]}
            onChange={(theme) => update({ theme })}
          />
          <Segmented
            label="Taille du texte"
            value={prefs.text}
            options={[['m', 'Normale'], ['l', 'Grande'], ['xl', 'Très grande']]}
            onChange={(text) => update({ text })}
          />

          {SWITCHES.map((s) => (
            <div className="setting" key={s.key}>
              <div className="setting-row">
                <div>
                  <label className="headline" htmlFor={`pref-${s.key}`}>
                    {s.title}
                  </label>
                  <p className="caption" id={`pref-${s.key}-desc`}>
                    {s.text}
                  </p>
                </div>
                <span className="switch">
                  <input
                    type="checkbox"
                    role="switch"
                    id={`pref-${s.key}`}
                    aria-describedby={`pref-${s.key}-desc`}
                    checked={prefs[s.key]}
                    onChange={(e) => update({ [s.key]: e.target.checked })}
                  />
                  <span />
                </span>
              </div>
            </div>
          ))}

          <div className="a11y-actions">
            <button type="button" className="btn btn-plain" onClick={reset}>
              Réinitialiser
            </button>
            <button type="button" className="btn btn-primary" onClick={close}>
              Terminé
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
