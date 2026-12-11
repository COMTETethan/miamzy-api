# Miamzy API — TP Web Services (partie 2)

**Groupe 1** — Ethan, Adrien, Safia

API REST de **Miamzy**, startup fictive de livraison de repas. Elle couvre les cinq besoins du sujet
(lister les commandes, consulter une commande, créer une commande dans un restaurant, payer une
commande, consulter un profil) ainsi que les protections des étapes 2 à 8 : erreurs uniformes,
pagination, paiement idempotent, profil sans fuite, rate limiting, codes promo et tests de régression.

| Document | Contenu |
|----------|---------|
| [`docs/openapi.yaml`](docs/openapi.yaml) | Contrat OpenAPI 3.1 (servi par Swagger UI sur `/docs`) |
| [`docs/journal-decisions.md`](docs/journal-decisions.md) | Journal de décisions, étape par étape (aussi accessible via [`DECISIONS.md`](DECISIONS.md)) |
| [`docs/journal-prompts.md`](docs/journal-prompts.md) | Journal des prompts IA (aussi accessible via [`PROMPTS.md`](PROMPTS.md)) |
| [`docs/prompt-initial.txt`](docs/prompt-initial.txt) | Prompt initial donné à l'IA pour la partie 2, tel quel |
| [`docs/tests.md`](docs/tests.md) | Documentation de la suite de tests et du sabotage |
| [`preuves/`](preuves/README.md) | Preuves réelles de chaque étape (sorties de commandes) |

## Technologies

| Rôle | Choix |
|------|-------|
| Langage / runtime | TypeScript 5.9 (strict), Node.js 24 |
| Framework HTTP | Hono 4 (`@hono/node-server`) |
| Base de données | PostgreSQL 17 |
| ORM / migrations | Prisma 6.19 |
| Validation | Zod 4 |
| Rate limiting | Redis 7 (ioredis), script Lua atomique |
| Hachage des mots de passe | Argon2id |
| Documentation | OpenAPI 3.1 + Swagger UI (`@hono/swagger-ui`) |
| Tests | Vitest 4, sur une vraie base PostgreSQL de test |
| Conteneurs | Docker + Docker Compose |
| Données de test | Faker (`fakerFR`, graine fixe) |

## Architecture

Monolithe modulaire : chaque module suit le même découpage routes → controller → service → repository.

```text
src/
├── app.ts                    # assemble l'app : rate limit → limite de taille → routes /api/v1, erreurs
├── server.ts                 # démarrage HTTP, purge des clés d'idempotence, arrêt propre
├── config/env.ts             # variables d'environnement validées par Zod au démarrage
├── modules/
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
    ├── db/prisma.ts          # client Prisma + compteur de requêtes SQL (preuves/tests)
    ├── redis.ts              # client Redis partagé
    ├── errors/               # AppError, gestionnaire global, format d'erreur unique
    ├── middleware/rate-limit.ts
    ├── validation/validate.ts # validate() Zod + lecture du JSON (400/415)
    └── utils/logger.ts       # logs JSON sans données personnelles

prisma/      schema.prisma, migrations/ (avec contraintes CHECK écrites à la main), seed.ts
tests/       tests Vitest + helpers (base de test, fixtures, appels HTTP en mémoire)
scripts/     preuves/*.sh (génèrent les preuves), sabotage.sh, dev-restart.sh, check-openapi.ts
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
| `POSTGRES_PASSWORD` / `JWT_SECRET` | **Secrets**, vides dans `.env.example`, générés par `npm run env:init` | — |
| `DATABASE_URL` | PostgreSQL de dev | `postgresql://miamzy:<POSTGRES_PASSWORD>@localhost:5440/miamzy` |
| `TEST_DATABASE_URL` | PostgreSQL de test (isolée) | `…/miamzy_test` |
| `REDIS_URL` / `TEST_REDIS_URL` | Redis de dev / de test | `redis://localhost:6390/0` et `/15` |
| `PORT` | Port HTTP | `3000` |
| `LOG_LEVEL` | `debug` affiche aussi chaque requête SQL | `info` |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW_SECONDS` | Limite par IP | `100` / `60` |
| `COURIER_RATE_LIMIT_MAX` / `COURIER_RATE_LIMIT_WINDOW_SECONDS` | Limite d'envoi de position, **par livreur** | `20` / `60` |
| `COURIER_IP_RATE_LIMIT_MAX` | Filet par IP (très large) de l'envoi de position | `600` |
| `TRUST_PROXY` | Lire l'IP dans `X-Forwarded-For` (uniquement derrière un proxy de confiance) | `false` |
| `IDEMPOTENCY_TTL_HOURS` | Durée de conservation des clés d'idempotence | `24` |

Les variables sont validées au démarrage : l'API refuse de démarrer si l'une d'elles est invalide.
Le fichier `.env` n'est jamais versionné (`.gitignore`).

## Démarrage

### Tout dans Docker

```bash
docker compose up -d --build                  # postgres + redis + api (les migrations sont appliquées au démarrage)
docker compose exec api npx prisma db seed    # 20 restaurants, 50 utilisateurs, 5 000 commandes, codes promo
```

### En local (API sur la machine, PostgreSQL et Redis dans Docker)

```bash
npm install
docker compose up -d postgres redis
npm run db:migrate      # prisma migrate deploy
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

Migrations : `init` (tables + contraintes CHECK), `idempotency_keys`, `promo_codes`, `courier_positions`.

### Seed

`npm run db:seed` génère avec une graine Faker fixe : 20 restaurants (7 cuisines), 140 articles,
50 utilisateurs (mot de passe `Miamzy2026!` haché en Argon2id), 5 000 commandes, ~12 450 lignes,
~4 000 paiements, 5 codes promo. Relancer le seed **n'insère rien** (mêmes UUID, `skipDuplicates`).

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

## Routes

| Méthode | URL | Succès |
|---------|-----|--------|
| `GET` | `/api/v1/orders?page=1&limit=20` | 200 — page de commandes + `pagination` |
| `GET` | `/api/v1/orders/{orderId}` | 200 — commande avec ses lignes |
| `POST` | `/api/v1/restaurants/{restaurantId}/orders` | 201 — commande créée + en-tête `Location` |
| `POST` | `/api/v1/orders/{orderId}/payments` (en-tête `Idempotency-Key` obligatoire) | 201 — paiement |
| `GET` | `/api/v1/users/{userId}/profile` | 200 — profil public |
| `PUT` | `/api/v1/couriers/{courierId}/position` | 200 — position du livreur enregistrée (remplace la précédente) — étape 9 |
| `GET` | `/api/v1/couriers/{courierId}/position` | 200 — dernière position connue — étape 9 |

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
| 400 | `VALIDATION_ERROR`, `INVALID_JSON`, `IDEMPOTENCY_KEY_MISSING`, `IDEMPOTENCY_KEY_INVALID` |
| 404 | `ORDER_NOT_FOUND`, `RESTAURANT_NOT_FOUND`, `USER_NOT_FOUND`, `COURIER_NOT_FOUND`, `COURIER_POSITION_UNKNOWN`, `ROUTE_NOT_FOUND` |
| 409 | `IDEMPOTENCY_KEY_REUSED`, `ORDER_ALREADY_PAID` |
| 413 | `PAYLOAD_TOO_LARGE` (corps > 100 Ko) |
| 415 | `UNSUPPORTED_MEDIA_TYPE` |
| 422 | `EMPTY_CART`, `UNKNOWN_USER`, `MENU_ITEM_NOT_IN_RESTAURANT`, `MENU_ITEM_UNAVAILABLE`, `ORDER_NOT_PAYABLE`, `PROMO_CODE_INVALID` |
| 429 | `RATE_LIMIT_EXCEEDED` (+ `Retry-After`) |
| 500 | `INTERNAL_ERROR` (aucun détail technique exposé) |

## Exemples curl

```bash
API=http://localhost:3000
R=a0000000-0000-4000-8000-000000000001   # restaurant de démo
U=b0000000-0000-4000-8000-000000000001   # utilisateur de démo

# Lister (page 2, 50 par page) — limit > 100 est plafonné à 100
curl -s "$API/api/v1/orders?page=2&limit=50" | jq '.pagination'

# Récupérer deux articles du restaurant de démo
ITEMS=($(psql "$(grep ^DATABASE_URL= .env | cut -d= -f2- | sed 's/?schema=public//')" -Atc \
  "SELECT id FROM menu_items WHERE restaurant_id='$R' ORDER BY name LIMIT 2"))

# Créer une commande (avec un code promo facultatif)
ORDER=$(curl -s -X POST "$API/api/v1/restaurants/$R/orders" -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$U\",\"items\":[{\"menuItemId\":\"${ITEMS[0]}\",\"quantity\":2},{\"menuItemId\":\"${ITEMS[1]}\",\"quantity\":1}],\"promoCode\":\"BIENVENUE10\"}" \
  | tee /dev/stderr | jq -r .id)

# Consulter la commande
curl -s "$API/api/v1/orders/$ORDER" | jq

# Payer (rejouer cette commande avec la même clé renvoie la même réponse)
KEY=$(uuidgen)
curl -s -i -X POST "$API/api/v1/orders/$ORDER/payments" \
  -H "Idempotency-Key: $KEY" -H 'Content-Type: application/json' -d '{"method":"CARD"}'

# Profil public
curl -s "$API/api/v1/users/$U/profile" | jq
```

## Idempotence des paiements

1. Le client génère une clé (UUID v4) **par intention de paiement** et l'envoie dans `Idempotency-Key`.
   Sans clé : `400 IDEMPOTENCY_KEY_MISSING`.
2. La clé est rattachée à l'utilisateur propriétaire de la commande et à l'opération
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
  avec `Retry-After`. Compteur Redis `ratelimit:courier:<id>`, donc valable sur plusieurs instances.
- La route d'envoi a **ses propres limiteurs** et passe avant la limite générale par IP : un livreur qui
  s'emballe ne ralentit ni les autres livreurs, ni les clients, même depuis la même adresse IP. Un filet
  par IP très large (600/min) empêche de balayer des milliers d'identifiants.
- La lecture (`GET`) reste soumise à la limite générale de 100 requêtes / 60 s par IP.
- Démo à deux livreurs simulés : `scripts/preuves/etape-9.sh`.

## Tests

```bash
docker compose up -d postgres redis
npm test
```

62 tests Vitest sur une base PostgreSQL de test isolée (`miamzy_test`) et une base Redis isolée (n° 15).
Détails, isolation et sabotage contrôlé : [`docs/tests.md`](docs/tests.md).

```bash
scripts/sabotage.sh idempotence   # ou pagination, profil : montre un test rouge puis restaure le code
```

## Régénérer les preuves

L'API de dev doit tourner sur le port 3000 (avec PostgreSQL seedé et Redis) :

```bash
export API_LOG=/tmp/miamzy-api.log
LOG_LEVEL=debug scripts/dev-restart.sh
scripts/preuves/etape-1.sh > preuves/etape-1/cinq-routes.txt
# … etape-2.sh à etape-7.sh, multi-instances.sh
```
