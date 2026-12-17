import { param, type SearchParams } from '@/app/(auth)/auth-card';
import { Flash } from '@/components/pro/flash';
import { SITE_TYPE_LABEL } from '@/components/pro/site-header';
import { fmtDateTime, fmtRelative } from '@/lib/format';
import { firmwareVersions, fleet, ONLINE_WITHIN_HOURS, type FleetDevice } from '@/lib/server/admin';
import { requireAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { changeOccupantAction, updateDeviceAction } from './actions';
import './fleet.css';

export const metadata = { title: 'Flotte' };

const MODE_LABEL = { PARTICULIER: 'Particulier', INTERNAT: 'Internat', HOTEL: 'Hôtel' } as const;

function wifi(rssi: number | null) {
  if (rssi === null) return { text: '—', cls: '' };
  if (rssi >= -67) return { text: `${rssi} dBm · bon`, cls: 'chip-ok' };
  if (rssi >= -80) return { text: `${rssi} dBm · moyen`, cls: 'chip-warn' };
  return { text: `${rssi} dBm · faible`, cls: 'chip-danger' };
}

function battery(pct: number | null) {
  if (pct === null) return { text: '—', cls: '' };
  if (pct < 20) return { text: `${pct} % · faible`, cls: 'chip-danger' };
  if (pct < 40) return { text: `${pct} %`, cls: 'chip-warn' };
  return { text: `${pct} %`, cls: 'chip-ok' };
}

function DeviceCard({ d, versions, now }: { d: FleetDevice; versions: string[]; now: Date }) {
  const w = wifi(d.wifiRssi);
  const b = battery(d.batteryPct);
  return (
    <article className="card fleet-card" id={d.deviceId} aria-labelledby={`${d.deviceId}-title`}>
      <div className="fleet-main">
        <div className="fleet-id">
          <h2 id={`${d.deviceId}-title`} className="fleet-name">{d.deviceId}</h2>
          <span className={`chip ${d.online ? 'chip-ok' : 'chip-danger'}`}>
            <span aria-hidden="true">{d.online ? '●' : '○'}</span> {d.online ? 'En ligne' : 'Hors ligne'}
          </span>
        </div>
        <dl className="fleet-facts">
          <div>
            <dt>Site</dt>
            <dd title={d.siteType ? SITE_TYPE_LABEL[d.siteType] ?? d.siteType : undefined}>{d.siteName ?? <span className="muted">non rattaché</span>}</dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd>{MODE_LABEL[d.mode]}{d.label ? <span className="muted"> · {d.label}</span> : null}</dd>
          </div>
          <div>
            <dt>Dernier signal</dt>
            <dd title={d.lastSeenAt ? fmtDateTime(d.lastSeenAt) : undefined}>{d.lastSeenAt ? fmtRelative(d.lastSeenAt, now) : 'jamais'}</dd>
          </div>
          <div>
            <dt>Dernière douche</dt>
            <dd>{d.lastShowerAt ? fmtRelative(d.lastShowerAt, now) : '—'}</dd>
          </div>
          <div>
            <dt>Batterie</dt>
            <dd>{b.cls ? <span className={`chip ${b.cls}`}>{b.text}</span> : b.text}</dd>
          </div>
          <div>
            <dt>Wi-Fi</dt>
            <dd>{w.cls ? <span className={`chip ${w.cls}`}>{w.text}</span> : w.text}</dd>
          </div>
          <div>
            <dt>Firmware</dt>
            <dd>
              {d.firmwareVersion ?? '—'}
              {d.otaTargetVersion && d.otaTargetVersion !== d.firmwareVersion ? <span className="chip chip-info">→ {d.otaTargetVersion}</span> : null}
            </dd>
          </div>
          <div>
            <dt>Alertes 7 j</dt>
            <dd>{d.anomalies7d ? <span className="chip chip-warn">! {d.anomalies7d} anomalie{d.anomalies7d > 1 ? 's' : ''}</span> : <span className="muted">aucune</span>}</dd>
          </div>
        </dl>
      </div>

      <details className="disclosure fleet-manage">
        <summary>Gérer {d.deviceId}</summary>
        <div className="fleet-forms">
          <form action={updateDeviceAction} className="stack" style={{ gap: 10 }}>
            <input type="hidden" name="device" value={d.deviceId} />
            <div className="inline-form">
              <label className="field">
                <span>Mode</span>
                <select className="select" name="mode" defaultValue={d.mode}>
                  <option value="PARTICULIER">Particulier</option>
                  <option value="INTERNAT">Internat</option>
                  <option value="HOTEL">Hôtel / auberge</option>
                </select>
              </label>
              <label className="field">
                <span>Libellé</span>
                <input className="input input-sm" name="label" maxLength={40} defaultValue={d.label ?? ''} placeholder="Chambre 204" />
              </label>
              <label className="field" style={{ flex: '0 1 100px' }}>
                <span>Étage</span>
                <input className="input input-sm" name="floor" maxLength={20} defaultValue={d.floor ?? ''} />
              </label>
              <label className="field">
                <span>Mise à jour OTA</span>
                <select className="select" name="ota" defaultValue={d.otaTargetVersion ?? ''}>
                  <option value="">Aucune</option>
                  {versions.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </label>
              <button className="btn btn-sm btn-primary" type="submit">Enregistrer</button>
            </div>
            <p className="caption">
              Le changement de mode est envoyé au boîtier à sa prochaine connexion (config v{d.configVersion}). Code d’appairage :{' '}
              <code className="code">{d.pairingCode}</code> · QR : <code className="code">/d/{d.deviceId}</code> · {d.activeProfiles} profil{d.activeProfiles > 1 ? 's' : ''} actif{d.activeProfiles > 1 ? 's' : ''}
            </p>
          </form>

          <form action={changeOccupantAction} className="occupant">
            <input type="hidden" name="device" value={d.deviceId} />
            <p className="label">Changer d’occupant</p>
            <p className="caption">
              Désactive les profils du boîtier (leurs douches restent dans l’historique et les statistiques du site) et génère un nouveau code d’appairage.
            </p>
            <label className="check">
              <input type="checkbox" name="detach" defaultChecked={d.siteType === 'FOYER' || !d.siteId} /> Détacher aussi du site
            </label>
            <label className="check">
              <input type="checkbox" name="confirm" required /> Je confirme
            </label>
            <button className="btn btn-sm btn-danger" type="submit">Changer d’occupant</button>
          </form>
        </div>
      </details>
    </article>
  );
}

export default async function FleetPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const account = await requireAccount(['ADMIN'], '/admin/fleet');
  const db = getDb();
  const now = new Date();
  const [devices, versions] = await Promise.all([fleet(db, account, now), firmwareVersions(db)]);
  const online = devices.filter((d) => d.online).length;
  const lowBattery = devices.filter((d) => d.batteryPct !== null && d.batteryPct < 20).length;
  const alerts = devices.reduce((a, d) => a + d.anomalies7d, 0);

  return (
    <>
      <header className="page-header">
        <p className="eyebrow">Super-admin</p>
        <h1 className="title-1">Flotte du pilote</h1>
        <p>En ligne = un signal reçu depuis moins de {ONLINE_WITHIN_HOURS} h (douche ou signal de vie quotidien).</p>
      </header>
      <Flash ok={param(sp, 'ok')} error={param(sp, 'error')} />

      <section className="kpis" aria-label="État de la flotte" style={{ marginBottom: 16 }}>
        <div className="card kpi">
          <p className="label">En ligne</p>
          <p className="stat-value">{online}<small>/ {devices.length}</small></p>
        </div>
        <div className="card kpi">
          <p className="label">Hors ligne</p>
          <p className="stat-value">{devices.length - online}</p>
        </div>
        <div className="card kpi">
          <p className="label">Batterie faible</p>
          <p className="stat-value">{lowBattery}</p>
          <p className="caption">moins de 20 %</p>
        </div>
        <div className="card kpi">
          <p className="label">Anomalies capteur</p>
          <p className="stat-value">{alerts}</p>
          <p className="caption">7 derniers jours</p>
        </div>
      </section>

      {devices.length ? (
        <div className="stack fleet-list">
          {devices.map((d) => (
            <DeviceCard key={d.deviceId} d={d} versions={versions} now={now} />
          ))}
        </div>
      ) : (
        <p className="card secondary">Aucun boîtier. Provisionne-les avec <code className="code">npm run devices:provision</code>.</p>
      )}
    </>
  );
}
