'use client';

// Calculateur compact (portage du calculateur historique) : mêmes formules que le serveur
// (lib/domain/savings.ts) et mêmes constantes par défaut que la table settings (DEFAULT_SETTINGS).

import { useId, useState } from 'react';
import { costEur, energyKwh } from '@/lib/domain/savings';
import { DEFAULT_SETTINGS as S } from '@/lib/domain/settings';
import { fmtEur, fmtNumber } from '@/lib/format';
import { useSpring } from '@/lib/client/motion';

const FLOW = { classic: 12, eco: 7, unknown: 10 } as const; // L/min, as in the legacy calculator
type Head = keyof typeof FLOW;
const HEADS: { id: Head; label: string }[] = [
  { id: 'classic', label: 'Classique' },
  { id: 'eco', label: 'Économique' },
  { id: 'unknown', label: 'Je ne sais pas' },
];

const prices = { waterEurPerL: S.price_water_eur_per_l, energyEurPerKwh: S.price_energy_eur_per_kwh };
const showerCost = (liters: number) => costEur(liters, energyKwh(liters, S.ref_temp_c, S), prices);

export function estimate(minutes: number, head: Head, perWeek: number, people: number) {
  const liters = minutes * FLOW[head];
  const perShower = showerCost(liters);
  const showersPerYear = perWeek * 52 * people;
  const target = S.default_target_liters;
  const savedPerShower = Math.max(0, perShower - showerCost(Math.min(liters, target)));
  return {
    liters,
    perShower,
    yearEur: perShower * showersPerYear,
    yearLiters: liters * showersPerYear,
    vsReference: liters - S.ref_volume_l,
    targetSavingEur: savedPerShower * showersPerYear,
    targetSavingLiters: Math.max(0, liters - target) * showersPerYear,
  };
}

function Range({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="calc-field">
      <label htmlFor={id}>
        {label}
        <output htmlFor={id}>
          {value}
          {unit ? ` ${unit}` : ''}
        </output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
      />
    </div>
  );
}

export function SavingsCalculator() {
  const [minutes, setMinutes] = useState(8);
  const [head, setHead] = useState<Head>('classic');
  const [perWeek, setPerWeek] = useState(7);
  const [people, setPeople] = useState(1);
  const r = estimate(minutes, head, perWeek, people);

  const year = useSpring(r.yearEur, { damping: 0.9, response: 0.5 });
  const liters = useSpring(r.liters, { response: 0.4 });
  // Goutti leans as the bill climbs, upright when the shower is under the reference
  const lean = useSpring(Math.min(16, Math.max(0, (r.liters - S.ref_volume_l * 0.6) / 4)), { damping: 0.55, response: 0.6 });
  const headName = useId();

  return (
    <div className="calc">
      <form className="card calc-inputs" onSubmit={(e) => e.preventDefault()} aria-label="Vos habitudes de douche">
        <Range label="Durée d’une douche" value={minutes} min={1} max={25} unit="min" onChange={setMinutes} />
        <fieldset className="calc-field">
          <legend>Pommeau de douche</legend>
          <div className="chips">
            {HEADS.map((h) => (
              <label key={h.id}>
                <input type="radio" name={headName} value={h.id} checked={head === h.id} onChange={() => setHead(h.id)} />
                <span>{h.label}</span>
              </label>
            ))}
          </div>
          <p className="caption">Astuce : remplissez un seau pendant 10 secondes. Plus de 1,5 L ? Le pommeau est classique.</p>
        </fieldset>
        <Range label="Douches par semaine et par personne" value={perWeek} min={1} max={14} onChange={setPerWeek} />
        <Range label="Personnes dans le logement" value={people} min={1} max={8} onChange={setPeople} />
      </form>

      <section className="card card-brand calc-results" aria-labelledby="calc-result-title">
        <div className="calc-result-head">
          <div>
            <h3 id="calc-result-title" className="label">
              {people > 1 ? 'Les douches du foyer coûtent environ' : 'Vos douches coûtent environ'}
            </h3>
            <p className="hero-value num" aria-live="polite" aria-atomic="true">
              <span className="sr-only">{fmtEur(Math.round(r.yearEur))} par an</span>
              <span aria-hidden="true">
                {fmtNumber(Math.round(year))}
                <small>€/an</small>
              </span>
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="calc-mascot" src="/img/goutti.webp" alt="" width={94} height={120} style={{ transform: `rotate(${lean.toFixed(2)}deg)` }} />
        </div>
        <dl className="calc-stats">
          <div>
            <dt>par douche</dt>
            <dd className="num">{fmtEur(r.perShower)}</dd>
          </div>
          <div>
            <dt>L / douche</dt>
            <dd className="num">{fmtNumber(Math.round(liters))}</dd>
          </div>
          <div>
            <dt>L / an</dt>
            <dd className="num">{fmtNumber(Math.round(r.yearLiters / 100) * 100)}</dd>
          </div>
        </dl>
        <p className="calc-compare">
          {r.vsReference > 0
            ? `${fmtNumber(Math.round(r.vsReference))} L de plus que la douche de référence (${S.ref_volume_l} L).`
            : r.vsReference < 0
              ? `${fmtNumber(Math.round(-r.vsReference))} L de moins que la douche de référence (${S.ref_volume_l} L).`
              : `Pile la douche de référence (${S.ref_volume_l} L).`}
        </p>
        <p className="calc-saving">
          {r.targetSavingEur > 0.5
            ? `Avec l’objectif de départ de ${S.default_target_liters} L par douche, ce serait environ ${fmtEur(Math.round(r.targetSavingEur))} et ${fmtNumber(Math.round(r.targetSavingLiters / 100) * 100)} litres de moins par an.`
            : `Déjà sous l’objectif de départ de ${S.default_target_liters} L par douche. Bravo !`}
        </p>
        <p className="calc-method">
          Estimation avec les hypothèses du pilote : eau chauffée à {S.ref_temp_c} °C depuis {S.cold_water_temp_c} °C,{' '}
          {fmtNumber(S.price_water_eur_per_l * 1000, 1)} €/m³ d’eau, {fmtNumber(S.price_energy_eur_per_kwh, 2)} €/kWh (chauffe-eau électrique).
          Le coût réel dépend de votre commune et de votre contrat.
        </p>
      </section>
    </div>
  );
}
