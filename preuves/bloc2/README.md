# Preuves — bloc 2 (« Attaquer, puis sécuriser »)

Chaque fichier est la **sortie réelle** d'un script de `scripts/preuves/bloc2/`, exécuté contre l'API de dev
(PostgreSQL seedé, Redis). Les commandes affichées sont exactement celles exécutées. Seuls les jetons sont abrégés
à l'affichage (`Bearer eyJhbGciOiJIU…`) ; la requête envoyée utilise le jeton complet.

| Étape | Résultat attendu | Preuve |
|-------|------------------|--------|
| 1 — Comptes et rôles | inscription toujours CLIENT, aucun mot de passe lisible ni renvoyé, 2 clients / 1 livreur / 1 admin au moins | [`etape-1/comptes-et-roles.txt`](etape-1/comptes-et-roles.txt) (table des utilisateurs) ; tableau rôles / droits dans [`docs/journal-decisions-bloc2.md`](../../docs/journal-decisions-bloc2.md) |
| 2 — Connexion | 200 + jeton de 15 min, 401 même message, 401 sans jeton sur les routes du TP 1, 401 jeton expiré | [`etape-2/connexion-et-jeton.txt`](etape-2/connexion-et-jeton.txt) |
| 3 — Jeton infalsifiable | rôle modifié, `alg: none`, autre clé : 401 | [`etape-3/jetons-falsifies.txt`](etape-3/jetons-falsifies.txt) |
| 4 — Chacun ses commandes | deux clients, mêmes requêtes, côte à côte | [`etape-4/deux-clients-cote-a-cote.txt`](etape-4/deux-clients-cote-a-cote.txt) |
| 5 — Routes réservées | route admin : admin 200, client 403, sans jeton 401 ; livreur « livrée » oui, client non | [`etape-5/routes-reservees.txt`](etape-5/routes-reservees.txt) |
| 6 — Force brute | série de 6 appels : 5 × 401 puis 429 + `Retry-After` avec le bon mot de passe ; journaux sans mot de passe | [`etape-6/force-brute.txt`](etape-6/force-brute.txt) |
| 7 — Champs et valeurs | `role` ignoré, quantité négative 422, prix ignoré, statut inconnu 422 | [`etape-7/champs-et-valeurs.txt`](etape-7/champs-et-valeurs.txt) |
| 8 — Recherche sans injection | `?q=piz` → pizzerias, `?q=' OR '1'='1` → 0, ligne de code, requête envoyée à PostgreSQL | [`etape-8/recherche-sans-injection.txt`](etape-8/recherche-sans-injection.txt) |
| 9 — Aucun secret | recherche des secrets dans tout l'historique Git, `.env` ignoré, `.env.example` vide | [`etape-9/secrets-et-historique.txt`](etape-9/secrets-et-historique.txt) |
| 10 — Jeton partenaire | lecture 200, création / paiement 403, autre restaurant 403 ; révocation | [`etape-10/jeton-partenaire.txt`](etape-10/jeton-partenaire.txt) |
| 11 — Tests de sécurité | sortie de `npm test` (122 tests, dont 57 attaques) | [`etape-11/tests-securite.txt`](etape-11/tests-securite.txt) |
| 12 — Bonus | non réalisé | — |
| Cours ch. 2 — moindre privilège | l'API se connecte avec `miamzy_app` (lire et écrire des lignes uniquement) | [`cours-chap2/compte-moindre-privilege.txt`](cours-chap2/compte-moindre-privilege.txt) |
| Cours ch. 2 — validation | corps lisible mais invalide ⇒ 422, requête mal formée ⇒ 400 | [`cours-chap2/validation-422.txt`](cours-chap2/validation-422.txt) |
| Cours ch. 2 — secrets | gitleaks : historique propre, `.env` détecté, hook pre-commit qui refuse un secret, CI | [`cours-chap2/recherche-de-secrets.txt`](cours-chap2/recherche-de-secrets.txt) |

Régénérer : voir la section « Régénérer les preuves » du [README](../../README.md).
