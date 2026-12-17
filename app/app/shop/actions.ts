'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { accountOrThrow } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { ApiError } from '@/lib/server/http';
import { equipItem, purchaseItem } from '@/lib/server/shop';

const back = (profile: string, params: Record<string, string>) => `/app/shop?${new URLSearchParams({ profile, ...params })}`;

async function run(form: FormData, fn: (profile: string, item: string) => Promise<string>) {
  const profile = String(form.get('profile') ?? '');
  const item = String(form.get('item') ?? '');
  let target: string;
  try {
    target = back(profile, { ok: await fn(profile, item) });
    revalidatePath('/app', 'layout');
  } catch (e) {
    if (!(e instanceof ApiError)) console.error(e);
    target = back(profile, { error: e instanceof ApiError ? e.message : 'Action impossible pour le moment.' });
  }
  redirect(target);
}

export async function buyAction(form: FormData) {
  await run(form, async (profile, item) => {
    const r = await purchaseItem(getDb(), await accountOrThrow(), profile, item);
    return `${r.item.name} acheté ! Il te reste ${r.coins} Water Coins.`;
  });
}

export async function equipAction(form: FormData) {
  await run(form, async (profile, item) => {
    const eq = await equipItem(getDb(), await accountOrThrow(), profile, item);
    return eq.wearable === item || eq.decor === item ? 'Équipé !' : 'Retiré.';
  });
}
