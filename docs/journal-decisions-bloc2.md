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
