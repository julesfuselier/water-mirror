'use server';

import { redirect } from 'next/navigation';
import { accountOrThrow } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { submitFeedback } from '@/lib/server/household';
import { ApiError } from '@/lib/server/http';

export async function feedbackAction(form: FormData) {
  const field = (k: string) => String(form.get(k) ?? '');
  let error: string | null = 'Envoi impossible pour le moment.';
  try {
    const account = await accountOrThrow(['MEMBER']);
    await submitFeedback(getDb(), account, {
      deviceId: field('deviceId'),
      rating: field('rating'),
      category: field('category') as 'general',
      comment: field('comment'),
    });
    error = null;
  } catch (e) {
    if (e instanceof ApiError) error = e.message;
    else console.error(e);
  }
  redirect(`/app/device?${new URLSearchParams(error ? { error } : { sent: '1' })}#avis`);
}
