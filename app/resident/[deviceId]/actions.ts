'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { attempt, str, withParams } from '@/lib/server/attempt';
import { getDb } from '@/lib/server/db';
import { RESIDENT_COOKIE, RESIDENT_SESSION_DAYS, residentLogin, signResidentSession } from '@/lib/server/resident';

export async function residentLoginAction(form: FormData) {
  const deviceId = str(form, 'device').toUpperCase();
  if (!/^WM-[0-9]{2}$/.test(deviceId)) redirect('/');
  const pseudo = str(form, 'pseudo').slice(0, 40);
  let profileId = '';
  const error = await attempt(async () => {
    profileId = await residentLogin(getDb(), deviceId, pseudo, str(form, 'pin'));
  });
  if (error) redirect(withParams(`/resident/${deviceId}`, { error, pseudo }));
  (await cookies()).set(RESIDENT_COOKIE, signResidentSession({ profileId, deviceId }), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/resident',
    maxAge: RESIDENT_SESSION_DAYS * 86_400,
  });
  redirect(`/resident/${deviceId}`);
}

export async function residentLogoutAction(form: FormData) {
  (await cookies()).delete({ name: RESIDENT_COOKIE, path: '/resident' });
  const deviceId = str(form, 'device').toUpperCase();
  redirect(/^WM-[0-9]{2}$/.test(deviceId) ? `/resident/${deviceId}` : '/');
}
