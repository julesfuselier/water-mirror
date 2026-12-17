'use server';

import { redirect } from 'next/navigation';
import { currentAccount } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { DELETE_CONFIRMATION, deleteAccountData } from '@/lib/server/privacy';

export interface DeletionState {
  error?: string;
  needLogin?: boolean;
}

export async function deleteMyData(_prev: DeletionState, form: FormData): Promise<DeletionState> {
  if (String(form.get('confirm') ?? '').trim() !== DELETE_CONFIRMATION) {
    return { error: `Tapez ${DELETE_CONFIRMATION} en majuscules pour confirmer.` };
  }
  const account = await currentAccount().catch(() => null);
  if (!account) return { error: 'Connectez-vous d’abord au compte à supprimer.', needLogin: true };

  try {
    await deleteAccountData(getDb(), account);
  } catch (e) {
    console.error(e);
    return { error: 'La suppression a échoué. Réessayez dans un instant ou écrivez-nous.' };
  }
  try {
    const { createSupabaseServerClient } = await import('@/lib/server/supabase');
    await (await createSupabaseServerClient()).auth.signOut();
  } catch {
    // no Supabase configured (local development): nothing to sign out from
  }
  redirect('/legal/supprime');
}
