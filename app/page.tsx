// Vitrine provisoire : les espaces arrivent phase par phase (voir README).
export default function Home() {
  return (
    <main style={{ fontFamily: 'system-ui', padding: 32 }}>
      <h1>Water Mirror — plateforme pilote</h1>
      <p>API boîtier en service : POST /api/v1/sessions, GET /api/v1/devices/&#123;id&#125;/config, POST /api/v1/devices/&#123;id&#125;/heartbeat.</p>
    </main>
  );
}
