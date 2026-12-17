'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { accountOrThrow } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { ApiError } from '@/lib/server/http';
import { setInterfaceMode } from '@/lib/server/shop';

export async function setModeAction(form: FormData) {
  const mode = form.get('mode') === 'LUDIQUE' ? 'LUDIQUE' : 'PRO';
  let target = `/app/settings?saved=${mode}`;
  try {
    await setInterfaceMode(getDb(), await accountOrThrow(), mode);
    revalidatePath('/app', 'layout'); // the skin lives in the /app layout
  } catch (e) {
    if (!(e instanceof ApiError)) console.error(e);
    target = `/app/settings?${new URLSearchParams({ error: e instanceof ApiError ? e.message : 'Changement impossible pour le moment.' })}`;
  }
  redirect(target);
}
