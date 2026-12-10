# Journal de prompts — Groupe : ..............

> IA utilisée : Claude (Claude Code), pour la partie 2 uniquement (la partie 1 se fait sans IA).
> Le groupe a décidé, l'IA a exécuté. Les passages marqués **[à valider]** sont des propositions
> rédigées à partir de la session de travail : relisez-les, gardez ce qui correspond à ce que vous
> avez réellement vérifié et reformulez avec vos mots. Vous devez pouvoir expliquer chaque ligne livrée.

## Prompt initial (toutes étapes)

**Ce qu'on a demandé à l'IA** : le prompt rédigé par Adrien (`message.txt`, dossier parent), qui
reprend les étapes 0 à 8 du TP avec la stack imposée (TypeScript, Hono, PostgreSQL, Prisma, Zod,
Vitest, Docker Compose). Il oblige à vérifier chaque étape avant la suivante, à n'inventer aucune
preuve et à tenir à jour le contrat et les journaux. Consigne ajoutée : tout faire dans `TP1/`.

**Ce qu'elle a bien fait [à valider]** : elle a suivi l'ordre des étapes, écrit le contrat avant le
code, et produit pour chaque étape des scripts qui régénèrent les preuves (sorties réelles de curl,
psql et Vitest) au lieu de résultats rédigés à la main.

**Ce qu'on a dû corriger, et pourquoi [à valider]** :
- Elle n'avait pas commité le projet : on a demandé un historique Git avec plusieurs commits par
  étape, sans mention de l'IA comme co-auteur, parce que le sujet exige que le contrat soit commité
  avant le code et que l'historique montre la progression.
- Elle a rédigé les preuves sous forme de fichiers texte : on prend nous-mêmes les captures d'écran
  demandées par le sujet (liste dans `preuves/CAPTURES.md`).
- On a refusé qu'elle rédige `REPONSES.md` (partie 1), parce que le sujet impose de faire les études
  de cas sans IA.

## Étape 0 — Choisir et décrire
**Ce qu'on a demandé à l'IA** : choisir la stack, définir les ressources, les routes, les réponses et
les erreurs, écrire `docs/openapi.yaml` et la première ligne du journal de décisions, avant tout code.

**Ce qu'elle a bien fait [à valider]** : des URL sans verbe sous `/api/v1`, des montants en centimes
entiers suffixés `Cents`, des dates ISO 8601 UTC, un format d'erreur unique, et la distinction
400 / 422 / 409 justifiée dans le journal.

**Ce qu'on a dû corriger, et pourquoi [à valider]** : elle avait choisi la dernière version de Prisma
publiée sur npm ; on a gardé Prisma 6.19, parce que la 8 n'est qu'une préversion et que la 7 impose
des *driver adapters* qu'on ne saurait pas justifier pour 5 routes. *(À reformuler si ce n'est pas
votre ressenti : c'est l'IA qui a fait ce choix, à vous de dire si vous l'assumez.)*

## Étape 1 — Les cinq routes qui marchent
**Ce qu'on a demandé à l'IA** : implémenter les 5 routes, un seed de 20 restaurants et 5 000
commandes qui ne crée pas de doublon, et le Docker Compose.

**Ce qu'elle a bien fait [à valider]** : prix calculés côté serveur, vérification que l'article
appartient au restaurant, prix copiés dans les lignes de commande, contraintes `CHECK` en base. Le
seed est reproductible (graine fixe) et la 2e exécution n'insère rien.

**Ce qu'on a dû corriger, et pourquoi [à valider]** :
- Le chemin vers `docs/openapi.yaml` ne fonctionnait pas une fois l'API compilée dans l'image Docker
  (Swagger cassé) : corrigé en chemin relatif à la racine du projet. Ce n'est apparu qu'en lançant
  l'image, d'où l'intérêt de tester le conteneur et pas seulement `npm run dev`.
- Les ports par défaut (5432, 6379) étaient déjà pris sur la machine : PostgreSQL est publié sur 5440
  et Redis sur 6390.

## Étape 2 — Des erreurs qui disent la vérité
**Ce qu'on a demandé à l'IA** : un seul format d'erreur, un gestionnaire global, et les trois cas
404 / panier vide / JSON illisible.

**Ce qu'elle a bien fait [à valider]** : une seule fonction construit le JSON d'erreur, et les tests
vérifient la liste exacte des clés de chaque erreur, pas seulement le code HTTP.

**Ce qu'on a dû corriger, et pourquoi [à valider]** : *à compléter, ou « rien » si vous n'avez rien
corrigé ; dans ce cas, dites quelle vérification vous avez faite (ex. : envoi d'un JSON cassé à la
main dans Bruno).*

## Étape 3 — Une liste qui ne déborde jamais
**Ce qu'on a demandé à l'IA** : paginer en base, 20 par défaut, plafond 100, et copier la requête SQL
dans le journal.

**Ce qu'elle a bien fait [à valider]** : ordre déterministe (`created_at DESC, id DESC`) avec un index
composite, et preuve par `EXPLAIN ANALYZE` que PostgreSQL ne lit que la page demandée.

**Ce qu'on a dû corriger, et pourquoi [à valider]** : en lisant le SQL réellement exécuté, on a vu que
le nombre de lignes par commande (`_count` de Prisma) faisait un `GROUP BY` sur **toute** la table
`order_items` à chaque page. Corrigé par un comptage limité aux commandes de la page. Leçon : la
requête générée par un ORM se vérifie, elle ne se suppose pas.

## Étape 4 — Un paiement qu'on peut rejouer
**Ce qu'on a demandé à l'IA** : l'idempotence avec `Idempotency-Key`, garantie par PostgreSQL et pas
en mémoire, avec les 6 démonstrations du sujet.

**Ce qu'elle a bien fait [à valider]** : réservation de la clé par `INSERT … ON CONFLICT DO NOTHING`
dans la même transaction que le paiement. Preuves : 20 requêtes simultanées, puis 30 réparties sur 3
instances de l'API, donnent un seul paiement.

**Ce qu'on a dû corriger, et pourquoi [à valider]** : la réponse mémorisée est stockée en texte et
non en `jsonb`, parce que PostgreSQL réordonne les clés d'un `jsonb` : le 2e envoi n'aurait plus été
identique à l'octet au 1er. *(À vous de décider si vous le présentez comme une correction de votre
part ou comme un choix de l'IA que vous avez compris et validé.)*

## Étape 5 — Un profil sans fuite
**Ce qu'on a demandé à l'IA** : un profil sans e-mail, téléphone ni hash, et la garantie qu'une
colonne ajoutée demain ne fuite pas.

**Ce qu'elle a bien fait [à valider]** : liste blanche à deux niveaux (`select` Prisma explicite +
DTO), et un test qui ajoute réellement une colonne `iban` en base pour vérifier qu'elle ne sort pas.

**Ce qu'on a dû corriger, et pourquoi [à valider]** : *à compléter.*

## Étape 6 — Un compteur à l'entrée
**Ce qu'on a demandé à l'IA** : limiter par IP avec Redis, répondre 429 avec `Retry-After`, et ne pas
toucher la base pour une requête refusée.

**Ce qu'elle a bien fait [à valider]** : le limiteur est le premier middleware ; la preuve compte les
requêtes SQL (0 pour 50 requêtes bloquées) ; démonstration avec 3 instances de l'API (100 succès au
total sur 210 requêtes).

**Ce qu'on a dû corriger, et pourquoi [à valider]** :
- Une même machine apparaissait sous deux formes (`::ffff:127.0.0.1` et `127.0.0.1`), comptées comme
  deux clients : adresses normalisées.
- En préparant les captures, on a vu que derrière le proxy de ports de Docker toutes les requêtes
  viennent de la même IP (`172.25.0.1`) : la démo des deux clients se fait avec l'API lancée en
  local, et le cas est expliqué dans le journal de décisions (reverse proxy + `TRUST_PROXY` en prod).

## Étape 7 — Une évolution sans casse
**Ce qu'on a demandé à l'IA** : ajouter les codes promo sans casser la V1 et sans créer de V2.

**Ce qu'elle a bien fait [à valider]** : elle a capturé la réponse **avant** la modification, ce qui
prouve ensuite qu'aucun champ n'a disparu et que les montants sans promo sont identiques. Total
jamais négatif, garanti aussi par une contrainte `CHECK`.

**Ce qu'on a dû corriger, et pourquoi [à valider]** : *à compléter (par exemple : choix de refuser un
code invalide en 422 plutôt que de l'ignorer, si c'est vous qui l'avez tranché).*

## Étape 8 — Le filet de sécurité
**Ce qu'on a demandé à l'IA** : au moins 6 tests lancés par une seule commande, sur une vraie base de
test, et un sabotage volontaire.

**Ce qu'elle a bien fait [à valider]** : 52 tests. Le script de sabotage restaure le code même en cas
d'interruption et vérifie l'empreinte SHA-256 des fichiers avant et après.

**Ce qu'on a dû corriger, et pourquoi [à valider]** : le premier sabotage de la pagination cassait la
syntaxe du fichier ; le test devenait rouge pour une mauvaise raison (erreur de compilation, pas
régression détectée). Remplacé par un sabotage purement logique.
