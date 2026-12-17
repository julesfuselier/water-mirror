'use server';

import { redirect } from 'next/navigation';
import { accountOrThrow } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { ApiError } from '@/lib/server/http';
import { pairDevice } from '@/lib/server/pairing';

export async function pairAction(form: FormData) {
  const code = String(form.get('code') ?? '');
  const device = String(form.get('device') ?? '');
  let ok = false;
  let message = 'Appairage impossible pour le moment.';
  try {
    const account = await accountOrThrow();
    await pairDevice(getDb(), account, code);
    ok = true;
  } catch (e) {
    if (e instanceof ApiError) message = e.message;
    else console.error(e);
  }
  if (ok) redirect('/app/dashboard?welcome=1');
  redirect(`/app/device/pair?${new URLSearchParams({ device, error: message })}`);
}
