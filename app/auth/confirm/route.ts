// Lien de confirmation d'e-mail (PKCE `code` ou `token_hash`), puis redirection dans l'app.

import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/server/supabase';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const nextParam = url.searchParams.get('next') ?? '/app';
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/app';
  const supabase = await createSupabaseServerClient();

  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type') as EmailOtpType | null;
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : tokenHash && type
      ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
      : { error: new Error('missing token') };

  if (error) return NextResponse.redirect(new URL('/login?error=' + encodeURIComponent('Lien expiré ou déjà utilisé : connecte-toi.'), url));
  return NextResponse.redirect(new URL(next, url));
}
