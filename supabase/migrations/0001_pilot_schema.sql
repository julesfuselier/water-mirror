-- Water Mirror — schéma de la phase pilote (CDC §4.1, §6.5, §9)
-- Compatible Postgres 15+ (Supabase). Les montants sont en numeric pour éviter les arrondis flottants.

-- ---------------------------------------------------------------- paramètres (constantes ajustables par l'admin, §6.2)

create table settings (
  key         text primary key,
  value       numeric not null,
  unit        text,
  description text not null
);

insert into settings (key, value, unit, description) values
  ('ref_volume_l',             70,     'L',       'Volume de référence d''une douche (moyenne France 60–80 L)'),
  ('ref_temp_c',               38,     '°C',      'Température de référence'),
  ('cold_water_temp_c',        13,     '°C',      'Température de l''eau froide en entrée'),
  ('water_heat_kwh_per_l_c',   0.001163,'kWh/L/°C','Capacité thermique de l''eau'),
  ('price_water_eur_per_l',    0.0045, '€/L',     'Eau potable + assainissement'),
  ('price_energy_eur_per_kwh', 0.25,   '€/kWh',   'Énergie utile, chauffe-eau électrique'),
  ('default_target_liters',    35,     'L',       'Objectif par défaut d''un profil'),
  ('min_valid_duration_sec',   30,     's',       'En dessous : micro-écoulement, douche non valide (§9.2)'),
  ('min_valid_volume_l',       3,      'L',       'En dessous : micro-écoulement, douche non valide (§9.2)'),
  ('anomaly_max_volume_l',     400,    'L',       'Au-dessus : anomalie capteur (§9.2)'),
  ('anomaly_min_temp_c',       5,      '°C',      'En dessous : anomalie capteur (§9.2)'),
  ('anomaly_max_temp_c',       65,     '°C',      'Au-dessus : anomalie capteur (§9.2)'),
  ('streak_tolerance_pct',     10,     '%',       'Dépassement toléré qui conserve la série (§9.3 C)'),
  ('streak_reset_hours',       72,     'h',       'Sans douche valide au-delà : série remise à zéro (§9.3 C)'),
  ('pause_timeout_sec',        90,     's',       'Pause savonnage par défaut (§7.3)');

-- ---------------------------------------------------------------- types

create type site_type      as enum ('FOYER', 'INTERNAT', 'HOTEL', 'AUBERGE');
create type device_mode    as enum ('PARTICULIER', 'INTERNAT', 'HOTEL');
create type screen_theme   as enum ('CLEAN', 'AQUARIUM');
create type profile_role   as enum ('ADULTE', 'ENFANT', 'RESIDENT', 'INVITE');
create type interface_mode as enum ('PRO', 'LUDIQUE');

-- ---------------------------------------------------------------- sites : foyers et établissements

create table sites (
  site_id                  uuid primary key default gen_random_uuid(),
  name                     text not null,
  type                     site_type not null,
  city                     text,
  -- tarifs propres au site ; null = valeur par défaut de settings
  price_water_eur_per_l    numeric check (price_water_eur_per_l >= 0),
  price_energy_eur_per_kwh numeric check (price_energy_eur_per_kwh >= 0),
  created_at               timestamptz not null default now()
);

-- ---------------------------------------------------------------- devices : les 15 boîtiers WM-01 … WM-15

create table devices (
  device_id             text primary key check (device_id ~ '^WM-[0-9]{2}$'),
  api_token_hash        text not null,                       -- sha256 hex du jeton, jamais le jeton en clair
  pairing_code          text not null unique check (pairing_code ~ '^[A-Z0-9]{6}$'),
  site_id               uuid references sites on delete set null,
  mode                  device_mode not null default 'PARTICULIER',
  screen_theme          screen_theme not null default 'CLEAN',
  pause_timeout_sec     int not null default 90 check (pause_timeout_sec between 10 and 600),
  default_target_liters numeric not null default 35 check (default_target_liters between 5 and 200),
  label                 text,                                -- ex. « Chambre 204 »
  floor                 text,                                -- étage (internats)
  config_version        int not null default 1,
  firmware_version      text,
  ota_target_version    text,                                -- version à installer, null = rien à faire
  last_seen_at          timestamptz,
  battery_pct           int check (battery_pct between 0 and 100),
  wifi_rssi             int check (wifi_rssi between -120 and 0),
  created_at            timestamptz not null default now()
);

create table firmware_releases (
  version          text primary key,
  firmware_url     text not null,
  sha256_checksum  text not null check (sha256_checksum ~ '^[a-f0-9]{64}$'),
  notes            text,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------- profiles : membres d'un foyer, résidents, invités

create table profiles (
  profile_id         text primary key default ('prof_' || substr(md5(gen_random_uuid()::text), 1, 8)),
  device_id          text not null references devices on delete cascade,
  slot               int check (slot between 1 and 6),       -- position sur le bouton du boîtier
  display_name       text not null check (length(display_name) between 1 and 40),
  short_name         text not null check (length(short_name) between 1 and 10),
  role               profile_role not null default 'ADULTE',
  interface_mode     interface_mode not null default 'PRO',
  target_liters      numeric check (target_liters between 5 and 200),       -- null = défaut du boîtier
  target_duration_sec int check (target_duration_sec between 60 and 3600),
  max_temp_c         numeric check (max_temp_c between 25 and 50),
  screen_theme       screen_theme,                            -- null = thème du boîtier
  xp                 int not null default 0,
  coins              int not null default 0,
  streak_count       int not null default 0,
  best_streak        int not null default 0,
  last_valid_shower_at timestamptz,
  avatar_items       text[] not null default '{}',
  pin_hash           text,                                    -- internat : PIN 4 chiffres (hash)
  user_id            uuid,                                    -- compte Supabase Auth (phase 2)
  is_active          boolean not null default true,           -- false = ancien occupant, historique conservé
  created_at         timestamptz not null default now()
);

-- un même bouton ne peut désigner qu'un profil actif
create unique index profiles_active_slot on profiles (device_id, slot) where is_active and slot is not null;

-- ---------------------------------------------------------------- shower_sessions : une ligne par douche reçue

create table shower_sessions (
  session_uuid         uuid primary key,                      -- généré par l'ESP32 : garantit l'idempotence
  device_id            text not null references devices on delete cascade,
  site_id              uuid references sites on delete set null,
  profile_id           text references profiles on delete set null,
  started_at           timestamptz not null,
  ended_at             timestamptz not null,
  received_at          timestamptz not null default now(),
  duration_active_sec  int not null check (duration_active_sec >= 0),
  duration_total_sec   int not null check (duration_total_sec >= 0),
  volume_liters        numeric not null check (volume_liters >= 0),
  avg_temp_c           numeric,
  max_temp_c           numeric,
  firmware_version     text,
  is_valid_shower      boolean not null,
  has_anomaly          boolean not null default false,
  anomaly_reasons      text[] not null default '{}',
  target_liters        numeric,                               -- objectif en vigueur au moment de la douche
  energy_kwh           numeric not null,
  cost_eur             numeric not null,
  saved_liters         numeric not null,                      -- signé : négatif = au-dessus de la référence
  saved_kwh            numeric not null,
  saved_eur            numeric not null,
  xp_awarded           int not null default 0,
  coins_awarded        int not null default 0,
  streak_after         int,
  source               text not null default 'device' check (source in ('device', 'simulator', 'import'))
);

create index shower_sessions_device_time  on shower_sessions (device_id, ended_at desc);
create index shower_sessions_profile_time on shower_sessions (profile_id, ended_at desc);
create index shower_sessions_site_time    on shower_sessions (site_id, ended_at desc);
create index shower_sessions_anomalies    on shower_sessions (ended_at desc) where has_anomaly;

-- ---------------------------------------------------------------- feedbacks : avis et signalements du pilote

create table feedbacks (
  feedback_id  uuid primary key default gen_random_uuid(),
  device_id    text references devices on delete set null,
  profile_id   text references profiles on delete set null,
  rating       int check (rating between 1 and 5),
  category     text not null default 'general' check (category in ('general', 'bug', 'ergonomie', 'installation', 'idee')),
  comment      text check (length(comment) <= 4000),
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------- config_version (§6.4)
-- Toute modification qui change ce que l'écran affiche incrémente config_version du boîtier :
-- l'ESP32 le voit dans la réponse suivante et rappelle GET /config.

create function bump_device_config_version(p_device_id text) returns void
language sql as $$
  update devices set config_version = config_version + 1 where device_id = p_device_id;
$$;

create function profiles_bump_config() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    perform bump_device_config_version(old.device_id);
    return old;
  end if;
  if tg_op = 'UPDATE' then
    -- les compteurs de jeu (xp, coins, série) ne changent rien à l'écran : pas de resynchronisation
    if (new.slot, new.short_name, new.target_liters, new.screen_theme, new.is_active, new.device_id)
       is not distinct from (old.slot, old.short_name, old.target_liters, old.screen_theme, old.is_active, old.device_id) then
      return new;
    end if;
    if new.device_id <> old.device_id then
      perform bump_device_config_version(old.device_id);
    end if;
  end if;
  perform bump_device_config_version(new.device_id);
  return new;
end;
$$;

create trigger profiles_config_version
after insert or update or delete on profiles
for each row execute function profiles_bump_config();

create function devices_bump_config() returns trigger
language plpgsql as $$
begin
  if (new.mode, new.screen_theme, new.pause_timeout_sec, new.default_target_liters)
     is distinct from (old.mode, old.screen_theme, old.pause_timeout_sec, old.default_target_liters) then
    new.config_version := old.config_version + 1;
  end if;
  return new;
end;
$$;

create trigger devices_config_version
before update on devices
for each row execute function devices_bump_config();

-- ---------------------------------------------------------------- sécurité
-- Supabase expose les tables via son API publique : on active RLS partout sans politique,
-- ce qui bloque tout accès anonyme. Seul le serveur (rôle service) lit et écrit.
-- Les politiques par utilisateur / site arrivent avec l'authentification (phase 2).

alter table settings          enable row level security;
alter table sites             enable row level security;
alter table devices           enable row level security;
alter table firmware_releases enable row level security;
alter table profiles          enable row level security;
alter table shower_sessions   enable row level security;
alter table feedbacks         enable row level security;
