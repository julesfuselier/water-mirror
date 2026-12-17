-- Espace utilisateur (phase 2) : traçabilité des réattributions de douches et auteur des avis.

-- Réattribution a posteriori d'une douche à un profil (CDC §5.1, /app/family).
-- Seul profile_id change ; XP, pièces et série ne sont pas recalculés.
alter table shower_sessions
  add column reassigned_at timestamptz,
  add column reassigned_by uuid;                 -- accounts.user_id de l'auteur

create index shower_sessions_site_unassigned on shower_sessions (site_id, ended_at desc) where profile_id is null;

-- Avis du pilote envoyés depuis /app/device : compte auteur (pas de clé étrangère, comme accounts).
alter table feedbacks add column user_id uuid;
