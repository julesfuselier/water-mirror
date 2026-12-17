# Water Mirror 💧

Boîtier connecté (ESP32 + débitmètre + sonde de température) installé sur la douche, et plateforme web qui transforme chaque douche en litres, kWh et euros économisés, avec une mascotte et un petit jeu pour tenir ses objectifs.

Ce dépôt suit le cahier des charges de la **phase pilote (15 boîtiers WM-01 … WM-15)**. Il est construit phase par phase :

| Phase | Contenu | État |
| --- | --- | --- |
| 1 | Schéma de données, règles de calcul et de jeu, API boîtier (sessions, config, heartbeat/OTA), scripts de provisioning et simulateur | ✅ |
| 2 | Comptes (Supabase Auth), appairage QR / code, espace utilisateur (tableau de bord, compagnon, famille, impact, boîtier) | à venir |
| 3 | Mode hôtel (`/guest/:device_id`), accès résidents d'internat, espace B2B, administration de la flotte et export CSV | ✅ |
| 4 | Mode Ludique (enfants), boutique d'accessoires, vitrine, pages installation et mentions légales, recette | à venir |

L'ancien site (démo statique en ligne sur https://water-mirror.vercel.app) est conservé dans `legacy/`.

## Architecture

```
ESP32 ── HTTPS, X-Device-ID + Bearer ──▶ POST /api/v1/sessions ─────────┐
      ◀─ config_version, ota_available ─                                 ▼
      ── GET  /api/v1/devices/{id}/config  (profils, thème, objectifs)  Postgres
      ── POST /api/v1/devices/{id}/heartbeat (batterie, Wi-Fi, OTA)     (Supabase)
```

| Dossier | Contenu |
| --- | --- |
| `app/api/v1/` | Routes de l'API boîtier |
| `lib/domain/` | Règles métier pures : calculs (§6.2), validation (§9.2), gamification (§9.3) |
| `lib/server/` | Accès base, authentification boîtier, ingestion des douches, config |
| `supabase/migrations/` | Schéma SQL (tables, triggers de `config_version`, RLS) |
| `scripts/` | Migration, provisioning des boîtiers, simulateur ESP32, base de dev |
| `tests/` | Tests unitaires et d'intégration (PGlite, sans base externe) |

## Règles de calcul (CDC §6.2)

- Référence : douche de **70 L à 38 °C**, eau froide à 13 °C.
- Énergie : `E (kWh) = V × 0,001163 × (T − 13)` ; coût : `V × 0,0045 € + E × 0,25 €` (0,82 € la douche de référence).
- Économies = référence − douche, projetées sur 12 mois.
- Douche invalide (micro-écoulement) : moins de 30 s ou moins de 3 L. Anomalie : plus de 400 L, ou température sous 5 °C / au-dessus de 65 °C. Elles sont enregistrées mais ne rapportent ni XP ni série.

Toutes ces constantes sont dans la table `settings` et modifiables sans redéployer.

## Démarrer en local

```bash
npm install
npm test                     # 32 tests, aucune base nécessaire

npm run db:dev               # terminal 1 : Postgres en mémoire (PGlite)
export DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres
npm run db:migrate
DEVICE_COUNT=2 npm run devices:provision   # écrit device-secrets-AAAA-MM-JJ.csv
npm run dev                  # terminal 2 : http://localhost:3000

# simuler un boîtier (jeton lu dans le CSV)
API_URL=http://localhost:3000 DEVICE_ID=WM-01 DEVICE_TOKEN=wm_live_... npm run simulate -- --showers 3 --duplicate
```

Options du simulateur : `--showers N`, `--offline` (douches envoyées en différé avec `seconds_ago`), `--duplicate` (renvoi réseau), `--slot 2`, `--liters 28`.

Espace utilisateur sans Supabase (dev uniquement, ignoré en production) : un foyer de démonstration (4 profils, ~6 semaines de douches) et un compte fixe.

```bash
export DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres DB_POOL_MAX=1   # PGlite ne sert qu'une connexion
export WM_DEV_USER_ID=11111111-1111-4111-8111-111111111111 WM_DEV_USER_EMAIL=moi@example.com
npx tsx scripts/seed-household.ts
npm run dev                  # /app/dashboard sans connexion
```

## Mise en service du pilote

1. Créer le projet Supabase, copier `.env.example` en `.env.local` et renseigner `DATABASE_URL` (pooler, port 6543).
2. `npm run db:migrate`
3. `npm run devices:provision` : crée WM-01 … WM-15 et écrit un CSV avec, pour chaque boîtier, son **jeton API** (à flasher dans l'ESP32), son **code d'appairage** et l'URL de son QR code. Les jetons ne sont stockés que hashés : ranger ce CSV en lieu sûr puis le supprimer. `--rotate WM-04` régénère le jeton d'un boîtier.
4. Sur Vercel, ajouter `DATABASE_URL` et `APP_URL` aux variables d'environnement.

## Espaces professionnels (phase 3)

| Route | Accès | Contenu |
| --- | --- | --- |
| `/guest/WM-xx` | public (boîtier en mode HOTEL) | Dernière douche **si elle date de moins de 30 min**, badge du défi, jauge collective de l'établissement. Ni compte, ni historique. |
| `/resident/WM-xx` | pseudo + PIN (boîtier en mode INTERNAT) | Dernière douche, série, XP, totaux du résident. PIN hashé (scrypt), 5 essais par 15 min, cookie signé 30 jours. |
| `/b2b/overview`, `/b2b/report`, `/b2b/rooms` | `MANAGER` (son site) ou `ADMIN` (`?site=`) | Indicateurs, tendance, projection 12 mois, bilan RSE imprimable + CSV quotidien, suivi par chambre (anomalies, fuites, classement des étages), gestion des résidents. |
| `/admin/fleet`, `/admin/accounts`, `/admin/export` | `ADMIN` | Flotte (en ligne < 26 h, batterie, Wi-Fi, mode, OTA, changement d'occupant), sites et accès, export CSV/Excel anonymisé (`/api/admin/export`). |

**Premier compte admin** : créer son compte sur `/register`, se connecter une fois, puis dans l'éditeur SQL de Supabase :

```sql
update accounts set role = 'ADMIN' where email = 'prenom@watermirror.fr';
```

**Créer un compte partenaire B2B** : `/admin/accounts` → « Nouveau site partenaire » (nom, type, ville, tarifs facultatifs) → « Rattacher un boîtier » (le mode du boîtier suit le type du site) → « Donner un accès » avec l'e-mail du gérant. S'il a déjà un compte, l'accès est immédiat ; sinon, lui envoyer le lien d'inscription affiché (`/register?email=…`) : rôle et site lui sont attribués à sa première connexion (table `invitations`).

**Résidents d'internat** : le gestionnaire les ajoute dans `/b2b/rooms` (pseudo, bouton, PIN facultatif) ; le PIN généré n'est affiché qu'une fois.

**Développement local sans Supabase Auth** : `WM_DEV_USER_ID=<uuid> WM_DEV_USER_EMAIL=… npm run dev` connecte d'office ce compte (ignoré quand `NODE_ENV=production`).

## API boîtier

Toutes les requêtes portent `X-Device-ID: WM-04` et `Authorization: Bearer <jeton>`. Erreurs : `401` jeton absent ou faux, `403` jeton d'un autre boîtier, `400` données invalides (le boîtier garde la session en file d'attente).

**`POST /api/v1/sessions`** — une douche. `201` si nouvelle, `200` avec `"duplicate": true` si `session_uuid` est déjà connu (renvoi sans risque).

```json
{
  "session_uuid": "8f3b9c2a-1d4e-4f8a-9b6c-2e1f3a4b5c6d",
  "device_id": "WM-04",
  "firmware_version": "1.2.0",
  "profile_id": "prof_89a1b2c3",
  "profile_slot": 1,
  "duration_active_sec": 315,
  "duration_total_sec": 360,
  "volume_liters": 32.4,
  "avg_temp_c": 37.5,
  "max_temp_c": 39.2,
  "seconds_ago": 0,
  "battery_pct": 84,
  "wifi_rssi": -62
}
```

Réponse : `{ "status": "accepted", "duplicate": false, "session_uuid": "…", "server_time_utc": "…", "config_version": 7, "ota_available": false }`. Si `config_version` dépasse celle du boîtier, il recharge sa config.

**`GET /api/v1/devices/{id}/config`** — mode, thème d'écran, délai de pause, et jusqu'à 6 profils (`slot`, `short_name` ≤ 10 caractères, objectifs). Aucun profil en mode hôtel.

**`POST /api/v1/devices/{id}/heartbeat`** — `battery_pct`, `wifi_rssi`, `firmware_version`. Répond `ota_available` et, si une mise à jour est publiée pour ce boîtier, `firmware_url` et `sha256_checksum`.
