# Captures d'écran à prendre

Le sujet demande des **captures** comme preuves. Les fichiers `.txt` de ce dossier contiennent déjà
les sorties réelles ; les captures se prennent en rejouant les mêmes commandes (terminal, Bruno ou
Swagger). Enregistrez chaque image dans le dossier de l'étape, avec le nom proposé.

## Captures automatiques via Swagger (méthode utilisée)

```bash
docker compose stop api && npm run dev     # API hors Docker : le rate limiting voit les vraies IP
node scripts/captures-swagger.mjs          # ou « node scripts/captures-swagger.mjs 4. » pour l'étape 4 seulement
```

Le script pilote **Swagger UI dans Brave (headless)** avec `puppeteer-core` : il ouvre l'opération,
clique « Try it out », remplit les paramètres et le corps, clique « Execute » et capture le bloc.
Les requêtes partent donc réellement de Swagger vers l'API (pas de barre d'URL ni de favoris : le
navigateur est sans interface, mais l'URL appelée est visible dans « Request URL »). Trois cas ne
passent pas par Swagger, et sont des **sorties réelles de commandes** affichées dans une page
« Terminal » : les tables PostgreSQL (1.6, 3.3, 4.2, colonnes de 5.1), la boucle de 200 requêtes et
le compteur Redis (6.1, 6.3), les tests (8.x), et le paiement **sans** clé (4.4), car Swagger refuse
d'envoyer une requête dont l'en-tête obligatoire est vide. Les captures « côte à côte » (4.1, 5.1,
6.3) sont des montages ImageMagick de captures réelles.

Étape 6 : le client A est `curl --interface 127.0.0.1`, le client B est le navigateur (il se connecte
en `::1`) ; pour le 429 dans Swagger, le script épuise d'abord le quota de `::1` avec curl.

## Alternative : séance guidée dans votre terminal

```bash
cd TP1
scripts/captures-guidees.sh        # ou scripts/captures-guidees.sh 4.1 pour reprendre à la capture 4.1
```

Mettez le terminal en plein écran. Pour chaque capture, le script affiche la commande et son
résultat ; appuyez sur **Impr. écran** (mode « fenêtre »), revenez au terminal et appuyez sur
**Entrée** : la capture est copiée automatiquement dans `preuves/<étape>/` avec le bon nom.
`s` + Entrée passe une capture, `r` + Entrée relance la commande. Pour l'étape 6, le script
arrête le conteneur `api`, lance `npm run dev`, puis remet le conteneur en route.

## Préparation (une fois)

```bash
cd TP1
docker compose up -d --build                  # postgres + redis + api sur http://localhost:3000
docker compose exec api npx prisma db seed    # sans effet si la base est déjà remplie

# Variables pratiques pour toutes les commandes ci-dessous
API=http://localhost:3000
R=a0000000-0000-4000-8000-000000000001        # restaurant de démo
U=b0000000-0000-4000-8000-000000000001        # utilisateur de démo
PSQL="psql $(grep -E '^DATABASE_URL=' .env | cut -d= -f2- | sed 's/?schema=public//')"   # URL lue dans .env
read -r I1 I2 <<< "$($PSQL -Atc "SELECT string_agg(id::text,' ') FROM (SELECT id FROM menu_items WHERE restaurant_id='$R' ORDER BY name LIMIT 2) t")"
```

> **Rate limiting** : 100 requêtes/min par IP. Si une capture affiche un 429 imprévu, remettez les
> compteurs à zéro : `docker compose exec redis redis-cli FLUSHDB`.

## Liste

✅ = capture présente dans ce dossier. Toutes les captures de la liste sont faites.

| # | Fichier | Ce que la capture doit montrer | Comment |
|---|---------|--------------------------------|---------|
| 0.1 | ✅ [`etape-0/capture-contrat.png`](etape-0/capture-contrat.png) | Le contrat dans Swagger UI : les 5 routes visibles | Navigateur sur <http://localhost:3000/docs> |
| 0.1b | ✅ [`etape-0/capture-contrat-routes.png`](etape-0/capture-contrat-routes.png) | Les 5 routes regroupées par ressource (Orders, Payments, Users) | Swagger, sous l'en-tête |
| 0.2 | ✅ [`etape-0/capture-contrat-erreurs.png`](etape-0/capture-contrat-erreurs.png) | Une route dépliée avec ses réponses 400/404/409/422/429/500 et le schéma `ErrorResponse` | Swagger : déplier `POST /orders/{orderId}/payments` |
| 1.1 | ✅ [`etape-1/capture-liste.png`](etape-1/capture-liste.png) | `GET /api/v1/orders` → 200, 20 éléments, `pagination.total` ≈ 5000 | `curl -s -i $API/api/v1/orders \| head -20` puis `curl -s $API/api/v1/orders \| jq '{n: (.data\|length), pagination}'` |
| 1.2 | ✅ [`etape-1/capture-detail.png`](etape-1/capture-detail.png) | `GET /api/v1/orders/{id}` → 200 avec les lignes | `curl -s -i $API/api/v1/orders/$($PSQL -Atc "SELECT id FROM orders LIMIT 1")` |
| 1.3 | ✅ [`etape-1/capture-creation.png`](etape-1/capture-creation.png) | `POST …/restaurants/{id}/orders` → **201 Created** + en-tête `Location` | `curl -s -i -X POST $API/api/v1/restaurants/$R/orders -H 'Content-Type: application/json' -d "{\"userId\":\"$U\",\"items\":[{\"menuItemId\":\"$I1\",\"quantity\":2}]}"` |
| 1.4 | ✅ [`etape-1/capture-paiement.png`](etape-1/capture-paiement.png) | `POST /orders/{id}/payments` → 201 | Payer la commande créée en 1.3 (voir 4.1) |
| 1.5 | ✅ [`etape-1/capture-profil.png`](etape-1/capture-profil.png) | `GET /users/{id}/profile` → 200 | `curl -s -i $API/api/v1/users/$U/profile` |
| 1.6 | ✅ [`etape-1/capture-base.png`](etape-1/capture-base.png) | 20 restaurants et 5 000+ commandes dans PostgreSQL | `$PSQL -c "SELECT (SELECT count(*) FROM restaurants) restaurants, (SELECT count(*) FROM orders) orders"` |
| 2.1 | ✅ [`etape-2/capture-404.png`](etape-2/capture-404.png) | Commande inexistante → 404 `ORDER_NOT_FOUND` | `curl -s -i $API/api/v1/orders/00000000-0000-4000-8000-000000000000` |
| 2.2 | ✅ [`etape-2/capture-panier-vide.png`](etape-2/capture-panier-vide.png) | Panier vide → 422 `EMPTY_CART`, message explicite | `curl -s -i -X POST $API/api/v1/restaurants/$R/orders -H 'Content-Type: application/json' -d "{\"userId\":\"$U\",\"items\":[]}"` |
| 2.3 | ✅ [`etape-2/capture-json-illisible.png`](etape-2/capture-json-illisible.png) | JSON cassé → 400 `INVALID_JSON` (pas 500) | `curl -s -i -X POST $API/api/v1/restaurants/$R/orders -H 'Content-Type: application/json' -d '{"userId": oops'` |
| 3.1 | ✅ [`etape-3/capture-100000.png`](etape-3/capture-100000.png) | `?limit=100000` → 100 éléments, `pagination.limit = 100` | `curl -s "$API/api/v1/orders?limit=100000" \| jq '{nbElements: (.data\|length), pagination}'` |
| 3.2 | ✅ [`etape-3/capture-page-2.png`](etape-3/capture-page-2.png) | La page suivante (`page: 2`) | `curl -s "$API/api/v1/orders?page=2" \| jq '{nbElements: (.data\|length), pagination}'` |
| 3.3 | ✅ [`etape-3/capture-explain.png`](etape-3/capture-explain.png) | `EXPLAIN ANALYZE` : `Limit (actual rows=100)` + `Index Scan` | `$PSQL -c "EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 100 OFFSET 100"` |
| 4.1 | ✅ [`etape-4/capture-trois-envois.png`](etape-4/capture-trois-envois.png) | **Les 3 réponses côte à côte**, identiques (même `id` de paiement) | Créer une commande (1.3), puis `KEY=$(uuidgen)` et 3 fois : `curl -s -i -X POST $API/api/v1/orders/$ORDER/payments -H "Idempotency-Key: $KEY" -H 'Content-Type: application/json' -d '{"method":"CARD"}'` |
| 4.2 | ✅ [`etape-4/capture-table-payments.png`](etape-4/capture-table-payments.png) | **Le contenu de la table `payments`** : une seule ligne pour la commande | `$PSQL -c "SELECT id, order_id, amount_cents, method FROM payments WHERE order_id='$ORDER'"` |
| 4.3 | ✅ [`etape-4/capture-nouvelle-cle.png`](etape-4/capture-nouvelle-cle.png) | Nouvelle clé sur une autre commande → nouveau paiement (201, autre `id`) | Même commande qu'en 4.1 mais sur une 2e commande créée, avec `$(uuidgen)` |
| 4.4 | ✅ [`etape-4/capture-sans-cle.png`](etape-4/capture-sans-cle.png) | Sans en-tête → 400 `IDEMPOTENCY_KEY_MISSING` | La commande 4.1 sans `-H "Idempotency-Key: …"` |
| 4.4b | ✅ [`etape-4/capture-commande-deja-payee.png`](etape-4/capture-commande-deja-payee.png) | Nouvelle clé sur une commande déjà payée → 409 `ORDER_ALREADY_PAID` (Swagger) | Swagger : `POST /orders/{id}/payments` avec une nouvelle clé |
| 4.5 | ✅ [`etape-4/capture-cle-reutilisee.png`](etape-4/capture-cle-reutilisee.png) | Même clé, `"method":"PAYPAL"` → 409 `IDEMPOTENCY_KEY_REUSED` | Commande 4.1 avec `-d '{"method":"PAYPAL"}'` |
| 5.1 | ✅ [`etape-5/capture-profil-et-colonnes.png`](etape-5/capture-profil-et-colonnes.png) | **La réponse du profil à côté de la liste des colonnes** de `users` (email, phone, password_hash présents en base, absents de la réponse) | Deux terminaux côte à côte : `curl -s $API/api/v1/users/$U/profile \| jq` et `$PSQL -c "\d users"` |
| 5.2 | ✅ [`etape-5/capture-commande-sans-user.png`](etape-5/capture-commande-sans-user.png) | Dans une commande, `user` = `{ id, displayName }` seulement | `curl -s $API/api/v1/orders/$ORDER \| jq '{id, user}'` |
| 6.1 | ✅ [`etape-6/capture-boucle-200.png`](etape-6/capture-boucle-200.png) | **Boucle de 200 requêtes** : `100 200` et `100 429` | Voir l'encadré ci-dessous (API en local) |
| 6.2 | ✅ [`etape-6/capture-429.png`](etape-6/capture-429.png) | Réponse 429 avec `Retry-After` et le format d'erreur uniforme | `curl -s -i --interface 127.0.0.1 "$API/api/v1/orders?limit=1"` juste après la boucle |
| 6.3 | ✅ [`etape-6/capture-deuxieme-client.png`](etape-6/capture-deuxieme-client.png) | Le client B (autre IP) reçoit 200 pendant que A est bloqué | `curl -s -i --interface 127.0.0.2 "$API/api/v1/orders?limit=1" \| head -8` |
| 6.4 | `etape-6/capture-trois-serveurs.png` *(facultatif)* | 3 instances : 100 succès au total | `API_LOG=/tmp/api.log scripts/preuves/multi-instances.sh` (API en local) |
| 7.1 | ✅ [`etape-7/capture-sans-promo.png`](etape-7/capture-sans-promo.png) | La commande **sans** code promo : `discountCents: 0`, même total qu'avant | `curl -s -X POST $API/api/v1/restaurants/$R/orders -H 'Content-Type: application/json' -d @preuves/etape-7/requete-commande.json \| jq 'del(.items)'` |
| 7.2 | ✅ [`etape-7/capture-avec-promo.png`](etape-7/capture-avec-promo.png) | **La même commande avec** `BIENVENUE10` : `discountCents` > 0, total réduit | `jq -c '. + {promoCode: "BIENVENUE10"}' preuves/etape-7/requete-commande.json \| curl -s -X POST $API/api/v1/restaurants/$R/orders -H 'Content-Type: application/json' -d @- \| jq 'del(.items)'` |
| 7.3 | ✅ [`etape-7/capture-promo-invalide.png`](etape-7/capture-promo-invalide.png) | Code expiré → 422 `PROMO_CODE_INVALID` | Même commande avec `"NOEL2025"` |
| 8.1 | ✅ [`etape-8/capture-tests-verts.png`](etape-8/capture-tests-verts.png) | `npm test` : 52 tests verts | `npm test -- --reporter=verbose` (nécessite `postgres` et `redis` lancés) |
| 8.2 | ✅ [`etape-8/capture-test-rouge.png`](etape-8/capture-test-rouge.png) | **Un test rouge après sabotage**, puis la restauration | `scripts/sabotage.sh pagination` (ou `idempotence`) : capturer la partie « Tests avec le code saboté » |
| 8.3 | ✅ inclus dans [`etape-8/capture-test-rouge.png`](etape-8/capture-test-rouge.png) | La fin du même script : 52 verts après restauration | Bas de la sortie de `scripts/sabotage.sh` |
| 9.1 | ✅ [`etape-9/position-livreurs.txt`](etape-9/position-livreurs.txt) | **Démo à deux livreurs simulés** : 50 envois d'un livreur ⇒ `20 200` et `30 429` ; l'autre livreur (même IP) reste en 200 ; compteurs Redis séparés ; 1 ligne par livreur (sortie réelle, pas de capture Swagger : la démo est un scénario de plusieurs appels) | `scripts/preuves/etape-9.sh > preuves/etape-9/position-livreurs.txt` (API lancée, base seedée ; `API=http://localhost:3100` si le port 3000 est pris) |

### Étape 6 : lancer l'API en local (obligatoire pour les captures 6.x)

Derrière le proxy de ports de Docker, l'API voit toutes les requêtes venir de la même IP
(`172.25.0.1`) : on ne pourrait pas montrer deux clients distincts. Pour ces captures :

```bash
docker compose stop api                       # libère le port 3000
docker compose exec redis redis-cli FLUSHDB   # compteurs à zéro
npm run dev                                   # dans un autre terminal (API locale sur le port 3000)

# Capture 6.1 — boucle de 200 requêtes du client A
for i in $(seq 200); do curl -s -o /dev/null -w '%{http_code}\n' --interface 127.0.0.1 "$API/api/v1/orders?limit=1"; done | sort | uniq -c
```

Après les captures : `Ctrl+C` sur `npm run dev`, puis `docker compose start api`.

## Pour la démo

Trois résultats attendus sont tirés au sort et doivent être montrés en direct. Les plus probables
sont ceux des captures marquées en gras ci-dessus ; avoir les commandes prêtes dans un fichier ou une
collection Bruno fait gagner du temps.
