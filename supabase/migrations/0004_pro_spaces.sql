-- Phase 3 : espaces professionnels (B2B, super-admin), accès résidents d'internat.

-- ---------------------------------------------------------------- invitations
-- Pas de clé service Supabase côté serveur : l'admin invite une adresse e-mail. Quand un compte
-- portant cette adresse se connecte, il reçoit le rôle et le site prévus (lib/server/auth.ts).

create table invitations (
  invitation_id uuid primary key default gen_random_uuid(),
  email         text not null check (email = lower(email) and position('@' in email) > 1),
  role          account_role not null default 'MANAGER',
  site_id       uuid references sites on delete cascade,
  created_by    uuid references accounts (user_id) on delete set null,
  created_at    timestamptz not null default now(),
  accepted_at   timestamptz
);

-- une seule invitation en attente par adresse
create unique index invitations_pending_email on invitations (email) where accepted_at is null;

-- ---------------------------------------------------------------- connexion des résidents (pseudo + PIN)
-- Un essai raté = une ligne. Au-delà de 5 échecs en 15 min, le profil est bloqué temporairement.

create table resident_login_failures (
  profile_id   text not null references profiles on delete cascade,
  attempted_at timestamptz not null default now()
);

create index resident_login_failures_profile on resident_login_failures (profile_id, attempted_at desc);

alter table invitations             enable row level security;
alter table resident_login_failures enable row level security;
