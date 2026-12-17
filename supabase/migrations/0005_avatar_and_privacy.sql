-- Phase 4 : boutique d'accessoires et mode Ludique.
-- avatar_items  = objets achetés (déjà présent)
-- avatar_equipped = objets portés : au plus un accessoire et un décor (contrôlé par lib/domain/shop.ts).
-- Comme les pièces et l'XP, ces colonnes ne changent rien à l'écran du boîtier : le trigger
-- profiles_bump_config (0001) ne les regarde pas, donc pas d'incrément de config_version.

alter table profiles
  add column avatar_equipped text[] not null default '{}'
  check (cardinality(avatar_equipped) <= 2 and avatar_equipped <@ avatar_items);

-- Le solde ne peut jamais devenir négatif, même en cas d'achats simultanés.
alter table profiles add constraint profiles_coins_non_negative check (coins >= 0);
