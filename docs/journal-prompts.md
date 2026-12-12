# Journal de prompts — Groupe : Groupe 1

Membres : Ethan, Adrien, Safia

> IA utilisée : Claude (Claude Code), pour la partie 2. La partie 1 (`REPONSES.md`) a été faite sans IA, sauf
> la requête et la réponse paginées du cas 3, générées avec Claude Opus 5.5 et signalées comme telles dans ce fichier.
> Le groupe a décidé, l'IA a exécuté.
>
> Historique Git : le projet a été développé en local, étape par étape, puis publié d'un seul bloc sur
> GitHub. Les commits ont été reconstitués après coup, un ou plusieurs par étape, pour rendre le
> déroulé lisible : leurs dates ne reflètent pas le moment réel du travail. Les dates de génération
> des fichiers de `preuves/` (20 et 21 novembre) sont, elles, celles de l'exécution réelle.

## Prompt initial (toutes étapes)

**Ce qu'on a demandé à l'IA** : le prompt rédigé par Adrien, fourni tel quel dans [`prompt-initial.txt`](prompt-initial.txt), qui
reprend les étapes 0 à 8 du TP avec la stack imposée (TypeScript, Hono, PostgreSQL, Prisma, Zod,
Vitest, Docker Compose). Il oblige à vérifier chaque étape avant la suivante, à n'inventer aucune
preuve et à tenir à jour le contrat et les journaux.

**Ce qu'elle a bien fait** : elle a suivi l'ordre des étapes, écrit le contrat avant le
code, et produit pour chaque étape des scripts qui régénèrent les preuves (sorties réelles de curl,
psql et Vitest) au lieu de résultats rédigés à la main.

**Ce qu'on a dû corriger, et pourquoi** :
- Elle n'avait pas commité le projet : on a demandé un historique Git avec plusieurs commits par
  étape, parce que le sujet exige que le contrat soit commité
  avant le code et que l'historique montre la progression.
- Elle a rédigé les preuves sous forme de fichiers texte : on prend nous-mêmes les captures d'écran
  demandées par le sujet (liste dans `preuves/CAPTURES.md`).
- Le prompt initial couvre aussi la partie 1, alors qu'on l'avait déjà faite sans IA : on a oublié de
  lui dire de l'ignorer. Elle n'a rien rédigé : on lui a seulement demandé de recopier nos réponses
  dans `REPONSES.md`.

## Étape 0 — Choisir et décrire
**Ce qu'on a demandé à l'IA** : choisir la stack, définir les ressources, les routes, les réponses et
les erreurs, écrire `docs/openapi.yaml` et la première ligne du journal de décisions, avant tout code.

**Ce qu'elle a bien fait** : des URL sans verbe sous `/api/v1`, des montants en centimes
entiers suffixés `Cents`, des dates ISO 8601 UTC, un format d'erreur unique, et la distinction
400 / 422 / 409 justifiée dans le journal.

**Ce qu'on a dû corriger, et pourquoi** : elle avait choisi la dernière version de Prisma
publiée sur npm ; on a gardé Prisma 6.19, parce que la 8 n'est qu'une préversion et que la 7 impose
des *driver adapters* qu'on ne saurait pas justifier pour 5 routes, et parce que la 6.19 était déjà installée sur nos machines.

## Étape 1 — Les cinq routes qui marchent
**Ce qu'on a demandé à l'IA** : implémenter les 5 routes, un seed de 20 restaurants et 5 000
commandes qui ne crée pas de doublon, et le Docker Compose.

**Ce qu'elle a bien fait** : prix calculés côté serveur, vérification que l'article
appartient au restaurant, prix copiés dans les lignes de commande, contraintes `CHECK` en base. Le
seed est reproductible (graine fixe) et la 2e exécution n'insère rien.

**Ce qu'on a dû corriger, et pourquoi** :
- Le chemin vers `docs/openapi.yaml` ne fonctionnait pas une fois l'API compilée dans l'image Docker
  (Swagger cassé) : corrigé en chemin relatif à la racine du projet. Ce n'est apparu qu'en lançant
  l'image, d'où l'intérêt de tester le conteneur et pas seulement `npm run dev`.
- Les ports par défaut (5432, 6379) étaient déjà pris sur la machine : PostgreSQL est publié sur 5440
  et Redis sur 6390.

## Étape 2 — Des erreurs qui disent la vérité
**Ce qu'on a demandé à l'IA** : un seul format d'erreur, un gestionnaire global, et les trois cas
404 / panier vide / JSON illisible.

**Ce qu'elle a bien fait** : une seule fonction construit le JSON d'erreur, et les tests
vérifient la liste exacte des clés de chaque erreur, pas seulement le code HTTP.

**Ce qu'on a dû corriger, et pourquoi** : rien.

## Étape 3 — Une liste qui ne déborde jamais
**Ce qu'on a demandé à l'IA** : paginer en base, 20 par défaut, plafond 100, et copier la requête SQL
dans le journal.

**Ce qu'elle a bien fait** : ordre déterministe (`created_at DESC, id DESC`) avec un index
composite, et preuve par `EXPLAIN ANALYZE` que PostgreSQL ne lit que la page demandée.

**Ce qu'on a dû corriger, et pourquoi** : en lisant le SQL réellement exécuté, on a vu que
le nombre de lignes par commande (`_count` de Prisma) faisait un `GROUP BY` sur **toute** la table
`order_items` à chaque page. Corrigé par un comptage limité aux commandes de la page. Leçon : la
requête générée par un ORM se vérifie, elle ne se suppose pas.

## Étape 4 — Un paiement qu'on peut rejouer
**Ce qu'on a demandé à l'IA** : l'idempotence avec `Idempotency-Key`, garantie par PostgreSQL et pas
en mémoire, avec les 6 démonstrations du sujet.

**Ce qu'elle a bien fait** : réservation de la clé par `INSERT … ON CONFLICT DO NOTHING`
dans la même transaction que le paiement. Preuves : 20 requêtes simultanées, puis 30 réparties sur 3
instances de l'API, donnent un seul paiement.

**Ce qu'on a dû corriger, et pourquoi** : la réponse mémorisée est stockée en texte et
non en `jsonb`, parce que PostgreSQL réordonne les clés d'un `jsonb` : le 2e envoi n'aurait plus été
identique à l'octet au 1er. *(À vous de décider si vous le présentez comme une correction de votre
part ou comme un choix de l'IA que vous avez compris et validé.)*

## Étape 5 — Un profil sans fuite
**Ce qu'on a demandé à l'IA** : un profil sans e-mail, téléphone ni hash, et la garantie qu'une
colonne ajoutée demain ne fuite pas.

**Ce qu'elle a bien fait** : liste blanche à deux niveaux (`select` Prisma explicite +
DTO), et un test qui ajoute réellement une colonne `iban` en base pour vérifier qu'elle ne sort pas.

**Ce qu'on a dû corriger, et pourquoi** : rien après coup. Ce qu'on a vérifié : le test compare les
valeurs réelles (e-mail, téléphone, hash, nom de famille) au JSON brut, pas seulement les noms de
clés, et il couvre aussi les réponses de commandes, où l'utilisateur est réduit à `{ id, displayName }`.
Limite assumée : le profil est public car l'API n'a pas d'authentification ; à restreindre quand elle
existera.

## Étape 6 — Un compteur à l'entrée
**Ce qu'on a demandé à l'IA** : limiter par IP avec Redis, répondre 429 avec `Retry-After`, et ne pas
toucher la base pour une requête refusée.

**Ce qu'elle a bien fait** : le limiteur est le premier middleware ; la preuve compte les
requêtes SQL (0 pour 50 requêtes bloquées) ; démonstration avec 3 instances de l'API (100 succès au
total sur 210 requêtes).

**Ce qu'on a dû corriger, et pourquoi** :
- Une même machine apparaissait sous deux formes (`::ffff:127.0.0.1` et `127.0.0.1`), comptées comme
  deux clients : adresses normalisées.
- En préparant les captures, on a vu que derrière le proxy de ports de Docker toutes les requêtes
  viennent de la même IP (`172.25.0.1`) : la démo des deux clients se fait avec l'API lancée en
  local, et le cas est expliqué dans le journal de décisions (reverse proxy + `TRUST_PROXY` en prod).

## Étape 7 — Une évolution sans casse
**Ce qu'on a demandé à l'IA** : ajouter les codes promo sans casser la V1 et sans créer de V2.

**Ce qu'elle a bien fait** : elle a capturé la réponse **avant** la modification, ce qui
prouve ensuite qu'aucun champ n'a disparu et que les montants sans promo sont identiques. Total
jamais négatif, garanti aussi par une contrainte `CHECK`.

**Ce qu'on a dû corriger, et pourquoi** : rien après coup, mais un choix qu'on a compris et validé : un
code inconnu, expiré ou inactif refuse la commande (422) au lieu d'être ignoré, sinon le client
paierait plus que prévu sans le savoir (voir le journal de décisions).

## Étape 8 — Le filet de sécurité
**Ce qu'on a demandé à l'IA** : au moins 6 tests lancés par une seule commande, sur une vraie base de
test, et un sabotage volontaire.

**Ce qu'elle a bien fait** : 52 tests. Le script de sabotage restaure le code même en cas
d'interruption et vérifie l'empreinte SHA-256 des fichiers avant et après.

**Ce qu'on a dû corriger, et pourquoi** : le premier sabotage de la pagination cassait la
syntaxe du fichier ; le test devenait rouge pour une mauvaise raison (erreur de compilation, pas
régression détectée). Remplacé par un sabotage purement logique.

---

# Bloc 2 — « Attaquer, puis sécuriser » (partie 2)

> Rédigé à partir de la session de travail avec l'IA, **à relire par le groupe** : gardez ce que vous avez
> vérifié, reformulez avec vos mots. La partie 1 du bloc 2 (`REPONSES-BLOC2.md`) est faite **sans IA** :
> l'IA s'est contentée de recopier nos réponses (mises en commun sur Discord) telles quelles, sans en modifier le contenu.

## Prompt du bloc 2 (étapes 1 à 11)

**Ce qu'on a demandé à l'IA** : « Fais la partie 2, étape par étape, dans des commits différents (pas de
co-auteur Claude), puis une PR pour fusionner la branche dans master. » Le sujet (page `tp.html`) lui a été
donné à lire. Consigne ajoutée : ne pas modifier les scripts de preuves du TP 1, même s'ils échouent
désormais (ils appellent l'API sans jeton).

**Ce qu'elle a bien fait** :
- Une branche `feat/bloc2-securite`, et pour chaque étape plusieurs commits séparés : code, tests, contrat, preuves et décisions. La suite complète passe à chaque étape.
- Pour chaque étape : un script de preuve (`scripts/preuves/bloc2/etape-N.sh`) dont la sortie réelle est rangée dans `preuves/bloc2/`, des tests qui rejouent l'attaque (`tests/security/`) et une section dans le journal de décisions du bloc 2.
- Des protections structurelles plutôt qu'au cas par cas : authentification globale, règle d'accès obligatoire sur chaque route (l'API refuse de démarrer sinon), filtre de propriété dans la requête SQL.
- Elle a relié l'étape 9 du TP 1 (positions des livreurs, faite par Safia) à l'authentification, ce qui corrige la limite connue n° 3 notée dans le journal du TP 1.

**Ce qu'on a dû corriger ou ce qu'elle a dû corriger, et pourquoi** :
- Elle a voulu recharger la base de dev avec `prisma migrate reset` : Prisma l'a bloqué (action destructrice lancée par une IA). À la place, le seed met à jour les comptes de démo et l'attribution des livraisons **sans rien supprimer**.
- Un commit du contrat OpenAPI de l'étape 7 contenait un YAML invalide (un `:` non protégé dans une description). Elle l'a vu en relançant la vérification du contrat et a corrigé ce même commit avant de publier la branche.
- Deux tests du TP 1 qui comptent les requêtes SQL sont devenus instables (Prisma émet ses événements après la réponse). Ils attendent maintenant ces événements avant de mesurer : le test reste exigeant (0 requête SQL pour une requête refusée), il n'est pas affaibli.
- Elle a supposé que Prisma échappait les jokers `%` et `_` de `contains`. Après vérification, ce n'est pas le cas (`?q=%` renvoyait les 20 restaurants), d'où l'ajout d'`escapeLike` et d'un test.
- Étape 9 : le mot de passe de dev `change-me` était dans l'historique. Plutôt que réécrire l'historique, elle a changé le mot de passe de la base locale et retiré toute valeur par défaut.
- Choix à valider par le groupe : champ non prévu **ignoré** (et non plus refusé) sur l'inscription, le profil et la commande ; quantité hors plage en **422** au lieu de 400 ; 404 pour la ressource d'un autre ; 403 pour la route admin.
