# Tests automatiques

## Lancer les tests

```bash
docker compose up -d postgres redis   # PostgreSQL + Redis (la base miamzy_test est créée au 1er démarrage)
cp .env.example .env                  # si ce n'est pas déjà fait
npm test                              # = vitest run
npm test -- --reporter=verbose        # liste détaillée des tests
```

Aucune autre étape : `tests/global-setup.ts` applique les migrations Prisma sur la base de test avant la suite.

## Isolation

| Ressource | Développement | Tests |
|-----------|---------------|-------|
| PostgreSQL | `miamzy` (`DATABASE_URL`) | `miamzy_test` (`TEST_DATABASE_URL`) |
| Redis | base n° 0 (`REDIS_URL`) | base n° 15 (`TEST_REDIS_URL`) |

- `vitest.config.ts` remplace `DATABASE_URL`/`REDIS_URL` par les URL de test et **refuse de démarrer** si la base de test est la même que celle de dev.
- `resetDatabase()` fait un `TRUNCATE … CASCADE` de toutes les tables, mais **refuse** de s'exécuter si l'URL ne contient pas `miamzy_test`. `resetRedis()` refuse si la base Redis n'est pas la n° 15.
- Les fichiers de test s'exécutent séquentiellement (`fileParallelism: false`) car ils partagent la même base.
- Chaque test repart d'un jeu de données connu (`seedFixtures()`), sans mock : les contraintes UNIQUE, CHECK, les transactions et les verrous sont ceux de PostgreSQL.
- L'API est appelée en mémoire via `app.request()` (pas de port ouvert). L'IP du client est simulée par `X-Forwarded-For` (`TRUST_PROXY=true` en test uniquement).

## Contenu de la suite (52 tests)

| Fichier | Ce qui est vérifié (au-delà du code HTTP) |
|---------|-------------------------------------------|
| `errors.test.ts` | 404 commande inexistante, 422 panier vide (et aucune commande créée), JSON illisible ⇒ 400 jamais 500, 415, 400 de validation avec détail par champ, identifiant mal formé, article d'un autre restaurant, restaurant inexistant, route inconnue — **toutes au même format** (`expectError` vérifie la liste exacte des clés). |
| `pagination.test.ts` | 20 par défaut, `limit=100000` ⇒ 100, page suivante sans recouvrement, ordre déterministe, dernière page, **SQL émis contient `LIMIT … OFFSET`**, paramètres invalides. |
| `payments.test.ts` | 3 envois même clé ⇒ réponses identiques + **1 paiement en base** ; **10 requêtes concurrentes** ⇒ 1 paiement ; clé absente/mal formée ⇒ 400 ; même clé + contenu différent ⇒ 409 ; nouvelle clé ⇒ nouvelle opération ; commande déjà payée ⇒ 409 ; clé identique pour deux utilisateurs ; clé expirée. |
| `profile.test.ts` | Colonnes sensibles présentes en base ; profil = liste blanche exacte ; aucune valeur sensible dans profil, détail et liste de commandes ; **colonne `iban` ajoutée réellement en base ⇒ jamais exposée** ; 404. |
| `rate-limit.test.ts` | 429 + `Retry-After` au format uniforme ; **deux IP indépendantes** ; **0 requête SQL** pour une requête bloquée (compteur des requêtes Prisma) ; compteur partagé entre **deux instances** de l'app ; POST bloqué ⇒ rien créé. |
| `promotions.test.ts` | Sans promo ⇒ champs et montants V1 identiques ; `promoCode: null` ; pourcentage (arrondi), montant fixe insensible à la casse, plafonnement (total ≥ 0) ; code inconnu/expiré/inactif ⇒ 422 et rien créé ; code mal formé ; réduction imposée par le client refusée ; **contrainte CHECK** en base ; fonction de calcul pure. |
| `contract.test.ts` | Les réponses ont exactement les champs déclarés dans `docs/openapi.yaml` (Order, OrderSummary, Pagination, Payment, PublicUserProfile, ErrorResponse). |

Les 6 tests minimum demandés par le sujet : paiement idempotent (`payments`), pagination plafonnée (`pagination`), profil sans données sensibles (`profile`), commande inexistante 404 (`errors`), panier vide (`errors`), commande avec code promo (`promotions`).

## Sabotage contrôlé

```bash
scripts/sabotage.sh idempotence   # contourne la réservation de clé d'idempotence
scripts/sabotage.sh pagination    # retire le plafond de 100
scripts/sabotage.sh profil        # renvoie l'objet base au lieu du DTO public (+ e-mail sélectionné)
```

Le script affiche le diff du sabotage, lance les tests concernés (rouges attendus), **restaure** le fichier d'origine (aussi en cas d'interruption, via `trap`), vérifie le SHA-256 avant/après et l'absence de code saboté, puis relance toute la suite (verte attendue). Sorties réelles dans `preuves/etape-8/`.

## Bloc 2 — tests d'attaque

Les 57 tests de `tests/security/` rejouent chacun une attaque (jeton falsifié, IDOR, route réservée, force brute,
mass assignment, injection SQL, secrets, jeton partenaire) et vérifient le refus **et** l'absence de modification
en base. Ils sont lancés avec le reste par `npm test`, ou seuls par `npm run test:security`. Détail par fichier :
[README](../README.md#tests) et [journal de décisions du bloc 2](journal-decisions-bloc2.md#étape-11--les-tests-de-sécurité).
