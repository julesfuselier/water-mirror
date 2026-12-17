'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { changeOccupant, updateDevice } from '@/lib/server/admin';
import { accountOrThrow } from '@/lib/server/auth';
import { attempt, str, withParams } from '@/lib/server/attempt';
import { getDb } from '@/lib/server/db';

const back = (deviceId: string, error: string | null, ok: string) => {
  revalidatePath('/admin/fleet');
  redirect(withParams('/admin/fleet', { error, ok: error ? null : ok }) + `#${deviceId}`);
};

export async function updateDeviceAction(form: FormData) {
  const deviceId = str(form, 'device');
  const error = await attempt(async () => {
    const account = await accountOrThrow(['ADMIN']);
    await updateDevice(getDb(), account, deviceId, {
      mode: str(form, 'mode'),
      label: str(form, 'label'),
      floor: str(form, 'floor'),
      otaTargetVersion: str(form, 'ota'),
    });
  });
  back(deviceId, error, `${deviceId} mis à jour.`);
}

export async function changeOccupantAction(form: FormData) {
  const deviceId = str(form, 'device');
  const error = await attempt(async () => {
    const account = await accountOrThrow(['ADMIN']);
    await changeOccupant(getDb(), account, deviceId, { detach: form.get('detach') === 'on' });
  });
  back(deviceId, error, `${deviceId} : profils désactivés (historique conservé) et nouveau code d’appairage généré.`);
}
