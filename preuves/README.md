# Preuves

Toutes les preuves sont des **sorties réelles** de commandes (curl, psql, Vitest), produites par les
scripts de `scripts/preuves/` et `scripts/sabotage.sh` : chaque fichier commence par la commande
exécutée, suivie de sa sortie brute. Elles peuvent être régénérées à tout moment (voir le README).
Chaque preuve a été générée au moment de l'étape correspondante : par exemple, les réponses de
commandes de l'étape 1 ne contiennent pas encore `promoCode`/`discountCents` (ajoutés à l'étape 7).

| Étape | Fichier | Ce qu'il montre |
|-------|---------|-----------------|
| 0 | [`etape-0/capture-contrat.png`](etape-0/capture-contrat.png), [`capture-contrat-routes.png`](etape-0/capture-contrat-routes.png) | Swagger UI : contrat 1.1.0 et les 5 routes |
| 0 | [`etape-0/openapi-check.txt`](etape-0/openapi-check.txt) | Le contrat se parse, 5 routes, toutes les réponses documentées, toutes les `$ref` résolues |
| 1 | [`etape-1/seed-et-comptages.txt`](etape-1/seed-et-comptages.txt) | 2e exécution du seed : 0 insertion (pas de doublon) ; 20 restaurants, 5 000 commandes ; 0 commande incohérente |
| 1 | [`etape-1/cinq-routes.txt`](etape-1/cinq-routes.txt) | Les 5 routes appelées avec curl ; création ⇒ 201 + `Location` ; persistance vérifiée avec psql |
| 1 | [`etape-1/docker-compose.txt`](etape-1/docker-compose.txt) | API lancée par Docker Compose (migrations au démarrage), routes et Swagger en 200, seed dans le conteneur |
| 2 | [`etape-2/erreurs-format-unique.txt`](etape-2/erreurs-format-unique.txt) | 404 commande inexistante, 422 panier vide, 400 JSON illisible (+ 400 validation, 404 route, 415) — même format |
| 2 | [`etape-2/capture-404.png`](etape-2/capture-404.png) | Swagger : commande inexistante → 404 au format d'erreur unique |
| 2 | [`etape-2/tests-vitest.txt`](etape-2/tests-vitest.txt) | Tests des erreurs au moment de l'étape 2 |
| 3 | [`etape-3/pagination.txt`](etape-3/pagination.txt) | 20 par défaut, page 2, `limit=100000` ⇒ 100, **SQL réel** (logs Prisma) et `EXPLAIN ANALYZE` |
| 3 | [`etape-3/capture-100000.png`](etape-3/capture-100000.png) | Swagger : `page=2&limit=100000` → `pagination.limit = 100` |
| 4 | [`etape-4/paiement-idempotent.txt`](etape-4/paiement-idempotent.txt) | 3 envois ⇒ 3 réponses de même SHA-256, 1 ligne dans `payments` ; nouvelle clé ; sans clé ⇒ 400 ; contenu différent ⇒ 409 ; 20 requêtes parallèles ⇒ 1 paiement |
| 4 | [`etape-4/capture-commande-deja-payee.png`](etape-4/capture-commande-deja-payee.png) | Swagger : nouvelle clé sur une commande déjà payée → 409 `ORDER_ALREADY_PAID` |
| 4 | [`etape-4/trois-instances-concurrence.txt`](etape-4/trois-instances-concurrence.txt) | 30 paiements simultanés sur **3 instances** de l'API ⇒ 1 seul paiement |
| 5 | [`etape-5/profil-sans-fuite.txt`](etape-5/profil-sans-fuite.txt) | Colonnes de `users` en base, réponse du profil, recherche des valeurs sensibles dans toutes les routes |
| 6 | [`etape-6/rate-limiting.txt`](etape-6/rate-limiting.txt) | Boucle de 200 requêtes : 100 × 200 / 100 × 429 ; `Retry-After` ; 2e client non bloqué ; 0 requête SQL pour les refus |
| 6 | [`etape-6/trois-instances.txt`](etape-6/trois-instances.txt) | 210 requêtes d'une IP sur 3 instances ⇒ 100 succès au total (compteur Redis partagé) |
| 7 | [`etape-7/avant-commande-sans-promo.txt`](etape-7/avant-commande-sans-promo.txt) | Réponse capturée **avant** l'ajout des codes promo |
| 7 | [`etape-7/avec-et-sans-promo.txt`](etape-7/avec-et-sans-promo.txt) | Même commande sans/avec code, comparaison avec la réponse d'avant (aucun champ supprimé, mêmes montants), codes refusés, plafonnement |
| 8 | [`etape-8/tests-verts.txt`](etape-8/tests-verts.txt) | `npm test` : 52 tests verts (sortie détaillée) |
| 8 | [`etape-8/sabotage-idempotence.txt`](etape-8/sabotage-idempotence.txt) | Sabotage de l'idempotence ⇒ 3 tests rouges ⇒ restauration ⇒ 52 verts |
| 8 | [`etape-8/sabotage-pagination.txt`](etape-8/sabotage-pagination.txt) | Plafond retiré ⇒ 1 rouge (250 éléments) ⇒ restauration ⇒ 52 verts |
| 8 | [`etape-8/sabotage-profil.txt`](etape-8/sabotage-profil.txt) | DTO contourné ⇒ 1 rouge ⇒ restauration ⇒ 52 verts |
| 8 | [`etape-8/typecheck-build.txt`](etape-8/typecheck-build.txt) | `tsc --noEmit` et build sans erreur |
| 9 | [`etape-9/position-livreurs.txt`](etape-9/position-livreurs.txt) | Démo à **deux livreurs simulés** (même IP) : envoi + lecture de la position ; le livreur qui envoie 50 positions reçoit 20 × 200 puis 30 × 429 (`Retry-After`) ; l'autre livreur et les clients ne sont pas ralentis ; compteurs Redis indépendants ; 1 ligne par livreur en base |

Le sujet demande aussi des captures d'écran : elles sont dans chaque dossier (`capture-*.png`), prises
via Swagger UI. Leur liste et la façon de les régénérer sont dans [`CAPTURES.md`](CAPTURES.md).

## Bloc 2

Les preuves du bloc 2 (sécurité) sont dans [`bloc2/`](bloc2/README.md).
