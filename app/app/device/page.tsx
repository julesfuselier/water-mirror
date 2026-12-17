import Link from 'next/link';
import { Icon } from '@/components/icon';
import { deviceStatus, formatPairingCode, OFFLINE_AFTER_HOURS, wifiQuality } from '@/lib/domain/insights';
import { fmtDateTime, fmtRelative } from '@/lib/format';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { FEEDBACK_CATEGORIES, loadHousehold, type HouseholdDevice } from '@/lib/server/household';
import { FormFeedback, Meter, NoHome, param, type SearchParams } from '../_components/ui';
import { feedbackAction } from './actions';
import './device.css';

export const metadata = { title: 'Boîtier' };

const STATUS = {
  online: { text: 'En ligne', dot: 'online' },
  offline: { text: 'Hors ligne', dot: 'offline' },
  never: { text: 'Jamais connecté', dot: '' },
} as const;

function WifiBars({ bars }: { bars: number }) {
  return (
    <svg className="wifi-bars" viewBox="0 0 20 16" width="20" height="16" aria-hidden="true">
      {[1, 2, 3, 4].map((b) => (
        <rect key={b} x={(b - 1) * 5} y={16 - b * 4} width="3.5" height={b * 4} rx="1" className={b <= bars ? 'on' : ''} />
      ))}
    </svg>
  );
}

function DeviceCard({ d, now }: { d: HouseholdDevice; now: Date }) {
  const status = deviceStatus(d.last_seen_at, now);
  const wifi = wifiQuality(d.wifi_rssi);
  const lowBattery = d.battery_pct !== null && d.battery_pct < 20;
  return (
    <section className="card device-card" aria-labelledby={`dev-${d.device_id}`}>
      <div className="device-head">
        <div>
          <h2 className="title-2" id={`dev-${d.device_id}`}>
            {d.device_id}
          </h2>
          {d.label ? <p className="secondary">{d.label}</p> : null}
        </div>
        <span className={`status status-${status}`}>
          <span className={`dot ${STATUS[status].dot}`} aria-hidden="true" />
          {STATUS[status].text}
        </span>
      </div>
      <dl className="list device-facts">
        <div className="list-row">
          <dt className="grow secondary">Dernière synchronisation</dt>
          <dd>
            {d.last_seen_at ? (
              <time dateTime={d.last_seen_at.toISOString()} title={fmtDateTime(d.last_seen_at)}>
                {fmtRelative(d.last_seen_at, now)}
              </time>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div className="list-row">
          <dt className="grow secondary">Batterie</dt>
          <dd className="battery">
            {d.battery_pct === null ? (
              '—'
            ) : (
              <>
                <span className="num">
                  {d.battery_pct} %{lowBattery ? ' · faible' : ''}
                </span>
                <Meter value={d.battery_pct} max={100} label="Niveau de batterie" />
              </>
            )}
          </dd>
        </div>
        <div className="list-row">
          <dt className="grow secondary">Wi-Fi</dt>
          <dd className="wifi">
            {wifi ? (
              <>
                <WifiBars bars={wifi.bars} />
                {wifi.label} <span className="caption num">({d.wifi_rssi} dBm)</span>
              </>
            ) : (
              '—'
            )}
          </dd>
        </div>
        <div className="list-row">
          <dt className="grow secondary">Logiciel</dt>
          <dd className="num">{d.firmware_version ? `v${d.firmware_version}` : '—'}</dd>
        </div>
      </dl>
      {status === 'offline' ? (
        <p className="notice device-warning">
          Aucune nouvelle du boîtier depuis plus de {OFFLINE_AFTER_HOURS} h. Vérifie qu’il est allumé et que le Wi-Fi de la maison fonctionne : les douches
          restent en mémoire et seront envoyées au retour du réseau.
        </p>
      ) : null}
      <div className="pairing">
        <p className="label">Code d’invitation</p>
        <p className="pairing-code num" aria-label={`Code ${d.pairing_code.split('').join(' ')}`}>
          {formatPairingCode(d.pairing_code)}
        </p>
        <p className="caption">
          Un proche crée son compte puis saisit ce code dans « Relier un boîtier » pour rejoindre le foyer et suivre ses propres douches.
        </p>
      </div>
    </section>
  );
}

export default async function DevicePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(undefined, '/app/device');
  const home = await loadHousehold(getDb(), account);
  if (!home) return <NoHome title="Boîtier" />;
  const now = new Date();
  const sent = param(sp, 'sent') === '1';
  const myDevice = home.mine[0]?.device_id ?? home.devices[0]?.device_id;

  return (
    <div className="stack device-page">
      <header className="page-header page-header-row">
        <div>
          <h1 className="title-1">{home.devices.length > 1 ? 'Mes boîtiers' : 'Mon boîtier'}</h1>
          <p>État technique et avis sur le pilote.</p>
        </div>
        <Link className="btn btn-sm" href="/app/device/pair">
          <Icon name="plus" /> Relier un boîtier
        </Link>
      </header>

      <div className="grid grid-2">
        {home.devices.map((d) => (
          <DeviceCard key={d.device_id} d={d} now={now} />
        ))}
        {home.devices.length === 1 ? (
          <div className="device-visual">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/img/boitier1.webp" alt="Le boîtier Water Mirror sous plusieurs angles" width={560} height={220} />
          </div>
        ) : null}
      </div>

      <section className="card" aria-labelledby="feedback-title" id="avis">
        <h2 className="headline" id="feedback-title">
          Ton avis de testeur
        </h2>
        <p className="secondary feedback-intro">Une mesure étrange, un bug, une idée ? Chaque retour aide à préparer la suite du pilote.</p>
        {sent ? (
          <p className="notice" role="status">
            <Icon name="check" size={18} /> Merci ! Ton avis a bien été envoyé à l’équipe Water Mirror.
          </p>
        ) : (
          <FormFeedback error={param(sp, 'error')} />
        )}
        <form className="form feedback-form" action={feedbackAction}>
          {home.devices.length > 1 ? (
            <label className="field">
              <span>Boîtier</span>
              <select className="input" name="deviceId" defaultValue={myDevice}>
                {home.devices.map((d) => (
                  <option key={d.device_id} value={d.device_id}>
                    {d.device_id}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <input type="hidden" name="deviceId" value={myDevice} />
          )}
          <fieldset className="field stars">
            <legend>Note globale</legend>
            <div className="stars-row">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className="star">
                  <input type="radio" name="rating" value={n} id={`star-${n}`} />
                  <label htmlFor={`star-${n}`} title={`${n} sur 5`}>
                    <Icon name="star" size={30} />
                    <span className="sr-only">
                      {n} étoile{n > 1 ? 's' : ''} sur 5
                    </span>
                  </label>
                </span>
              ))}
            </div>
          </fieldset>
          <label className="field">
            <span>Sujet</span>
            <select className="input" name="category" defaultValue="general">
              {Object.entries(FEEDBACK_CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Commentaire</span>
            <textarea
              className="input"
              name="comment"
              maxLength={4000}
              placeholder="Par exemple : le capteur met quelques secondes à détecter l’eau…"
            />
          </label>
          <button className="btn btn-primary" type="submit">
            Envoyer
          </button>
        </form>
      </section>
    </div>
  );
}
