# Journal de décisions, bloc 2 — Groupe : Groupe 1

Membres : Ethan, Adrien, Safia

Suite du [journal du TP 1](journal-decisions.md). Même pile : TypeScript + Hono 4, PostgreSQL 17 (Prisma 6), Redis 7.
Preuves dans [`preuves/bloc2/`](../preuves/bloc2/).

## Étape 1 — Comptes et rôles

- **Ce qu'on a décidé :**
  - Trois rôles, colonne `users.role` (enum PostgreSQL `UserRole`, défaut `CLIENT`) :

    | Action | Client | Livreur | Admin | Partenaire (jeton limité, étape 10) |
    |--------|:------:|:-------:|:-----:|:-----------------------------------:|
    | S'inscrire, se connecter | oui (public) | se connecte | se connecte | — |
    | Créer une commande | oui, pour lui-même | non | non | non |
    | Lister / lire des commandes | les siennes | celles qu'il livre | toutes | celles de SON restaurant |
    | Payer une commande | la sienne | non | non | non |
    | Passer une commande à « livrée » | non | celles qu'il livre | oui | non |
    | Annuler une commande | non | non | oui | non |
    | Lire / modifier un profil | le sien | le sien | lire tous | non |
    | Envoyer sa position | non | la sienne | non | non |
    | Chercher un restaurant | oui | oui | oui | non |
    | Route admin (toutes les commandes), émettre / révoquer un jeton partenaire | non | non | oui | non |

  - Mot de passe haché avec **Argon2id** (m = 19 Mo, t = 2, p = 1 : paramètres minimum recommandés par l'OWASP), un sel aléatoire par compte (inclus dans le hash). 12 caractères minimum, 128 maximum.
  - `POST /api/v1/auth/register` crée toujours un **CLIENT** : le schéma de validation est une liste blanche (`firstName, lastName, email, phone, password`), tout autre champ (`role`, `isAdmin`…) est ignoré, et le service écrit `role: 'CLIENT'` en dur.
  - La réponse d'inscription est un DTO construit champ par champ (`AccountDto`), lu en base avec un `select` qui ne contient pas `password_hash`.
  - **Personne ne peut créer d'administrateur par l'API.** Un admin se crée avec `npm run admin:create` (accès au serveur et à la base nécessaires), le mot de passe passant par une variable d'environnement.
  - Jeu de données : 51 clients (dont `client1@miamzy.fr` et `client2@miamzy.fr`), 2 livreurs, 1 admin. Le seed refuse de tourner avec `NODE_ENV=production` (mot de passe de démo public) et accepte `SEED_PASSWORD` pour le changer. Il met à jour les comptes de démo sans rien supprimer (base de dev existante conservée).
- **Pourquoi :**
  - SHA-256 est conçu pour être rapide : une carte graphique en calcule des milliards par seconde, une base volée se casse en heures. Argon2id est lent exprès et coûteux en mémoire (≈ 50 ms et 19 Mo par essai), ce qui rend la force brute hors de prix. Le sel unique empêche les tables précalculées et cache que deux comptes ont le même mot de passe (preuve : `client1` et `client2` ont le même mot de passe de démo et des hash différents).
  - Si le client pouvait choisir son rôle, il suffirait d'ajouter `"role": "ADMIN"` à l'inscription (cas 6 de la partie 1, « tarif agent »).
- **Ce qu'on a écarté, et pourquoi :**
  - bcrypt : correct, mais tronque à 72 octets et ne coûte pas de mémoire (plus facile à paralléliser sur GPU).
  - Refuser l'inscription (400) quand `role` est envoyé : l'API du TP 1 refuse les champs inconnus, mais ici le sujet demande que le compte soit créé client « quoi qu'on envoie ». Ignorer est sans danger car le rôle n'est jamais lu depuis la requête.
  - Une route « créer un admin » réservée aux admins : une seule faille d'autorisation donnerait tout ; le premier admin poserait de toute façon le problème de l'œuf et de la poule.
  - `prisma migrate reset` pour recharger les données : il efface toute la base de dev ; le seed met à jour les comptes de démo à la place.

## Étape 2 — Une connexion qui rend un jeton

- **Ce qu'on a décidé :**
  - `POST /api/v1/auth/login` renvoie `{ accessToken, tokenType: "Bearer", expiresIn: 900 }` (en-tête `Cache-Control: no-store`).
  - Contenu du jeton : `sub` (id), `role`, `typ: "access"`, `iss`, `iat`, `exp`, `jti`. **Pas** d'e-mail, de nom, de téléphone, ni rien de secret : un JWT est seulement encodé en base64, n'importe qui peut le lire (preuve : la partie centrale décodée avec `base64 -d`).
  - Signature **HS256** (HMAC-SHA256, `hono/jwt`, aucune dépendance ajoutée), avec une clé `JWT_SECRET` d'au moins 32 caractères lue dans l'environnement ; l'API refuse de démarrer sans elle.
  - Durée de vie **15 minutes** (`JWT_TTL_SECONDS`, 900 max imposé par la validation de la configuration). À l'expiration : `401 TOKEN_EXPIRED`, l'application renvoie l'utilisateur vers la connexion.
  - Mauvais identifiants : `401 INVALID_CREDENTIALS`, « E-mail ou mot de passe incorrect. », **même code, même message** que le compte existe ou non. Pour un e-mail inconnu, on vérifie quand même un hash Argon2 factice : la réponse prend le même temps (sinon un attaquant mesure les temps de réponse pour savoir quels e-mails sont inscrits, cas 2 de la partie 1).
  - Authentification **par défaut** : les routes publiques (inscription, connexion) sont montées en premier, puis `v1.use(requireAuth)` s'applique à **tout le reste**, y compris une route inconnue ou ajoutée demain. Sans jeton : `401 AUTHENTICATION_REQUIRED` + en-tête `WWW-Authenticate: Bearer`.
  - Contrat OpenAPI passé en **2.0.0** : l'authentification obligatoire est un changement cassant (une requête sans jeton reçoit 401), assumé car l'API n'était pas encore en production. Les chemins `/api/v1` sont gardés. Swagger a un bouton « Authorize ».
  - Tests : chaque appel des tests du TP 1 envoie un jeton signé avec une clé aléatoire générée à chaque lancement (`vitest.config.ts`).
- **Pourquoi :**
  - HS256 : un seul service signe et vérifie ses propres jetons, une clé symétrique suffit et reste simple à protéger (une variable d'environnement).
  - 15 minutes limitent la fenêtre d'utilisation d'un jeton volé, puisqu'un JWT ne se révoque pas facilement.
  - Le rôle dans le jeton évite une requête en base à chaque appel ; il est fiable seulement parce que la signature est vérifiée (étape 3).
- **Ce qu'on a écarté, et pourquoi :**
  - RS256 / ES256 : utiles quand d'autres services vérifient les jetons sans pouvoir en signer. Ce n'est pas notre cas, et cela ajoute une paire de clés à gérer.
  - Jeton de rafraîchissement (refresh token) : plus confortable, mais il faut le stocker, le faire tourner et le révoquer. Hors du temps imparti, on se reconnecte toutes les 15 minutes.
  - Sessions côté serveur (cookie + Redis) : révocables immédiatement, mais elles exigent une protection CSRF et ne correspondent pas à une API consommée par des applications mobiles.
  - Messages distincts (« mot de passe incorrect » / « aucun compte ») : ils révèlent quels e-mails ont un compte.
  - Décorer chaque route avec un middleware d'authentification : une route oubliée serait ouverte. Le middleware global ferme tout par défaut.

## Étape 3 — Un jeton qu'on ne peut pas modifier

- **Ce qu'on a décidé :**
  - Le code **vérifie** le jeton, il ne se contente pas de le lire. La seule ligne qui l'ouvre est `verify(token, env.JWT_SECRET, { alg: 'HS256', iss: 'miamzy-api' })` dans `src/shared/auth/tokens.ts`. Il n'y a aucun `decode()` ni `JSON.parse(atob(...))` dans `src/` (preuve : `grep`).
  - L'algorithme est **imposé par le serveur** (HS256). L'en-tête `alg` du jeton n'est pas cru : `alg: none`, HS512 ou RS256 sont refusés, même si le reste est correct.
  - Après la signature, le contenu est contrôlé : `exp` obligatoire (un jeton sans expiration serait valable pour toujours), `typ = access`, `sub` présent, `role` parmi les trois rôles connus.
  - Toute anomalie donne la même réponse : `401 INVALID_TOKEN`, « Jeton invalide. », sans dire ce qui cloche.
  - Les attaques sont rejouées automatiquement dans `tests/security/jetons.test.ts` : rôle modifié, `alg: none`, autre clé, autre algorithme, jeton sans `exp`, jeton expiré, absence de jeton sur chaque route.
- **Pourquoi :**
  - Le rôle est dans le jeton et l'API s'y fie pour ses autorisations : si une modification n'était pas détectée, n'importe quel client deviendrait admin en éditant son jeton sur jwt.io (cas 3 de la partie 1). Changer un seul caractère du contenu rend la signature HMAC fausse, et seul le détenteur de la clé peut en calculer une nouvelle.
  - Un message unique n'aide pas l'attaquant à ajuster sa falsification.
- **Ce qu'on a écarté, et pourquoi :**
  - Laisser la bibliothèque choisir l'algorithme d'après l'en-tête du jeton : c'est la faille classique `alg: none` / confusion RS256-HS256.
  - Relire l'utilisateur en base à chaque requête pour revérifier son rôle : plus sûr si un rôle est retiré, mais c'est une requête SQL par appel. On accepte qu'un rôle retiré reste actif au plus 15 minutes (durée du jeton).

## Étape 4 — Chacun ses commandes

- **Ce qu'on a décidé :**
  - L'identité vient **uniquement du jeton vérifié** (`c.get('principal')`), jamais de l'URL ni du corps. `userId` est retiré du corps de création de commande ; s'il est encore envoyé, il est ignoré et la commande est créée pour l'appelant.
  - Le filtre de propriété est **dans la requête SQL** : `WHERE id = $1 AND user_id = $2` (`findFirst({ where: { id, ...visibleOrders(principal) } })`), et non dans une vérification faite après coup sur un objet déjà chargé.
  - Visibilité : un **client** voit ses commandes ; un **livreur** celles qu'il livre (nouvelle colonne `orders.courier_id`, attribuée dans le seed aux commandes payées ou livrées) ; un **admin** voit tout.
  - Commande, profil ou fiche livreur d'un autre : **404**, avec le même code et le même message qu'une ressource inexistante (`ORDER_NOT_FOUND`, `USER_NOT_FOUND`, `COURIER_NOT_FOUND`).
  - Payer la commande d'un autre : 404, et rien n'est écrit (ni paiement, ni clé d'idempotence).
  - Nouvelle route `GET /users/me` (« mon compte », avec e-mail) : le client n'a pas d'identifiant à deviner.
  - Position des livreurs (étape 9 du TP 1, Safia) : la fiche `couriers` est rattachée à un compte (`couriers.user_id`). Seul ce livreur envoie sa position. Elle est lisible par lui, un admin, et le client dont il livre une commande payée. La limite par livreur est maintenant comptée sur l'identité du jeton : la limite connue n° 3 de l'étape 9 (un tiers qui fait bloquer un livreur en appelant son URL) est corrigée.
- **Pourquoi :**
  - 404 plutôt que 403 : un 403 confirme que la commande existe. Avec des identifiants qu'on peut énumérer, c'est déjà une fuite (combien de commandes, lesquelles existent). Pour le client honnête, « pas à vous » et « n'existe pas » mènent au même résultat.
  - Un identifiant dans l'URL n'est qu'une adresse, pas une autorisation (cas 1 de la partie 1, le bulletin de Léa). Les UUID ne sont pas devinables, mais un identifiant fuit (lien partagé, journaux) : ce n'est pas une protection.
  - Un filtre dans la requête ne peut pas être oublié entre la lecture et la vérification, et la liste paginée compte le bon total.
  - Suivre la position d'une personne est une donnée sensible (RGPD) : seul celui qui attend sa commande en a besoin.
- **Ce qu'on a écarté, et pourquoi :**
  - 403 : il révèle l'existence de la ressource.
  - Garder `userId` dans le corps et vérifier qu'il est égal à celui du jeton : deux sources pour la même information, c'est une erreur qui attend son heure.
  - Laisser un admin passer commande ou payer au nom d'un client : non demandé, et cela brouille la traçabilité.

## Étape 5 — Des routes réservées

- **Ce qu'on a décidé :**
  - Routes réservées : `GET /admin/orders` (toutes les commandes de tous les clients) → **ADMIN** ; `PATCH /orders/{id}/status` → **COURIER, ADMIN** ; créer une commande et payer → **CLIENT** ; envoyer une position → **COURIER**. La liste complète, lue dans l'application elle-même, est dans la preuve (`scripts/print-policies.ts`).
  - Le contrôle est déclaré **sur chaque route**, à côté du handler : `.get('/admin/orders', allow('ADMIN'), controller.listAllOrders)`. Un rôle non listé reçoit **403 FORBIDDEN** ; sans jeton c'est **401**, car l'authentification passe avant.
  - **Refus par défaut, à deux niveaux** : (1) l'authentification est globale (étape 2), donc une route sans règle exige au moins un jeton ; (2) au démarrage, `assertEveryRouteHasPolicy(app)` parcourt toutes les routes de `/api/v1` et **refuse de démarrer** si l'une d'elles n'a ni `allow(...)` ni `publicRoute()`. Un test vérifie qu'une route ajoutée sans règle fait échouer le démarrage.
  - Changement de statut : liste blanche des transitions **par rôle** (livreur : `PAID → DELIVERED` sur les commandes qu'il livre ; admin : `PAID → DELIVERED`, `PENDING → CANCELLED`). Statut inconnu : 422. Transition interdite : 409. Commande d'un autre livreur : 404. La mise à jour est conditionnelle (`UPDATE … WHERE id = $1 AND status = 'PAID'`) : deux requêtes simultanées ne peuvent pas la faire passer deux fois.
  - Le service refuse aussi un CLIENT (seconde ligne de défense si la règle de la route était retirée par erreur).
- **Pourquoi :**
  - Cacher un bouton dans l'application ne protège rien : la route reste appelable avec curl (cas 5 de la partie 1). La règle doit être côté serveur, au niveau de la route.
  - On oublie facilement un contrôle sur une nouvelle route. Avec le contrôle au démarrage, un oubli n'est pas « ouvert en production » : l'API ne démarre pas et le développeur le voit tout de suite.
  - 403 et non 404 pour la route admin : son existence n'est pas un secret (elle est dans le contrat), seul son usage est réservé.
- **Ce qu'on a écarté, et pourquoi :**
  - Un middleware global avec une table « chemin → rôles » loin des routes : on ne voit plus la règle en lisant la route, et la table se désynchronise des chemins.
  - Contrôler le rôle dans chaque contrôleur (`if (role !== 'ADMIN')`) : facile à oublier, sans vérification automatique.
  - Une route d'attribution des commandes aux livreurs : non demandée. L'attribution est faite par le seed (et en base pour la preuve).

## Étape 6 — Une connexion qu'on ne peut pas forcer

- **Ce qu'on a décidé :**
  - On compte les **échecs** de connexion **par compte ET par IP**, dans Redis (partagé entre instances, script Lua atomique comme au TP 1) :
    - par **compte** (clé = empreinte SHA-256 de l'e-mail, l'adresse n'est pas stockée en clair) : **5 échecs ⇒ compte bloqué 15 minutes** ;
    - par **IP** : 20 échecs (tous comptes confondus) ⇒ IP bloquée 15 minutes.
  - Le blocage est vérifié **avant** le mot de passe : pendant le blocage, même le bon mot de passe reçoit **429 `TOO_MANY_LOGIN_ATTEMPTS`** avec `Retry-After` (en secondes). Le 5e échec pose (ou prolonge) le blocage à 15 minutes pleines.
  - Une connexion réussie remet à zéro le compteur du compte, pas celui de l'IP.
  - Un e-mail **inconnu** se bloque exactement comme un vrai compte : le blocage ne révèle pas quels comptes existent.
  - Journaux : chaque échec écrit `{ message: "Échec de connexion", account: "c***@miamzy.fr", ip, accountFailures, ipFailures }`, le blocage écrit « Compte bloqué après trop d'échecs ». **Jamais le mot de passe tenté**, ni l'e-mail complet (preuve : `grep` du mot de passe tenté dans les journaux ⇒ 0 ; test automatique avec un espion sur le logger).
  - Si Redis est injoignable : **fail-closed** sur la connexion (`503 LOGIN_UNAVAILABLE`), alors que le rate limiting général du TP 1 reste fail-open. Les jetons déjà émis continuent de fonctionner.
  - Paramètres configurables : `LOGIN_MAX_FAILURES`, `LOGIN_LOCK_SECONDS`, `LOGIN_IP_MAX_FAILURES`.
- **Pourquoi :**
  - La limite du TP 1 (100 requêtes/min par IP) ne suffit pas : elle laisse 144 000 essais par jour sur un compte depuis une seule IP, et un attaquant avec 50 IP en a 50 fois plus. Elle ne compte pas non plus les échecs, seulement les requêtes.
  - **Par compte** : c'est la seule façon d'arrêter un attaquant qui change d'IP à chaque essai (botnet, proxies). 5 essais suffisent largement à quelqu'un qui a fait une faute de frappe. 15 minutes ralentissent la force brute à 480 essais par jour au maximum, au lieu de millions.
  - **Par IP** : contre la pulvérisation (« password spraying »), où l'on essaie *un* mot de passe courant sur des milliers de comptes. Le compteur par compte ne se déclencherait jamais. 20 laisse de la marge à une famille ou un bureau derrière la même IP.
  - Fail-closed : sans compteur, la protection disparaît silencieusement ; on préfère un 503 temporaire sur une seule route.
- **Ce qu'on a écarté, et pourquoi :**
  - Compter par IP seulement : contourné en changeant d'IP.
  - Blocage définitif ou déblocage par un admin : un attaquant pourrait bloquer pour de bon n'importe quel compte dont il connaît l'e-mail (déni de service). Limite connue, même avec 15 minutes : il peut garder un compte bloqué en réessayant toutes les 15 minutes. La parade (CAPTCHA, ou lien de déblocage envoyé par e-mail) dépasse le TP.
  - Délai progressif (1 s, 2 s, 4 s…) : plus doux pour l'utilisateur, mais le sujet demande un 429 explicite après 5 échecs.
  - Compteur dans PostgreSQL (colonne `failed_attempts`) : écriture en base à chaque essai, c'est-à-dire charger la base qu'on veut protéger. Redis a déjà l'expiration automatique.

## Étape 7 — Des champs et des valeurs vérifiés

- **Ce qu'on a décidé :**
  - Pour chaque route d'écriture, la liste des champs que le client **peut** envoyer (schéma Zod, liste blanche) :

    | Route | Champs acceptés | Valeurs permises | Calculé par le serveur, jamais reçu |
    |-------|-----------------|------------------|-------------------------------------|
    | `POST /auth/register` | firstName, lastName, email, phone, password | e-mail valide, mot de passe 12 à 128 caractères | `role` (= CLIENT), `id`, `passwordHash`, dates |
    | `PATCH /users/me` | firstName, lastName, phone | 1 à 100 caractères, téléphone | `role`, `email`, `passwordHash`, `id` |
    | `POST /restaurants/{id}/orders` | items[{menuItemId, quantity}], promoCode | quantité entière de 1 à 50 ; article du restaurant et disponible | prix unitaire, totaux, réduction, frais, `status` (= PENDING), `userId` (= jeton) |
    | `PATCH /orders/{id}/status` | status | PENDING, PAID, DELIVERED, CANCELLED, puis transitions par rôle | qui a le droit (jeton), `paidAt` |
    | `POST /orders/{id}/payments` | method | CARD, PAYPAL, MEAL_VOUCHER | montant (= total de la commande en base) |
    | `PUT /couriers/{id}/position` | latitude, longitude, accuracyMeters | bornes géographiques | horodatage (heure du serveur) |

  - Les champs **non prévus** ne sont **jamais écrits**. Sur l'inscription, le profil et la commande, ils sont **ignorés** (le sujet le demande : « le prix envoyé est ignoré », « le rôle ne change pas »). Paiement et position gardent le refus strict du TP 1 (400). Dans les deux cas, le service construit les données à écrire **champ par champ** (`{ firstName: input.firstName, … }`), jamais par `...req.body`.
  - Codes : un corps illisible ou un type faux (quantité `"deux"`) ⇒ **400** ; une valeur bien typée mais interdite ⇒ **422** : quantité négative, nulle ou supérieure à 50 (`INVALID_QUANTITY`), statut inconnu (`INVALID_ORDER_STATUS`, avec la liste des valeurs permises).
- **Pourquoi :**
  - Une liste déroulante dans l'application ne contraint rien : la requête peut être écrite à la main (cas 6 de la partie 1, billet « agent » à 0 €). Un prix, un rôle ou un statut venant du client donne au client le pouvoir de les choisir.
  - Recopier champ par champ protège même si quelqu'un élargit un jour le schéma : `role` ne passerait pas pour autant.
  - 422 et non 400 pour une quantité négative : le JSON est valide et le type correct, c'est la valeur qui viole une règle (même logique que `EMPTY_CART` au TP 1).
- **Ce qu'on a écarté, et pourquoi :**
  - Refuser (400) tout champ inconnu sur toutes les routes : plus strict, mais contraire au résultat attendu (« ignoré ») et cassant pour les anciennes applications qui envoient encore `userId`.
  - Laisser `quantity: min(1)` dans le schéma : la quantité négative donnerait 400 au lieu du 422 attendu.
  - Liste noire (`delete body.role`) : chaque nouveau champ sensible serait accepté par défaut.

## Étape 8 — Une recherche sans injection

- **Ce qu'on a décidé :**
  - `GET /api/v1/restaurants?q=piz` cherche dans le nom, sans tenir compte de la casse (les restaurants italiens du seed s'appellent « Pizzeria … »). La réponse est paginée comme les commandes. Route ouverte aux trois rôles.
  - La requête est construite par **Prisma, avec des paramètres** : `WHERE name ILIKE $1 … LIMIT $2 OFFSET $3`. Le texte reçu est envoyé à PostgreSQL **à côté** de la requête, jamais **dedans** (preuve : requête réellement envoyée, lue dans le journal Prisma).
  - Les jokers de `LIKE` (`%`, `_`, `\`) sont **échappés** avant la recherche (`escapeLike`). Vérification faite : Prisma ne les échappe pas lui-même (`contains: '%'` renvoyait les 20 restaurants). Ce n'est pas une injection SQL, mais `?q=%` aurait renvoyé toute la table.
  - `q` : 1 à 50 caractères, obligatoire (400 sinon).
  - **Audit du SQL brut** du projet : 4 requêtes, toutes en *tagged template* Prisma (`` $queryRaw`… ${orderId}` ``, où chaque `${}` devient un paramètre `$1`) dans le paiement et l'idempotence. Aucun `$queryRawUnsafe` / `$executeRawUnsafe` dans `src/`, et un test automatique le vérifie. Les seuls `Unsafe` sont dans les tests (noms de tables lus dans `pg_tables`, pas d'entrée utilisateur).
- **Pourquoi :**
  - Si le texte de l'utilisateur est collé dans le SQL, il devient du code : `' OR '1'='1` transforme la condition en « toujours vrai » et renvoie toute la table ; `' UNION SELECT email FROM users --` lirait une autre table (cas 7 de la partie 1). Avec une requête paramétrée, ce texte reste une chaîne qu'on cherche dans les noms : 0 résultat.
  - Un ORM ne protège pas d'office : il protège tant qu'on utilise son API et ses requêtes paramétrées. `$queryRawUnsafe` avec une concaténation serait aussi vulnérable qu'un `db.query("..." + q)`. D'où l'audit et le test.
- **Ce qu'on a écarté, et pourquoi :**
  - Échapper les apostrophes à la main (`q.replace("'", "''")`) : fragile (encodages, autres caractères spéciaux). Le paramètre règle le problème à la source.
  - Recherche plein texte PostgreSQL (`tsvector`) : plus puissante, mais inutile pour 20 restaurants et hors sujet.
  - Refuser les apostrophes dans `q` : « L'Atelier » est un vrai nom de restaurant. La sécurité ne doit pas dépendre du filtrage des caractères.

## Étape 9 — Aucun secret dans le code

- **Ce qu'on a décidé :**
  - **Nos secrets** :
    1. `JWT_SECRET`, la clé de signature des jetons : celui qui l'a fabrique des jetons admin ;
    2. `POSTGRES_PASSWORD`, le mot de passe de la base (aussi présent dans `DATABASE_URL` et `TEST_DATABASE_URL`) ;
    3. `SEED_PASSWORD` (facultatif), le mot de passe des comptes de démo ;
    4. `ADMIN_PASSWORD`, utilisé une fois par `npm run admin:create`.

    Redis n'a pas de mot de passe : il n'écoute que sur `127.0.0.1`. En production, il en faudrait un, rangé de la même façon.
  - **Où ils vivent** : uniquement dans le fichier `.env` de chaque poste (droits 600), ignoré par Git (`.gitignore`) et jamais commité (preuve : `git log --all -- .env` est vide). Le code ne fait que **lire l'environnement** (`env.JWT_SECRET`), validé au démarrage.
  - `.env.example` est versionné **sans aucune valeur** pour les secrets (`POSTGRES_PASSWORD=`, `JWT_SECRET=`, `<POSTGRES_PASSWORD>` dans les URL).
  - **Nouveau membre du groupe** : `npm run env:init` crée son `.env` à partir de `.env.example` avec des secrets **aléatoires générés sur sa machine** (`openssl rand`). Rien ne circule entre nous : en développement, chacun a sa base et sa clé. En production, les secrets seraient dans le gestionnaire de secrets de l'hébergeur (variables d'environnement chiffrées), jamais dans le dépôt ni sur Discord.
  - `docker-compose.yml` n'a **plus de valeur par défaut** pour un secret (`${POSTGRES_PASSWORD:?…}` au lieu de `${POSTGRES_PASSWORD:-change-me}`) : sans `.env`, Docker refuse de démarrer au lieu de prendre un mot de passe connu de tous.
  - Clé de signature : 64 caractères aléatoires (`openssl rand -base64 48`). L'API **refuse de démarrer** si la clé fait moins de 32 caractères, contient moins de 16 caractères différents (`aaaa…`) ou ressemble à une valeur d'exemple (`change-me`, `secret`, `password`…). En test, une clé aléatoire est générée à chaque lancement.
  - **Historique** : l'ancien mot de passe de développement `change-me` est dans l'historique (`.env.example`, `docker-compose.yml`, scripts de preuves du TP 1). Comme le dit l'astuce, on ne réécrit pas l'historique, on **change le secret** : le mot de passe de la base locale a été remplacé (`ALTER USER … PASSWORD`) par une valeur aléatoire qui n'est que dans `.env`. Preuve : `change-me` est refusé par PostgreSQL. La clé JWT et le nouveau mot de passe ne figurent dans aucun des commits.
  - Les mots de passe de démo (`Miamzy2026!` au TP 1, `Miamzy-Demo-2026` aujourd'hui) restent visibles dans le dépôt : ce sont des données de test publiques, pas des secrets. Le seed refuse de tourner en production, et `SEED_PASSWORD` permet de les changer.
- **Pourquoi :**
  - Un dépôt public est copié en quelques minutes par des robots qui cherchent des clés. Git n'oublie rien : un secret retiré dans le commit suivant reste lisible avec `git show` (cas 8 de la partie 1). La seule réponse à un secret qui a fuité est de le **remplacer**.
  - Avec la clé JWT, on signe un jeton `role: ADMIN` valide : toute la sécurité des étapes 2 à 5 en dépend. 32 caractères aléatoires (≥ 192 bits ici) rendent la clé impossible à deviner par force brute.
  - Un secret par défaut dans `docker-compose.yml` finit toujours en production « parce que ça marchait ».
- **Ce qu'on a écarté, et pourquoi :**
  - Réécrire l'historique (`git filter-repo`) pour effacer `change-me` : les clones et forks existants le gardent. Ça ne remplace pas la rotation, et ça casse l'historique partagé du groupe.
  - Partager un `.env` commun dans le groupe (Discord, e-mail) : le secret se retrouve copié partout, sans contrôle. Chacun génère le sien.
  - Un gestionnaire de secrets (Vault, Doppler…) pour le développement : disproportionné pour un projet local.

## Étape 10 — Un jeton partenaire en lecture seule

- **Ce qu'on a décidé :**
  - **Ce que dit le jeton** : un JWT signé avec la même clé, de type `typ: "partner"`, qui porte trois limites :
    - **à qui** : `jti`, l'identifiant d'une ligne de la nouvelle table `partner_tokens` (nom du partenaire, admin qui l'a émis) ;
    - **à quoi** : `scope: "orders:read"`, le seul droit qui existe pour un partenaire ;
    - **où** : `rid`, un seul restaurant.

    S'y ajoute la durée, `exp` : 30 jours par défaut, 90 au maximum. Le jeton n'a **pas de rôle** : ce n'est pas un utilisateur.
  - **Où on vérifie ce droit** :
    1. `requireAuth` vérifie la signature puis, pour un jeton partenaire, **lit la ligne en base** : jeton inconnu, révoqué ou expiré ⇒ `401 TOKEN_REVOKED` ;
    2. la règle de la route, `permit({ roles: ['ADMIN'], scopes: ['orders:read'] })` sur `GET /restaurants/{id}/orders` seulement. Toutes les autres routes utilisent `allow(...rôles)`, qui refuse un jeton partenaire (403) : créer, payer, lister les commandes des clients, changer un statut, routes admin ;
    3. le service compare le restaurant demandé à celui du jeton : un autre restaurant ⇒ **403**.
  - Réponse partenaire **minimale** : statut, nombre d'articles, montants, date. **Aucune donnée client** (ni identifiant, ni nom), lue avec un `select` dédié.
  - **Retirer l'accès** : `DELETE /admin/partner-tokens/{id}` remplit `revoked_at` ; le jeton est refusé dès la requête suivante. Les autres partenaires ont leur propre ligne et ne sont pas touchés (preuve avec deux partenaires).
  - Émission et révocation : routes **admin** uniquement. Le jeton est montré **une seule fois** à l'émission ; la base ne garde que ses caractéristiques, pas le jeton.
- **Pourquoi :**
  - C'est le contraire du cas 4 de la partie 1 (clé d'API NutriApp qui ouvrait les 12 000 adhérents) : une clé limitée à **qui / quoi / combien de temps**. Une fuite du jeton expose les statistiques d'un seul restaurant, en lecture, jusqu'à sa révocation.
  - Un partenaire n'est pas un utilisateur : lui donner un rôle (même « CLIENT ») lui ouvrirait des routes par accident. Avec un type de jeton distinct, il ne passe que là où une règle l'accepte explicitement (refus par défaut, étape 5).
  - Un JWT seul ne se révoque pas avant son expiration. Pour un jeton de 30 jours, c'est inacceptable ; la ligne en base permet de couper un partenaire précis tout de suite. Le coût (une lecture SQL par appel partenaire) ne touche que les partenaires.
  - 403 et non 404 pour un autre restaurant : le partenaire connaît les restaurants. Ce qui compte, c'est que son jeton ne couvre pas celui-ci.
- **Ce qu'on a écarté, et pourquoi :**
  - Une clé d'API fixe dans un en-tête `X-Api-Key` : sans limite de ressource ni de durée intégrée, c'est exactement le cas 4.
  - Une liste de révocation en mémoire : perdue au redémarrage et fausse avec plusieurs instances.
  - Tout OAuth 2 (serveur d'autorisation, `client_credentials`, écran de consentement) : le sujet demande seulement l'idée du jeton limité. L'écran de consentement est le bonus (étape 12), non fait.

## Étape 11 — Les tests de sécurité

- **Ce qu'on a décidé :**
  - **57 tests d'attaque** dans `tests/security/`, au moins un par règle du cours, chacun **rejoue l'attaque** et vérifie le refus : le bon code d'erreur **et** l'absence de modification en base (pas de paiement créé, rôle inchangé, statut inchangé, table intacte…) :

    | Règle | Fichier | Exemples d'attaques rejouées |
    |-------|---------|------------------------------|
    | Authentifier | `jetons.test.ts` | sans jeton, jeton expiré, sans `exp`, rôle modifié, `alg: none`, autre clé, HS512 |
    | Autoriser l'accès aux données | `acces.test.ts` | commande, profil ou paiement d'un autre, commande « au nom » d'un autre, position d'un autre livreur |
    | Autoriser par rôle, refus par défaut | `roles.test.ts` | route admin par un client, client qui se déclare livré, route ajoutée sans règle |
    | Limiter les essais | `force-brute.test.ts` | 6 essais, changement d'IP, compte inconnu, pulvérisation, journaux sans mot de passe |
    | Valider les entrées | `champs.test.ts` | `role: ADMIN`, prix imposé, quantité négative, statut inconnu |
    | Ne jamais coller du texte dans du SQL | `injection.test.ts` | `' OR '1'='1`, `UNION`, `DROP TABLE`, jokers LIKE, SQL brut non paramétré |
    | Protéger les secrets | `secrets.test.ts` | clé faible refusée, `.env` jamais commité, secrets absents de l'historique |
    | Limiter les jetons | `partenaire.test.ts` | écriture avec un jeton lecture seule, autre restaurant, jeton falsifié ou révoqué |

  - **Une seule commande** : `npm test` lance les 122 tests : les 62 du TP 1 (adaptés pour s'authentifier), 3 vérifications de contrat ajoutées pour les nouvelles routes, et les 57 attaques du bloc 2. `npm run test:security` ne lance que les attaques.
  - **Comptes et jetons des tests** : les fixtures recréent avant chaque test deux clients, deux livreurs et un admin. Les jetons sont signés directement par `signAccessToken` avec une **clé générée aléatoirement à chaque lancement** (`vitest.config.ts`) : rapide, et sans secret écrit dans le dépôt. Les tests de connexion passent par la vraie route (`POST /auth/register` puis `/auth/login`) pour tester Argon2 et le blocage de bout en bout. Les jetons falsifiés sont fabriqués dans le test (base64url, `hono/jwt` avec une autre clé).
  - Tous les tests du TP 1 passent toujours. Seuls changements : ils envoient un jeton, `userId` n'est plus dans le corps, et deux attentes reflètent des décisions du bloc 2 (champ non prévu ignoré au lieu de 400, quantité hors plage en 422).
  - Le README explique comment lancer l'API (Docker ou local), les tests, créer les comptes de démo (`npm run db:seed`) et un admin (`npm run admin:create`).
- **Pourquoi :**
  - Une protection sans test disparaît au premier refactoring. Le test d'attaque est la preuve qu'elle existe **et** qu'elle tient encore.
  - Vérifier seulement le code (403) ne suffit pas : une API pourrait répondre 403 *après* avoir écrit en base. Chaque test regarde aussi la base.
  - Signer les jetons dans les tests plutôt que passer par la connexion évite 100 hachages Argon2 (lents exprès) et les blocages anti force brute entre tests.
- **Ce qu'on a écarté, et pourquoi :**
  - Tests contre l'API de dev (curl) : dépendants des données, non reproductibles. Les scripts de preuves servent à montrer, les tests à garantir.
  - Un scanner automatique (OWASP ZAP) : utile en complément, mais il ne connaît pas nos règles métier (qui a le droit de payer quoi).
  - Mocker Prisma : on ne verrait ni les contraintes, ni les filtres SQL réellement envoyés.

## Étape 12 — Bonus : l'écran d'autorisation

Non réalisé. Le jeton partenaire de l'étape 10 est émis par un admin, pas consenti par le client.

## Compléments après le chapitre 2 du cours

Après relecture du cours (« Sécuriser une API »), trois écarts entre le cours et notre API ont été corrigés.
Preuves : [`preuves/bloc2/cours-chap2/`](../preuves/bloc2/cours-chap2/).

### Un compte de base avec le minimum de droits (notion 7)

- **Ce qu'on a décidé :**
  - L'API se connecte avec un compte dédié, **`miamzy_app`** : `SELECT, INSERT, UPDATE, DELETE` sur les tables métier, rien d'autre. Il n'est propriétaire d'aucune table (donc ni `DROP` ni `ALTER`), n'a ni `TRUNCATE` ni `CREATE` sur le schéma, et n'a aucun accès à `_prisma_migrations`.
  - Le compte **propriétaire** (`miamzy`) ne sert qu'aux migrations. Prisma utilise `directUrl` (`DIRECT_DATABASE_URL`) pour les migrations et `url` (`DATABASE_URL` = `miamzy_app`) pour l'API et le seed.
  - Les droits sont dans un seul script SQL idempotent (`scripts/db/app-role.sql`), appliqué :
    - à l'initialisation d'un volume neuf (`docker/02-app-role.sh`) ;
    - après les migrations par le service Docker ponctuel `migrate` ;
    - à la main sur une base existante (`npm run db:app-role`).

    Les « default privileges » donnent automatiquement les mêmes droits aux tables créées par les futures migrations.
  - Docker : `migrate` (compte propriétaire) applique les migrations puis les droits, et s'arrête. `api` démarre ensuite avec `miamzy_app` et **ne reçoit jamais le mot de passe propriétaire**.
  - Le mot de passe `APP_DB_PASSWORD` est généré par `npm run env:init`, vit uniquement dans `.env` et doit être alphanumérique (au moins 24 caractères), ce qui empêche toute injection SQL par le script de droits.
  - Les tests gardent le compte propriétaire sur leur base isolée : ils vident les tables avec `TRUNCATE` et modifient le schéma (test de la colonne `iban`).
- **Pourquoi :**
  - Si un attaquant prend la main sur l'API (injection oubliée, faille dans une dépendance), il hérite de ses droits sur la base. Avec le compte propriétaire, il pouvait supprimer les tables ou en créer pour exfiltrer des données. Avec `miamzy_app`, le pire possible est borné à ce que l'API sait déjà faire. Essai réel sur une base jetable : `DROP TABLE orders` ⇒ `must be owner of table orders`.
- **Ce qu'on a écarté, et pourquoi :**
  - Des droits par colonne (par exemple interdire `UPDATE` de `users.role`) : plus fin, mais à maintenir à chaque migration. La liste blanche applicative (étape 7) couvre ce cas.
  - La Row Level Security (piste notée au TP 1) : le filtre de propriété est déjà dans chaque requête (étape 4). La RLS demanderait de transmettre l'utilisateur courant à chaque transaction.
  - Limite connue : en développement, le compte propriétaire est aussi superutilisateur (image Docker officielle). En production, il ne devrait pas l'être non plus.

### 422 pour une requête lisible mais invalide (notion 6)

- **Ce qu'on a décidé :** un **corps JSON** lisible mais invalide (mauvais type, format, valeur hors liste) renvoie maintenant **`422 VALIDATION_ERROR`**, avec le détail des champs. **400** reste réservé à une requête **mal formée** : paramètre d'URL ou de requête invalide, en-tête invalide (`Idempotency-Key`), JSON illisible (`INVALID_JSON`). Le contrat passe en 2.1.0, et toutes les routes avec corps documentent la réponse 422.
- **Pourquoi :** c'est la convention du cours (« 422 : requête lisible mais invalide ») et elle est cohérente avec nos 422 métier (`EMPTY_CART`, `INVALID_QUANTITY`). Le client distingue « je n'ai pas su lire ta requête » (400) de « je l'ai lue, mais son contenu est refusé » (422).
- **Ce qu'on a écarté, et pourquoi :** garder 400 partout (décision du TP 1) : défendable, mais en désaccord avec le cours et avec nos propres 422 métier. Passer aussi les paramètres d'URL en 422 : un identifiant d'URL invalide désigne une ressource qui ne peut pas exister, la requête est mal formée.
- **Conséquence sur le TP 1 :** trois tests attendaient 400 pour un corps invalide (coordonnées impossibles, données de commande invalides, code promo mal formé) ; ils attendent maintenant 422. Le format d'erreur et le code `VALIDATION_ERROR` sont inchangés.

### Recherche automatique de secrets (notion 8)

- **Ce qu'on a décidé :**
  - **gitleaks** (image Docker, version figée) sur **tout l'historique** : `npm run secrets:scan` en local, et **à chaque push et pull request** en CI (`.github/workflows/secrets.yml`, `fetch-depth: 0`).
  - Un **hook pre-commit** (`npm run hooks:install`) refuse un commit dont les fichiers ajoutés contiennent un secret (preuve : commit d'une fausse clé Stripe refusé).
  - Premier passage : 30 alertes, **toutes dans les preuves**. Deux sortes :
    - des `Idempotency-Key` (des UUID qui ne donnent aucun accès) : exception dans `.gitleaks.toml` ;
    - des JWT de démonstration complets dans d'anciennes versions des preuves des étapes 2 à 4 : jetons de 15 minutes, expirés, ou volontairement falsifiés (étape 3). Un JWT ne révèle pas la clé qui le signe.

    Les 14 empreintes historiques restantes sont acceptées une par une dans `.gitleaksignore`, avec leur justification. Pour la suite, les scripts de preuves abrègent les jetons **aussi dans les corps de réponse**.
  - Vérification inverse : sur le dossier de travail, gitleaks trouve bien les trois secrets du fichier `.env` (non versionné). Le détecteur fonctionne.
- **Pourquoi :** notre preuve de l'étape 9 était une recherche **manuelle** des secrets connus. Un outil automatique trouve aussi ceux qu'on ne connaît pas (une clé collée par erreur), et le hook les arrête **avant** qu'ils entrent dans l'historique, là où il faudrait sinon les changer.
- **Ce qu'on a écarté, et pourquoi :** le secret scanning de GitHub (payant pour un dépôt privé) ; réécrire l'historique pour effacer les vieux jetons expirés (inutile, ils ne donnent plus aucun accès).
