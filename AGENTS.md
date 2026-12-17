# Water Mirror — notes pour les agents

- Plateforme pilote (CDC phase pilote, 15 boîtiers) en **Next.js (App Router) + Postgres/Supabase**, TypeScript strict. L'ancien site statique est conservé tel quel dans `legacy/` (référence de design, ne plus le modifier).
- Règles métier pures dans `lib/domain/` (calculs §6.2, validation §9.2, gamification §9.3) : aucune dépendance à la base, testées dans `tests/domain.test.ts`. Ne jamais recopier un calcul ailleurs.
- Les constantes métier (70 L de référence, prix, seuils) vivent dans la table `settings` (`DEFAULT_SETTINGS` en miroir). Un site peut surcharger ses prix.
- Code serveur dans `lib/server/` (accès base via `getDb()`, auth boîtier, ingestion). Routes HTTP fines dans `app/api/v1/**/route.ts`, toutes via `handle()` (erreurs JSON homogènes).
- API boîtier = contrat CDC §9.1 : `X-Device-ID` + `Authorization: Bearer`, jeton stocké hashé (sha256). Ingestion idempotente sur `session_uuid`, horodatage = réception − `seconds_ago`.
- Toute modif de profil ou de réglage écran passe par la base : les triggers incrémentent `config_version`, sauf les compteurs de jeu (XP, pièces, série).
- Schéma = migrations SQL numérotées dans `supabase/migrations/`. Ne jamais modifier une migration déjà appliquée : en ajouter une.
- Tests : `npm test` (PGlite en mémoire, aucune base requise). `npm run typecheck` et `npm run build` doivent passer avant un push.
- Interface en français. Design : DA d'Alexis (cyan #01dfea, bleu #229af1, Inter, mascotte Goutti), voir `legacy/public/assets/css/app.css`.
