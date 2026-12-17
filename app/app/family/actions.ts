'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { accountOrThrow } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { addProfile, reassignShower, removeProfile, updateProfile } from '@/lib/server/household';
import { ApiError } from '@/lib/server/http';

const member = () => accountOrThrow(['MEMBER']);
const field = (form: FormData, k: string) => String(form.get(k) ?? '');

/** Runs a mutation, then redirects back to /app/family with ?ok= or ?error= (works without JavaScript). */
async function run(fn: () => Promise<unknown>, ok: string, anchor: string) {
  let message = 'Action impossible pour le moment.';
  let done = false;
  try {
    await fn();
    done = true;
  } catch (e) {
    if (e instanceof ApiError) message = e.message;
    else console.error(e);
  }
  revalidatePath('/app', 'layout');
  redirect(`/app/family?${new URLSearchParams(done ? { ok } : { error: message })}#${anchor}`);
}

const profileFields = (form: FormData) => ({
  displayName: field(form, 'displayName'),
  shortName: field(form, 'shortName'),
  role: field(form, 'role') as 'ADULTE' | 'ENFANT',
  targetLiters: field(form, 'targetLiters'),
});

export async function addProfileAction(form: FormData) {
  await run(async () => addProfile(getDb(), await member(), field(form, 'deviceId'), profileFields(form)), `${field(form, 'displayName').trim()} a rejoint le foyer. Le boîtier affichera son nom à la prochaine synchronisation.`, 'membres');
}

export async function updateProfileAction(form: FormData) {
  await run(async () => updateProfile(getDb(), await member(), field(form, 'profileId'), profileFields(form)), 'Profil mis à jour.', 'membres');
}

export async function removeProfileAction(form: FormData) {
  await run(async () => removeProfile(getDb(), await member(), field(form, 'profileId')), 'Profil retiré. Son historique est conservé et son bouton est libéré.', 'membres');
}

export async function reassignAction(form: FormData) {
  const profileId = field(form, 'profileId');
  await run(async () => reassignShower(getDb(), await member(), field(form, 'sessionUuid'), profileId || null), 'Douche réattribuée.', 'reattribution');
}
