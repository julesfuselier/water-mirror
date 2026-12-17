'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { accountOrThrow } from '@/lib/server/auth';
import { attempt, str, withParams } from '@/lib/server/attempt';
import { addResident, removeResident, resetResidentPin } from '@/lib/server/b2b';
import { getDb } from '@/lib/server/db';

export interface PinState {
  error?: string;
  pin?: string;
  who?: string;
}

// The PIN travels back in the action result only (never in a URL): shown once, then gone.

export async function addResidentAction(_prev: PinState, form: FormData): Promise<PinState> {
  const pseudo = str(form, 'pseudo').trim();
  const slot = str(form, 'slot');
  let pin = '';
  const error = await attempt(async () => {
    const account = await accountOrThrow(['MANAGER', 'ADMIN']);
    ({ pin } = await addResident(getDb(), account, str(form, 'device'), { pseudo, slot: slot ? Number(slot) : null, pin: str(form, 'pin') }));
  });
  if (error) return { error };
  revalidatePath('/b2b/rooms');
  return { pin, who: pseudo };
}

export async function resetPinAction(_prev: PinState, form: FormData): Promise<PinState> {
  let pin = '';
  const error = await attempt(async () => {
    const account = await accountOrThrow(['MANAGER', 'ADMIN']);
    ({ pin } = await resetResidentPin(getDb(), account, str(form, 'profile')));
  });
  return error ? { error } : { pin, who: str(form, 'name') };
}

export async function removeResidentAction(form: FormData) {
  const error = await attempt(async () => {
    const account = await accountOrThrow(['MANAGER', 'ADMIN']);
    await removeResident(getDb(), account, str(form, 'profile'));
  });
  revalidatePath('/b2b/rooms');
  redirect(withParams('/b2b/rooms', { site: str(form, 'site'), error, ok: error ? null : `${str(form, 'name')} a été retiré·e. Son historique est conservé.` }) + '#residents');
}
