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

## Espaces web (phases 2–4)

- Auth : Supabase Auth via `@supabase/ssr` (cookies, `proxy.ts`), uniquement pour l'identité. Rôle et site dans la table `accounts` (`MEMBER` foyer, `MANAGER` établissement, `ADMIN` équipe). Côté serveur : `requireAccount(roles?)` dans les pages, `accountOrThrow(roles?)` dans les routes et actions. En test : `setAuthResolver()`.
- Les pages lisent la base côté serveur (Server Components) et filtrent **toujours** par le site / les boîtiers / le profil de l'utilisateur. Jamais de client Supabase pour les données.
- Agrégats partagés : `lib/server/stats.ts` (`showers(db, scope)`, `summarize`, `dailySeries`). Formatage : `lib/format.ts`. Appairage : `lib/server/pairing.ts`.
- Gabarit : `components/app-shell.tsx` (liens par espace), icônes `components/icon.tsx`. Styles communs dans `app/globals.css` (repris du site historique) ; les styles propres à une page vont dans un fichier `.css` à côté de la page, importé par elle.
- Formulaires : Server Actions + redirection avec `?error=` (fonctionnent sans JavaScript). Composants client seulement pour l'interactif (graphiques, animations).
- Variables : `SUPABASE_DB_URL` (Postgres Supabase, pooler 6543), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `APP_URL`.
- Espaces pro (phase 3) : logique dans `lib/server/b2b.ts` (périmètre site : `proSite`, `deviceInScope`), `admin.ts` (revérifie ADMIN), `export.ts` (colonnes explicites, pseudonymes HMAC), `resident.ts` (PIN scrypt, cookie signé), `guest.ts` (fenêtre de 30 min). Secrets : `RESIDENT_SESSION_SECRET`, `EXPORT_PSEUDONYM_SECRET`.
