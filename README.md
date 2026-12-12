# Miamzy API — TP Web Services (partie 2)

**Groupe 1** — Ethan, Adrien, Safia

API REST de **Miamzy**, startup fictive de livraison de repas. Elle couvre les cinq besoins du sujet
(lister les commandes, consulter une commande, créer une commande dans un restaurant, payer une
commande, consulter un profil) ainsi que les protections des étapes 2 à 8 du TP 1 : erreurs uniformes,
pagination, paiement idempotent, profil sans fuite, rate limiting, codes promo et tests de régression.

**Bloc 2 (« Attaquer, puis sécuriser »)** : comptes et rôles (client, livreur, admin), connexion par
jeton JWT de 15 min, refus des jetons falsifiés, cloisonnement des données par propriétaire, routes
réservées avec refus par défaut, blocage de la force brute, champs et valeurs vérifiés, recherche sans
injection SQL, aucun secret dans le dépôt, jeton partenaire en lecture seule, et une suite de tests
qui rejoue chaque attaque. Voir le [journal de décisions du bloc 2](docs/journal-decisions-bloc2.md)
et les [preuves](preuves/bloc2/).

| Document | Contenu |
|----------|---------|
| [`REPONSES.md`](REPONSES.md) / [`REPONSES-BLOC2.md`](REPONSES-BLOC2.md) | Études de cas (partie 1) du TP 1 et du bloc 2, rédigées par le groupe sans IA |
| [`docs/openapi.yaml`](docs/openapi.yaml) | Contrat OpenAPI 3.1 (servi par Swagger UI sur `/docs`) |
| [`docs/journal-decisions.md`](docs/journal-decisions.md) | Journal de décisions du TP 1, étape par étape (index : [`DECISIONS.md`](DECISIONS.md)) |
| [`docs/journal-decisions-bloc2.md`](docs/journal-decisions-bloc2.md) | Journal de décisions du bloc 2 (sécurité), dont le tableau rôles / droits |
| [`docs/journal-prompts.md`](docs/journal-prompts.md) | Journal des prompts IA (aussi accessible via [`PROMPTS.md`](PROMPTS.md)) |
| [`docs/prompt-initial.txt`](docs/prompt-initial.txt) | Prompt initial donné à l'IA pour la partie 2, tel quel |
| [`docs/tests.md`](docs/tests.md) | Documentation de la suite de tests et du sabotage |
| [`preuves/`](preuves/README.md) | Preuves réelles de chaque étape du TP 1 (sorties de commandes) |
| [`preuves/bloc2/`](preuves/bloc2/README.md) | Preuves réelles de chaque étape du bloc 2 |

## Frontend de test

Une interface web pour tout tester avec les trois rôles (commande, paiement, livraison, jetons partenaires, et un
« Labo sécurité » qui rejoue les attaques) est dans [`frontend/`](frontend/README.md) :

```bash
cd frontend && npm install && npm run dev   # http://localhost:5173 (l'API doit tourner sur :3000)
```

## Technologies

| Rôle | Choix |
|------|-------|
| Langage / runtime | TypeScript 5.9 (strict), Node.js 24 |
| Framework HTTP | Hono 4 (`@hono/node-server`) |
| Base de données | PostgreSQL 17 |
| ORM / migrations | Prisma 6.19 |
| Validation | Zod 4 |
| Rate limiting | Redis 7 (ioredis), script Lua atomique |
| Hachage des mots de passe | Argon2id (m = 19 Mo, t = 2, p = 1) |
| Jetons | JWT HS256 (`hono/jwt`), 15 min ; jetons partenaires révocables |
| Documentation | OpenAPI 3.1 + Swagger UI (`@hono/swagger-ui`) |
| Tests | Vitest 4, sur une vraie base PostgreSQL de test |
| Conteneurs | Docker + Docker Compose |
| Données de test | Faker (`fakerFR`, graine fixe) |

## Architecture

Monolithe modulaire : chaque module suit le même découpage routes → controller → service → repository.

```text
src/
├── app.ts                    # assemble l'app : rate limit → taille → routes publiques → authentification → routes
├── server.ts                 # démarrage HTTP, purge des clés d'idempotence, arrêt propre
├── config/env.ts             # variables d'environnement validées par Zod au démarrage
├── modules/
│   ├── auth/                 # inscription, connexion, Argon2id, anti force brute (login-guard.ts)
│   ├── partners/             # jetons partenaires (émission, liste, révocation — admin)
│   ├── restaurants/          # recherche par nom (requête paramétrée)
│   ├── orders/               # liste paginée, détail, création (prix calculés côté serveur)
│   │   ├── orders.routes.ts  # déclaration des URL uniquement
│   │   ├── orders.controller.ts # lecture/validation HTTP → appel du service → réponse
│   │   ├── orders.service.ts # règles métier (panier, articles du restaurant, promo)
│   │   ├── orders.repository.ts # accès Prisma avec select explicites
│   │   ├── orders.mapper.ts  # DTO de réponse
│   │   ├── orders.schema.ts  # schémas Zod
│   │   └── pricing.ts        # calculs en centimes (fonctions pures)
│   ├── payments/             # paiement + idempotence (idempotency.ts)
│   ├── users/                # profil public (users.dto.ts = liste blanche)
│   ├── promotions/           # codes promo (discount.ts = règles de calcul pures)
│   ├── couriers/             # position des livreurs (upsert, limite par livreur)
│   └── docs/                 # /openapi.json et /docs (Swagger UI)
└── shared/
    ├── auth/                 # jetons (tokens.ts), require-auth.ts, règles d'accès (policy.ts), principal.ts
    ├── db/prisma.ts          # client Prisma + compteur de requêtes SQL (preuves/tests)
    ├── redis.ts              # client Redis partagé
    ├── errors/               # AppError, gestionnaire global, format d'erreur unique
    ├── middleware/rate-limit.ts
    ├── validation/validate.ts # validate() Zod + lecture du JSON (400/415)
    └── utils/logger.ts       # logs JSON sans données personnelles

prisma/      schema.prisma, migrations/ (avec contraintes CHECK écrites à la main), seed.ts
tests/       tests Vitest + helpers (base de test, fixtures, jetons, appels HTTP en mémoire)
tests/security/  une attaque par test : jetons, accès, rôles, force brute, champs, injection, secrets, partenaire
scripts/     preuves/*.sh et preuves/bloc2/*.sh (génèrent les preuves), init-env.sh, create-admin.ts,
             print-policies.ts, sabotage.sh, dev-restart.sh, check-openapi.ts
docker/      script d'initialisation PostgreSQL (création de la base de test)
```

## Prérequis

- Node.js ≥ 22 (développé avec Node 24) et npm
- Docker + Docker Compose
- Pour les scripts de preuves : `curl`, `jq`, `psql`

## Configuration

```bash
npm run env:init   # crée .env depuis .env.example avec des secrets ALÉATOIRES (mot de passe PostgreSQL, clé JWT)
```

| Variable | Rôle | Défaut (`.env.example`) |
|----------|------|-------------------------|
| `POSTGRES_PASSWORD` / `APP_DB_PASSWORD` / `JWT_SECRET` | **Secrets**, vides dans `.env.example`, générés par `npm run env:init` | — |
| `DATABASE_URL` | PostgreSQL de l'API : compte **`miamzy_app`** (lire et écrire des lignes, rien d'autre) | `postgresql://miamzy_app:<APP_DB_PASSWORD>@localhost:5440/miamzy` |
| `DIRECT_DATABASE_URL` | PostgreSQL des **migrations** : compte propriétaire des tables | `postgresql://miamzy:<POSTGRES_PASSWORD>@localhost:5440/miamzy` |
| `TEST_DATABASE_URL` | PostgreSQL de test (isolée) | `…/miamzy_test` |
| `REDIS_URL` / `TEST_REDIS_URL` | Redis de dev / de test | `redis://localhost:6390/0` et `/15` |
| `PORT` | Port HTTP | `3000` |
| `LOG_LEVEL` | `debug` affiche aussi chaque requête SQL | `info` |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_SECONDS` | Limite par IP | `100` / `60` |
| `COURIER_RATE_LIMIT_MAX` / `COURIER_RATE_LIMIT_WINDOW_SECONDS` | Limite d'envoi de position, **par livreur** | `20` / `60` |
| `COURIER_IP_RATE_LIMIT_MAX` | Filet par IP (très large) de l'envoi de position | `600` |
| `TRUST_PROXY` | Lire l'IP dans `X-Forwarded-For` (uniquement derrière un proxy de confiance) | `false` |
| `IDEMPOTENCY_TTL_HOURS` | Durée de conservation des clés d'idempotence | `24` |
| `JWT_TTL_SECONDS` | Durée de vie du jeton d'accès (900 au plus) | `900` |
| `LOGIN_MAX_FAILURES` / `LOGIN_LOCK_SECONDS` | Échecs de connexion avant blocage du compte / durée du blocage | `5` / `900` |
| `LOGIN_IP_MAX_FAILURES` | Échecs de connexion depuis une IP avant blocage de l'IP | `20` |
| `SEED_PASSWORD` | (facultatif) mot de passe des comptes de démo | `Miamzy-Demo-2026` |

Les variables sont validées au démarrage : l'API refuse de démarrer si l'une d'elles est invalide
(par exemple une clé `JWT_SECRET` de moins de 32 caractères ou non aléatoire).
Le fichier `.env` n'est jamais versionné (`.gitignore`) ; `.env.example` ne contient aucun secret.
Un nouveau membre du groupe lance simplement `npm run env:init` : ses secrets sont générés sur sa machine.

## Démarrage

### Tout dans Docker

```bash
npm run env:init                              # une seule fois : .env avec des secrets aléatoires
docker compose up -d --build                  # postgres + redis + migrate (migrations, puis s'arrête) + api
docker compose exec -e NODE_ENV=development api npx prisma db seed   # données + comptes de démo
```

### En local (API sur la machine, PostgreSQL et Redis dans Docker)

```bash
npm install
npm run env:init        # une seule fois : .env avec des secrets aléatoires
docker compose up -d postgres redis
npm run db:migrate      # prisma migrate deploy (compte propriétaire, via DIRECT_DATABASE_URL)
npm run db:app-role     # droits du compte de l'API miamzy_app (à relancer après une migration ; sans risque)
npm run db:seed         # seed reproductible et idempotent
npm run dev             # API sur http://localhost:3000 (rechargement automatique)
```

Ports exposés sur la machine : API `3000`, PostgreSQL `5440`, Redis `6390` (décalés pour ne pas
gêner un PostgreSQL/Redis local).

### Migrations Prisma

| Commande | Usage |
|----------|-------|
| `npm run db:migrate` | applique les migrations existantes (`prisma migrate deploy`) |
| `npm run db:migrate:dev` | crée une nouvelle migration en dev |
| `npm run db:reset` | supprime et recrée la base, puis relance le seed |

Migrations : `init` (tables + contraintes CHECK), `idempotency_keys`, `promo_codes`, `courier_positions`,
puis bloc 2 : `user_roles`, `ownership` (livreur d'une commande, compte d'une fiche livreur), `partner_tokens`.

### Seed

`npm run db:seed` génère avec une graine Faker fixe : 20 restaurants (7 cuisines, dont 3 pizzerias),
140 articles, 50 clients, 2 livreurs, 1 admin, 5 000 commandes (les payées et livrées sont attribuées
aux livreurs), ~12 450 lignes, ~4 000 paiements, 5 codes promo. Relancer le seed **n'insère rien**
(mêmes UUID, `skipDuplicates`) ; il remet seulement les comptes de démo à jour. Il refuse de tourner
avec `NODE_ENV=production`.

### Comptes de démo

Mot de passe de tous les comptes de démo : **`Miamzy-Demo-2026`** (données locales, à changer avec
`SEED_PASSWORD`). Un compte créé par `POST /auth/register` est toujours un **client**.

| Compte | Rôle | Ce qu'il peut faire |
|--------|------|---------------------|
| `client1@miamzy.fr` | CLIENT | ses commandes, payer, son profil (≈ 150 commandes) |
| `client2@miamzy.fr` | CLIENT | idem (≈ 100 commandes) — pour les démonstrations à deux clients |
| `livreur1@miamzy.fr` / `livreur2@miamzy.fr` | COURIER | les commandes qu'il livre, les passer à « livrée », envoyer sa position |
| `admin@miamzy.fr` | ADMIN | tout lire, route admin, annuler, émettre / révoquer les jetons partenaires |

Créer un autre administrateur (aucune route de l'API ne le permet) :

```bash
ADMIN_PASSWORD='un-mot-de-passe-long' npm run admin:create -- prenom.nom@miamzy.fr Prénom Nom
```

Identifiants fixes pour les démos :

| Donnée | Valeur |
|--------|--------|
| Restaurant de démo | `a0000000-0000-4000-8000-000000000001` |
| Utilisateur de démo | `b0000000-0000-4000-8000-000000000001` |
| Codes promo | `BIENVENUE10` (−10 %), `MIAM5` (−5 €), `GROSLOT` (−1 000 €, plafonné), `NOEL2025` (expiré), `SUSPENDU` (inactif) |

## Swagger

- Swagger UI : <http://localhost:3000/docs>
- Contrat JSON : <http://localhost:3000/openapi.json> (source : `docs/openapi.yaml`)
- Vérification des références du contrat : `npx tsx scripts/check-openapi.ts`
- Authentification dans Swagger : exécuter `POST /auth/login`, copier `accessToken`, bouton **Authorize**.

## Routes

Toutes les routes exigent `Authorization: Bearer <jeton>`, sauf l'inscription et la connexion.
Règles d'accès lues dans l'application : `npx tsx scripts/print-policies.ts`.

| Méthode | URL | Qui | Succès |
|---------|-----|-----|--------|
| `POST` | `/api/v1/auth/register` | public | 201 — compte CLIENT |
| `POST` | `/api/v1/auth/login` | public | 200 — `accessToken` (15 min) |
| `GET` | `/api/v1/orders?page=1&limit=20` | tous | 200 — **ses** commandes (client), celles qu'il livre (livreur), toutes (admin) |
| `GET` | `/api/v1/orders/{orderId}` | tous | 200 — même visibilité ; sinon 404 |
| `PATCH` | `/api/v1/orders/{orderId}/status` | livreur, admin | 200 — `DELIVERED` (livreur), `CANCELLED` (admin) |
| `POST` | `/api/v1/restaurants/{restaurantId}/orders` | client | 201 — commande créée pour l'appelant + `Location` |
| `GET` | `/api/v1/restaurants/{restaurantId}/orders` | admin, jeton partenaire de ce restaurant | 200 — commandes du restaurant, sans données client |
| `POST` | `/api/v1/orders/{orderId}/payments` (en-tête `Idempotency-Key`) | client propriétaire | 201 — paiement |
| `GET` | `/api/v1/restaurants?q=piz` | tous | 200 — recherche par nom |
| `GET` | `/api/v1/restaurants/{restaurantId}/menu` | tous | 200 — carte du restaurant (articles, prix) |
| `GET` / `PATCH` | `/api/v1/users/me` | tous | 200 — mon compte (avec `courierId` pour un livreur) / modifier prénom, nom, téléphone |
| `GET` | `/api/v1/users/{userId}/profile` | soi-même, admin | 200 — profil ; un autre : 404 |
| `PUT` | `/api/v1/couriers/{courierId}/position` | le livreur lui-même | 200 — position enregistrée |
| `GET` | `/api/v1/couriers/{courierId}/position` | le livreur, admin, le client qu'il livre | 200 — dernière position |
| `GET` | `/api/v1/admin/orders` | admin | 200 — toutes les commandes |
| `POST` / `GET` | `/api/v1/admin/partner-tokens` | admin | 201 / 200 — émettre / lister les jetons partenaires |
| `DELETE` | `/api/v1/admin/partner-tokens/{tokenId}` | admin | 204 — révoquer un jeton partenaire |

Conventions : montants en **centimes d'euro** (`…Cents`), dates **ISO 8601 UTC**, identifiants UUID.

### Erreurs

Toutes les erreurs ont la même forme :

```json
{
  "error": {
    "code": "ORDER_NOT_FOUND",
    "message": "La commande demandée est introuvable.",
    "details": null,
    "timestamp": "2026-11-20T10:00:00.000Z",
    "path": "/api/v1/orders/00000000-0000-4000-8000-000000000000"
  }
}
```

| HTTP | Codes |
|------|-------|
| 400 | `VALIDATION_ERROR` (paramètre d'URL ou de requête, en-tête), `INVALID_JSON`, `IDEMPOTENCY_KEY_MISSING`, `IDEMPOTENCY_KEY_INVALID` |
| 401 | `AUTHENTICATION_REQUIRED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`, `TOKEN_REVOKED`, `INVALID_CREDENTIALS` (+ `WWW-Authenticate`) |
| 403 | `FORBIDDEN` (rôle ou jeton partenaire insuffisant) |
| 404 | `ORDER_NOT_FOUND`, `RESTAURANT_NOT_FOUND`, `USER_NOT_FOUND`, `COURIER_NOT_FOUND`, `COURIER_POSITION_UNKNOWN`, `PARTNER_TOKEN_NOT_FOUND`, `ROUTE_NOT_FOUND` |
| 409 | `IDEMPOTENCY_KEY_REUSED`, `ORDER_ALREADY_PAID`, `EMAIL_ALREADY_USED`, `INVALID_STATUS_TRANSITION` |
| 413 | `PAYLOAD_TOO_LARGE` (corps > 100 Ko) |
| 415 | `UNSUPPORTED_MEDIA_TYPE` |
| 422 | `VALIDATION_ERROR` (corps JSON lisible mais invalide), `EMPTY_CART`, `INVALID_QUANTITY`, `INVALID_ORDER_STATUS`, `MENU_ITEM_NOT_IN_RESTAURANT`, `MENU_ITEM_UNAVAILABLE`, `ORDER_NOT_PAYABLE`, `PROMO_CODE_INVALID` |
| 429 | `RATE_LIMIT_EXCEEDED`, `TOO_MANY_LOGIN_ATTEMPTS` (+ `Retry-After`) |
| 503 | `LOGIN_UNAVAILABLE` (compteurs anti force brute injoignables) |
| 500 | `INTERNAL_ERROR` (aucun détail technique exposé) |

## Exemples curl

```bash
API=http://localhost:3000
R=a0000000-0000-4000-8000-000000000001   # restaurant de démo
login() { curl -s "$API/api/v1/auth/login" -H 'Content-Type: application/json' \
  -d "{\"email\":\"$1\",\"password\":\"Miamzy-Demo-2026\"}" | jq -r .accessToken; }

# Se connecter : le jeton est valable 15 minutes
TOKEN=$(login client1@miamzy.fr)
AUTH="Authorization: Bearer $TOKEN"

# Mes commandes (page 2, 50 par page) — limit > 100 est plafonné à 100
curl -s "$API/api/v1/orders?page=2&limit=50" -H "$AUTH" | jq '.pagination'

# Chercher un restaurant
curl -s "$API/api/v1/restaurants?q=piz" -H "$AUTH" | jq '.data[].name'

# Récupérer deux articles du restaurant de démo
ITEMS=($(psql "$(grep ^DATABASE_URL= .env | cut -d= -f2- | sed 's/?schema=public//')" -Atc \
  "SELECT id FROM menu_items WHERE restaurant_id='$R' ORDER BY name LIMIT 2"))

# Créer une commande (pour l'utilisateur du jeton ; code promo facultatif)
ORDER=$(curl -s -X POST "$API/api/v1/restaurants/$R/orders" -H "$AUTH" -H 'Content-Type: application/json' \
  -d "{\"items\":[{\"menuItemId\":\"${ITEMS[0]}\",\"quantity\":2},{\"menuItemId\":\"${ITEMS[1]}\",\"quantity\":1}],\"promoCode\":\"BIENVENUE10\"}" \
  | tee /dev/stderr | jq -r .id)

# Payer (rejouer cette commande avec la même clé renvoie la même réponse)
KEY=$(uuidgen)
curl -s -i -X POST "$API/api/v1/orders/$ORDER/payments" -H "$AUTH" \
  -H "Idempotency-Key: $KEY" -H 'Content-Type: application/json' -d '{"method":"CARD"}'

# Mon compte
curl -s "$API/api/v1/users/me" -H "$AUTH" | jq

# Admin : toutes les commandes, puis un jeton partenaire en lecture seule pour le restaurant de démo
ADMIN="Authorization: Bearer $(login admin@miamzy.fr)"
curl -s "$API/api/v1/admin/orders?limit=1" -H "$ADMIN" | jq '.pagination'
PARTNER=$(curl -s -X POST "$API/api/v1/admin/partner-tokens" -H "$ADMIN" -H 'Content-Type: application/json' \
  -d "{\"partnerName\":\"StatResto\",\"restaurantId\":\"$R\"}" | jq -r .accessToken)
curl -s "$API/api/v1/restaurants/$R/orders?limit=1" -H "Authorization: Bearer $PARTNER" | jq
```

## Idempotence des paiements

1. Le client génère une clé (UUID v4) **par intention de paiement** et l'envoie dans `Idempotency-Key`.
   Sans clé : `400 IDEMPOTENCY_KEY_MISSING`.
2. La clé est rattachée à l'utilisateur (celui du jeton, propriétaire de la commande) et à l'opération
   `payment:create`, et stockée dans PostgreSQL (`idempotency_keys`, contrainte
   `UNIQUE (user_id, scope, key)`), avec une empreinte SHA-256 de la requête.
3. Dans **une seule transaction** : `INSERT … ON CONFLICT DO NOTHING` réserve la clé, puis la commande
   est verrouillée (`SELECT … FOR UPDATE`), le paiement est créé, la commande passe en `PAID` et la
   réponse est mémorisée (texte JSON exact). `COMMIT`.
4. Une requête **concurrente** avec la même clé (même sur une autre instance de l'API) est bloquée par
   PostgreSQL sur l'`INSERT` jusqu'au `COMMIT` de la première, puis rejoue la réponse mémorisée.
5. Rejeu (même clé, même requête) : **même statut 201, même corps à l'octet près**, en-tête
   `Idempotent-Replayed: true`, aucun nouveau paiement.
   Même clé avec un contenu différent : `409 IDEMPOTENCY_KEY_REUSED`.
   Nouvelle clé : nouvelle opération (une commande déjà payée renvoie `409 ORDER_ALREADY_PAID`).
6. Les clés sont conservées **24 h** (`IDEMPOTENCY_TTL_HOURS`) puis purgées.
7. Filet de sécurité supplémentaire en base : `payments.order_id` est `UNIQUE`.

## Rate limiting

- **100 requêtes / 60 s par adresse IP** sur `/api/v1/*` (configurable).
- Premier middleware de l'API : une requête refusée ne lit pas son corps, n'atteint aucune route et
  **n'envoie aucune requête à PostgreSQL**.
- Compteurs dans **Redis** (fenêtre fixe, `INCR` + `PEXPIRE` dans un script Lua atomique) : la limite
  est la même que l'API tourne sur 1 ou 3 instances. Un compteur en mémoire donnerait 100 requêtes
  *par instance*, soit 300 avec 3 serveurs.
- Toutes les réponses portent `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` ; un refus
  renvoie `429 RATE_LIMIT_EXCEEDED` au format d'erreur standard avec `Retry-After` (secondes).
- IP lue sur la connexion TCP ; `X-Forwarded-For` n'est pris en compte que si `TRUST_PROXY=true`.
- Si Redis est indisponible, l'API laisse passer les requêtes (fail-open) et journalise un avertissement.

## Position des livreurs (étape 9, bonus)

Le téléphone du livreur appelle `PUT /api/v1/couriers/{courierId}/position` toutes les 5 s avec
`{ "latitude": 45.764, "longitude": 4.8357, "accuracyMeters": 8 }`.

- **Une seule ligne par livreur** (`courier_positions`, clé primaire `courier_id`, upsert atomique) : la
  position est remplacée, aucun historique, la table ne grossit pas. L'heure est celle du serveur.
- **20 requêtes / 60 s par livreur** (le rythme normal est de 12) : au-delà, `429 RATE_LIMIT_EXCEEDED`
  avec `Retry-After`. Compteur Redis `ratelimit:courier:user:<id du compte>` (bloc 2 : identité du jeton,
  plus le paramètre d'URL), donc valable sur plusieurs instances.
- Bloc 2 : seul le livreur lui-même envoie sa position ; elle est lisible par lui, un admin et le client
  dont il livre une commande payée.
- La route d'envoi a **ses propres limiteurs** et passe avant la limite générale par IP : un livreur qui
  s'emballe ne ralentit ni les autres livreurs, ni les clients, même depuis la même adresse IP. Un filet
  par IP très large (600/min) empêche de balayer des milliers d'identifiants.
- La lecture (`GET`) reste soumise à la limite générale de 100 requêtes / 60 s par IP.
- Démo à deux livreurs simulés : `scripts/preuves/etape-9.sh`.

## Sécurité (bloc 2) en bref

| Étape | Protection | Où |
|-------|-----------|-----|
| 1 | Rôles CLIENT / COURIER / ADMIN, inscription toujours CLIENT, Argon2id | `modules/auth`, `prisma/schema.prisma` |
| 2 | JWT HS256 15 min, 401 par défaut sur toute l'API, même message pour un compte inconnu | `shared/auth/tokens.ts`, `require-auth.ts` |
| 3 | Signature vérifiée, algorithme imposé, `exp` obligatoire | `verifyAccessToken` |
| 4 | Identité tirée du jeton, filtre de propriété dans la requête SQL, 404 pour la ressource d'un autre | services `orders`, `payments`, `users`, `couriers` |
| 5 | Règle d'accès sur chaque route, l'API refuse de démarrer si une route n'en a pas | `shared/auth/policy.ts` |
| 6 | 5 échecs par compte (20 par IP) ⇒ 429 + `Retry-After` pendant 15 min, journaux sans mot de passe | `modules/auth/login-guard.ts` |
| 7 | Listes blanches de champs, prix / rôle / statut jamais reçus du client, 422 sur valeur interdite | schémas Zod + services |
| 8 | Requêtes paramétrées, jokers LIKE échappés, aucun `$queryRawUnsafe` | `modules/restaurants` |
| 9 | Secrets uniquement dans `.env` (généré par `npm run env:init`), clé ≥ 32 caractères aléatoires ; gitleaks sur tout l'historique (`npm run secrets:scan`, CI, hook pre-commit) | `config/env.ts`, `scripts/init-env.sh`, `.gitleaks.toml` |
| 10 | Jeton partenaire `orders:read` limité à un restaurant, révocable | `modules/partners`, `tokens.ts` |
| cours | L'API se connecte avec un compte PostgreSQL à **droits minimaux** (`miamzy_app`) ; corps invalide ⇒ **422** | `scripts/db/app-role.sql`, `validate.ts` |

## Tests

```bash
docker compose up -d postgres redis
npm test                 # UNE commande : toute la suite (TP 1 + bloc 2)
npm run test:security    # seulement les attaques du bloc 2 (tests/security/)
npm run secrets:scan     # recherche de secrets (gitleaks) dans tout l'historique Git
npm run hooks:install    # (une fois) hook pre-commit qui refuse un commit contenant un secret
```

125 tests Vitest sur une base PostgreSQL de test isolée (`miamzy_test`) et une base Redis isolée (n° 15).
La clé de signature des tests est **générée aléatoirement à chaque lancement** (`vitest.config.ts`).

**Comptes et jetons des tests** : `tests/helpers/db.ts` recrée avant chaque test deux clients, deux livreurs
(rattachés à leur fiche) et un admin. `call(url, { as: ADMIN })` signe un vrai jeton pour l'identité voulue
(`tokenFor`), `token: null` n'envoie aucun jeton, `token: '…'` envoie un jeton falsifié. Les tests de
connexion (force brute) créent un compte avec un vrai mot de passe via `POST /auth/register`.

Tests d'attaque (`tests/security/`) — chacun rejoue l'attaque et vérifie **le refus et l'absence de
modification en base** :

| Fichier | Attaques rejouées |
|---------|-------------------|
| `jetons.test.ts` | sans jeton, expiré, sans `exp`, rôle modifié, `alg: none`, autre clé, autre algorithme |
| `acces.test.ts` | lire / payer la commande d'un autre, profil d'un autre, commander au nom d'un autre, usurper un livreur |
| `roles.test.ts` | route admin par un client, client qui se déclare livré, rôle utilisé hors de son périmètre, route sans règle |
| `force-brute.test.ts` | 6 essais sur un compte, changement d'IP, compte inconnu, pulvérisation, journaux sans mot de passe |
| `champs.test.ts` | `role: ADMIN` (profil, inscription), prix imposé, quantité négative, statut inconnu |
| `injection.test.ts` | `' OR '1'='1`, `UNION`, `DROP TABLE`, jokers `%` `_`, SQL brut non paramétré |
| `secrets.test.ts` | clé courte / répétitive / d'exemple refusée, `.env` jamais commité, secrets absents de l'historique |
| `partenaire.test.ts` | écrire avec un jeton lecture seule, autre restaurant, jeton falsifié, jeton révoqué |

Détails de la suite du TP 1, isolation et sabotage contrôlé : [`docs/tests.md`](docs/tests.md).

```bash
scripts/sabotage.sh idempotence   # ou pagination, profil : montre un test rouge puis restaure le code
```

## Régénérer les preuves

L'API de dev doit tourner sur le port 3000 (avec PostgreSQL seedé et Redis) :

```bash
export API_LOG=/tmp/miamzy-api.log
LOG_LEVEL=debug scripts/dev-restart.sh
scripts/preuves/etape-1.sh > preuves/etape-1/cinq-routes.txt
# … etape-2.sh à etape-7.sh, multi-instances.sh  (TP 1 : écrits avant l'authentification)

# Bloc 2 (les scripts se connectent avec les comptes de démo)
scripts/dev-restart.sh
for n in $(seq 1 11); do scripts/preuves/bloc2/etape-$n.sh > preuves/bloc2/etape-$n/$(ls preuves/bloc2/etape-$n); done
```

Les scripts de preuves du TP 1 appellent l'API sans jeton : depuis le bloc 2, ils reçoivent des `401`.
Leurs sorties dans `preuves/etape-*` sont celles d'avant l'authentification.
