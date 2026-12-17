-- Comptes de la plateforme (phase 2). L'identité vient de Supabase Auth (auth.users) ;
-- cette table porte le rôle et le rattachement au site. Pas de clé étrangère vers auth.users
-- pour que le schéma reste testable hors Supabase.

create type account_role as enum ('MEMBER', 'MANAGER', 'ADMIN');
-- MEMBER  : membre d'un foyer (particulier)
-- MANAGER : gestionnaire d'un établissement (internat, hôtel) — espace B2B
-- ADMIN   : équipe Water Mirror — flotte, comptes, exports

create table accounts (
  user_id      uuid primary key,
  email        text not null unique,
  display_name text not null check (length(display_name) between 1 and 40),
  role         account_role not null default 'MEMBER',
  site_id      uuid references sites on delete set null,
  created_at   timestamptz not null default now()
);

create index accounts_site on accounts (site_id);
create index profiles_user on profiles (user_id) where user_id is not null;

alter table accounts enable row level security;
