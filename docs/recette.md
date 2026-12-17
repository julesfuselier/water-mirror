# Recette — les 4 tests obligatoires (CDC §10.4)

Chaque test se déroule à la main, sur la plateforme déployée (ou en local), puis a un équivalent automatique
qui tourne sans base externe (`npm test`, PGlite en mémoire).

## Préparation

| Élément | Comment |
| --- | --- |
| Base | Supabase (prod) ou locale : `DEV_DB_PORT=5436 npm run db:dev` puis `SUPABASE_DB_URL=postgres://postgres@127.0.0.1:5436/postgres npm run db:migrate` |
| Boîtiers | `DEVICE_COUNT=2 npm run devices:provision` : écrit `device-secrets-AAAA-MM-JJ.csv` (jeton API, code d'appairage, URL du QR code) |
| Comptes | un compte foyer créé sur `/register`, un compte gestionnaire et un compte admin créés par l'équipe (`/admin/accounts`) |
| Application | `npm run dev` (local) ou l'URL Vercel |
| Téléphones | un iPhone (Safari) et un Android (Chrome) pour le test 3 |

Dans la suite, `WM-01` est un boîtier en mode `PARTICULIER`, relié au compte foyer, et `$TOKEN` son jeton
API lu dans le CSV.

---

## Test 1 — API : une douche simulée met à jour courbes, économies, XP et série

**Procédure**

1. Connecté au compte foyer, ouvrir `/app/dashboard` et noter : dernière douche, total d'économies (L, kWh, €), XP, Water Coins et série (`/app/companion`).
2. Envoyer une douche de 30 L à 37 °C avec le simulateur :
   ```bash
   API_URL=https://<app> DEVICE_ID=WM-01 DEVICE_TOKEN=$TOKEN npm run simulate -- --showers 1 --liters 30
   ```
   ou directement :
   ```bash
   curl -X POST https://<app>/api/v1/sessions \
     -H "X-Device-ID: WM-01" -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"session_uuid":"'$(uuidgen)'","device_id":"WM-01","firmware_version":"1.2.0","profile_slot":1,
          "duration_active_sec":300,"duration_total_sec":330,"volume_liters":30,"avg_temp_c":37,
          "max_temp_c":38.5,"seconds_ago":0,"battery_pct":84,"wifi_rssi":-62}'
   ```
3. Renvoyer exactement la même requête (même `session_uuid`).
4. Recharger `/app/dashboard`, `/app/companion` et `/app/impact`.

**Résultats attendus**

- Étape 2 : réponse `201` avec `"status": "accepted"`, `"duplicate": false` et le `config_version` courant.
- Étape 3 : réponse `200` avec `"duplicate": true` ; rien n'est compté deux fois.
- Étape 4 : la douche de 30 L apparaît comme dernière douche et dans le graphique du jour ; économies
  de cette douche = 40 L, environ 1,2 kWh et 0,48 € par rapport à la référence (70 L à 38 °C) ; XP et
  Water Coins augmentés (douche sous l'objectif de 35 L : 10 + 2 × 5 = 20 XP et 5 + 5 = 10 pièces, plus
  le bonus de série s'il s'applique) ; série +1.
- Une douche de moins de 30 s ou de moins de 3 L est enregistrée mais ne rapporte ni XP ni série.

**Équivalent automatique**

```bash
npx vitest run tests/api.test.ts -t "recette 1"
npx vitest run tests/api.test.ts      # + idempotence, envoi différé, micro-écoulement, anomalies, 401/403/400
npx vitest run tests/domain.test.ts   # formules §6.2, validation §9.2, gamification §9.3
```

---

## Test 2 — Synchronisation boîtier : un profil ajouté sur le web arrive dans la config

**Procédure**

1. Lire la configuration actuelle du boîtier et noter `config_version` et la liste `profiles` :
   ```bash
   curl https://<app>/api/v1/devices/WM-01/config -H "X-Device-ID: WM-01" -H "Authorization: Bearer $TOKEN"
   ```
2. Sur `/app/family`, ajouter un membre « Léo » en mode Enfant (ou faire rejoindre un deuxième compte avec le
   code d'appairage du boîtier).
3. Relire la configuration (même commande).
4. Sur `/app/shop`, acheter et équiper un accessoire ; sur `/app/settings`, passer en mode Ludique ; relire la
   configuration.

**Résultats attendus**

- Étape 3 : `config_version` a augmenté et `profiles` contient Léo avec son bouton (`slot`), son nom court
  (10 caractères maximum, sans accent) et son objectif.
- Après la prochaine douche, la réponse de `POST /api/v1/sessions` porte ce nouveau `config_version` : le boîtier
  rappelle `GET /config`.
- Étape 4 : `config_version` **n'a pas bougé** — pièces, XP, accessoires et mode d'interface ne changent rien à
  l'écran du boîtier.

**Équivalent automatique**

```bash
npx vitest run tests/api.test.ts -t "recette 2"
npx vitest run tests/api.test.ts -t "synchronisation"
npx vitest run tests/pairing.test.ts tests/shop.test.ts
```

---

## Test 3 — Multi-interfaces sur smartphone (iOS et Android)

À faire sur un iPhone (Safari) **et** un Android (Chrome), en portrait, puis en thème sombre (réglages
d'affichage) et avec « Réduire les animations » activé dans le système.

| # | Interface | Procédure | Résultat attendu |
| --- | --- | --- | --- |
| 3.1 | Vitrine | Ouvrir `/`, faire défiler jusqu'en bas. Modifier le calculateur. | Le boîtier s'ouvre au défilement puis se libère ; les étiquettes apparaissent en fin d'ouverture (masquées sous 600 px). Le calculateur se met à jour en direct. Animations réduites : vue éclatée affichée ouverte, sans épinglage. |
| 3.2 | Installation / légal | Ouvrir `/install` et `/legal`. | Étapes numérotées lisibles, illustrations à la largeur de l'écran, dépannage dépliable ; tableau des données défilable horizontalement. |
| 3.3 | Parent / Pro | Compte foyer en mode Pro : `/app/dashboard`, `/app/companion`, `/app/family`, `/app/impact`, `/app/device`, `/app/shop`. | Barre d'onglets en bas, cartes sobres, chiffres (L, kWh, €) en avant. Aucun débordement horizontal. |
| 3.4 | Ludique / Enfant | Sur `/app/settings`, choisir « Mode Ludique ». Parcourir les mêmes pages. | Habillage turquoise / émeraude / ambre, boutons plus grands, coins plus ronds, bulles de Goutti. Revenir en « Mode Pro » rétablit l'habillage sobre. |
| 3.5 | Boutique | `/app/shop` : acheter un objet, l'équiper, le retirer ; tenter un objet trop cher. | Solde débité une seule fois ; « ✓ Acquis » puis « ✓ Équipé » ; Goutti porte l'objet ; objet trop cher : « Il manque N pièces », pas de bouton d'achat. |
| 3.6 | Passage hôtel | Scanner le QR code d'un boîtier en mode `HOTEL` (ou ouvrir `/d/WM-XX`). | Redirection vers `/guest/WM-XX` sans connexion : volume et durée de la dernière douche, badge du défi, jauge collective. |
| 3.7 | Gestionnaire B2B | Compte `MANAGER` : `/b2b/overview`, `/b2b/rooms`. | Seuls les boîtiers de l'établissement apparaissent ; totaux, anomalies, classement par étage. |
| 3.8 | Super-Admin | Compte `ADMIN` : `/admin/fleet`, `/admin/accounts`, `/admin/export`. | Les 15 boîtiers avec statut, batterie et Wi-Fi ; changement de mode possible. |
| 3.9 | Accessibilité | Agrandir le texte (réglages d'affichage), naviguer au clavier sur ordinateur. | Rien ne se chevauche ; focus visible ; chaque état est écrit en toutes lettres (pas seulement en couleur). |

**Équivalent automatique (partiel)**

```bash
npm run typecheck && npm run build        # toutes les pages compilent ; /, /install, /legal sont statiques
npx vitest run tests/shop.test.ts         # bascule Pro / Ludique, achats, équipement, accès d'un autre foyer refusé
```

Le rendu visuel se vérifie à la main sur les deux téléphones : aucune capture automatique ne remplace un
vrai Safari iOS.

---

## Test 4 — Export CSV des sessions depuis le Super-Admin

**Procédure**

1. Connecté en `ADMIN`, ouvrir `/admin/export` et télécharger le fichier CSV complet des sessions.
2. Ouvrir le fichier dans un tableur (Excel, LibreOffice, Numbers).
3. Se connecter avec un compte non admin et tenter d'ouvrir `/admin/export`.

**Résultats attendus**

- Étape 1 : téléchargement immédiat d'un fichier `.csv`.
- Étape 2 : une ligne par douche reçue, dont celles du test 1 ; colonnes boîtier, date, durée, volume,
  température, validité / anomalie, économies (L, kWh, €). Les accents s'affichent correctement. Aucune donnée
  nominative (ni e-mail ni prénom) : les profils supprimés depuis `/legal` restent anonymes.
- Étape 3 : accès refusé (redirection vers l'espace du compte).

**Équivalent automatique**

```bash
npx vitest run -t "export"   # tests de l'export ajoutés avec l'espace Super-Admin
```

---

## Contrôle complémentaire — suppression des données (RGPD, `/legal`)

1. Connecté au compte foyer, ouvrir `/legal#suppression`, taper `SUPPRIMER`, valider.
2. **Attendu** : redirection vers `/legal/supprime`, session fermée ; en base, plus de ligne `accounts` pour ce
   compte, profil renommé « Profil supprimé » (`user_id` vide, inactif), douches conservées sans lien nominatif,
   avis supprimés, foyer renommé « Foyer » s'il portait le prénom. Les autres membres du foyer sont intacts.
3. L'identifiant de connexion Supabase Auth est ensuite supprimé par l'équipe (tableau de bord Supabase →
   Authentication → Users) sur demande, sous 30 jours.

```bash
npx vitest run tests/privacy.test.ts
```
