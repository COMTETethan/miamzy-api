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
