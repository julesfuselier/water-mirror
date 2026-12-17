'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/server/supabase';

const safeNext = (v: FormDataEntryValue | null) => {
  const s = typeof v === 'string' ? v : '';
  return s.startsWith('/') && !s.startsWith('//') ? s : '/app';
};
const back = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params)}`;

export async function signIn(form: FormData) {
  const next = safeNext(form.get('next'));
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const msg = error.code === 'email_not_confirmed' ? 'Confirme d’abord ton adresse avec le lien reçu par e-mail.' : 'E-mail ou mot de passe incorrect.';
    redirect(back('/login', { next, email, error: msg }));
  }
  redirect(next);
}

export async function signUp(form: FormData) {
  const next = safeNext(form.get('next'));
  const email = String(form.get('email') ?? '').trim();
  const password = String(form.get('password') ?? '');
  const name = String(form.get('name') ?? '').trim().slice(0, 40);
  if (!name) redirect(back('/register', { next, email, error: 'Indique ton prénom.' }));
  if (password.length < 8) redirect(back('/register', { next, email, name, error: 'Le mot de passe doit faire au moins 8 caractères.' }));

  const origin = (await headers()).get('origin') ?? process.env.APP_URL ?? '';
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: name }, emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}` },
  });
  if (error) {
    const msg = error.code === 'user_already_exists' ? 'Un compte existe déjà avec cette adresse : connecte-toi.' : 'Inscription impossible pour le moment. Réessaie dans un instant.';
    redirect(back('/register', { next, email, name, error: msg }));
  }
  if (!data.session) redirect(back('/login', { next, email, info: 'Compte créé : clique sur le lien reçu par e-mail pour l’activer.' }));
  redirect(next);
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
