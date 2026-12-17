'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { attachDevice, createSite, inviteAccount, revokeInvitation, setAccountRole } from '@/lib/server/admin';
import { accountOrThrow } from '@/lib/server/auth';
import { attempt, str, withParams } from '@/lib/server/attempt';
import { getDb } from '@/lib/server/db';

function back(anchor: string, error: string | null, ok: string): never {
  revalidatePath('/admin/accounts');
  redirect(withParams('/admin/accounts', { error, ok: error ? null : ok }) + `#${anchor}`);
}

/** €/m³ typed by a human → €/L stored in the database. */
const perLiter = (m3: string) => (m3.trim() ? String(Number(m3.trim().replace(',', '.')) / 1000) : '');

export async function createSiteAction(form: FormData) {
  const name = str(form, 'name');
  const error = await attempt(async () => {
    const account = await accountOrThrow(['ADMIN']);
    await createSite(getDb(), account, {
      name,
      type: str(form, 'type'),
      city: str(form, 'city'),
      priceWater: perLiter(str(form, 'price_water_m3')),
      priceEnergy: str(form, 'price_energy'),
    });
  });
  back('sites', error, `Site « ${name.trim()} » créé.`);
}

export async function attachDeviceAction(form: FormData) {
  const device = str(form, 'device');
  const site = str(form, 'site') || null;
  const error = await attempt(async () => {
    const account = await accountOrThrow(['ADMIN']);
    await attachDevice(getDb(), account, device, site);
  });
  back('sites', error, site ? `${device} rattaché ; son mode suit le type du site.` : `${device} détaché.`);
}

export async function inviteAction(form: FormData) {
  let result = { applied: false, email: '' };
  const error = await attempt(async () => {
    const account = await accountOrThrow(['ADMIN']);
    result = await inviteAccount(getDb(), account, { email: str(form, 'email'), role: str(form, 'role'), siteId: str(form, 'site') || null });
  });
  back(
    'access',
    error,
    result.applied
      ? `${result.email} avait déjà un compte : accès accordé immédiatement.`
      : `Invitation enregistrée pour ${result.email}. Envoie-lui le lien d’inscription ci-dessous.`,
  );
}

export async function revokeInvitationAction(form: FormData) {
  const error = await attempt(async () => {
    const account = await accountOrThrow(['ADMIN']);
    await revokeInvitation(getDb(), account, str(form, 'invitation'));
  });
  back('access', error, 'Invitation retirée.');
}

export async function setRoleAction(form: FormData) {
  const error = await attempt(async () => {
    const account = await accountOrThrow(['ADMIN']);
    await setAccountRole(getDb(), account, str(form, 'user'), str(form, 'role'), str(form, 'site') || null);
  });
  back('accounts', error, `Compte ${str(form, 'email')} mis à jour.`);
}
