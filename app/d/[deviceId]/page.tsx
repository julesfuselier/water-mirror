// Cible du QR code collé sur chaque boîtier : app.watermirror.fr/d/WM-04.
// Hôtel : écran invité sans compte. Sinon : appairage (via connexion si besoin).

import { notFound, redirect } from 'next/navigation';
import { getDb } from '@/lib/server/db';

export default async function DeviceQr({ params }: { params: Promise<{ deviceId: string }> }) {
  const { deviceId } = await params;
  const id = deviceId.toUpperCase();
  if (!/^WM-[0-9]{2}$/.test(id)) notFound();
  const [device] = await getDb().query<{ mode: string }>('select mode from devices where device_id = $1', [id]);
  if (!device) notFound();
  if (device.mode === 'HOTEL') redirect(`/guest/${id}`);
  if (device.mode === 'INTERNAT') redirect(`/resident/${id}`);
  redirect(`/app/device/pair?device=${id}`);
}
