// Session de l'utilisateur web. L'identité vient de Supabase Auth (cookies gérés par @supabase/ssr) ;
// le rôle et le site viennent de la table accounts. Toutes les lectures de données passent ensuite
// par le serveur, filtrées par site : la base n'est jamais exposée au navigateur.

import { redirect } from 'next/navigation';
import { getDb, type Db } from './db';
import { ApiError } from './http';

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
}

export type Role = 'MEMBER' | 'MANAGER' | 'ADMIN';

export interface Account {
  user_id: string;
  email: string;
  display_name: string;
  role: Role;
  site_id: string | null;
}

type Resolver = () => Promise<AuthUser | null>;

async function supabaseResolver(): Promise<AuthUser | null> {
  // Dev only: impersonate an account without Supabase (ignored in production)
  if (process.env.NODE_ENV !== 'production' && process.env.WM_DEV_USER_ID) {
    return { id: process.env.WM_DEV_USER_ID, email: process.env.WM_DEV_USER_EMAIL ?? 'dev@localhost' };
  }
  const { createSupabaseServerClient } = await import('./supabase');
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return null;
  const name = typeof data.user.user_metadata?.display_name === 'string' ? data.user.user_metadata.display_name : undefined;
  return { id: data.user.id, email: data.user.email, name };
}

let resolver: Resolver = supabaseResolver;

/** Tests only: replace the identity provider. */
export function setAuthResolver(r: Resolver | null) {
  resolver = r ?? supabaseResolver;
}

export const currentUser = () => resolver();

/** Account of the signed-in user, created on first visit. Null when signed out. */
export async function currentAccount(db: Db = getDb()): Promise<Account | null> {
  const user = await resolver();
  if (!user) return null;
  const [existing] = await db.query<Account>(
    'select user_id, email, display_name, role, site_id from accounts where user_id = $1',
    [user.id],
  );
  if (existing) return acceptInvitation(db, existing);
  const displayName = (user.name ?? user.email.split('@')[0]).slice(0, 40) || 'Moi';
  const [created] = await db.query<Account>(
    `insert into accounts (user_id, email, display_name) values ($1, $2, $3)
     on conflict (user_id) do update set email = excluded.email
     returning user_id, email, display_name, role, site_id`,
    [user.id, user.email, displayName],
  );
  return acceptInvitation(db, created);
}

/** A pending invitation for this e-mail (admin, /admin/accounts) gives its role and site, once. */
async function acceptInvitation(db: Db, account: Account): Promise<Account> {
  const [inv] = await db.query<{ invitation_id: string; role: Role; site_id: string | null }>(
    'select invitation_id, role, site_id from invitations where email = lower($1) and accepted_at is null',
    [account.email],
  );
  if (!inv) return account;
  const [updated] = await db.query<Account>(
    `update accounts set role = $2, site_id = coalesce($3, site_id) where user_id = $1
     returning user_id, email, display_name, role, site_id`,
    [account.user_id, inv.role, inv.site_id],
  );
  await db.query('update invitations set accepted_at = now() where invitation_id = $1', [inv.invitation_id]);
  return updated;
}

/** For pages: redirects to /login when signed out, to the right space when the role does not match. */
export async function requireAccount(roles?: Role[], next = '/app/dashboard'): Promise<Account> {
  const account = await currentAccount();
  if (!account) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (roles && !roles.includes(account.role)) redirect(homeFor(account.role));
  return account;
}

/** For API routes: 401 / 403 as JSON instead of redirects. */
export async function accountOrThrow(roles?: Role[]): Promise<Account> {
  const account = await currentAccount();
  if (!account) throw new ApiError(401, 'unauthenticated', 'Connexion requise.');
  if (roles && !roles.includes(account.role)) throw new ApiError(403, 'forbidden', 'Accès refusé.');
  return account;
}

export function homeFor(role: Role) {
  if (role === 'ADMIN') return '/admin/fleet';
  if (role === 'MANAGER') return '/b2b/overview';
  return '/app/dashboard';
}
