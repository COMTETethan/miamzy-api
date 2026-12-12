# Études de cas, bloc 2 — Groupe : Groupe 1

**Répartition :** cas 1 / 2 / 3 par Ethan · cas 4 / 8 / 9 par Safia · cas 5 / 6 / 7 par Adrien

> Partie 1 du bloc 2 — réponses rédigées par le groupe, recopiées telles quelles.
> Cas 1 à 4, 8 et 9 : réponses aux questions « Votre analyse » du sujet. Cas 5 à 7 : gabarit du sujet.

## Cas 1

**Que reçoit Léa si elle appelle /v1/bulletins/2088 ?**
Elle reçoit le bulletin avec l'id 2088.

**Qu'est-ce que cette route vérifie ? Qu'est-ce qu'elle ne vérifie pas ?**
Elle vérifie que le bulletin existe mais elle vérifie pas qu'un user a accès.

**Combien de temps faut-il pour récupérer les bulletins de toute l'école ?**
Je connais pas la taille de l'école mais 30min ? 1h ? 1 jour max ?

**Écrivez la correction. Quel code renvoyez-vous quand le bulletin n'est pas le sien, et pourquoi celui-là ?**
Je crois code 403 Forbidden pour dire pas le sien, interdit d'accéder.

```js
app.get('/v1/bulletins/:id', verifierJeton, async (req, res) => {
  const bulletin = await db.bulletins.findById(req.params.id);
  if (!bulletin) return res.status(404).end();
  if (bulletin.owner != verifierJeton.user) return res.status(403).end();
  res.json(bulletin);
});
```

## Cas 2

**Que s'est-il passé cette nuit ? Donnez le nom de l'attaque.**
Du brute force pur et dur, quelqu'un a essayé une email a vu mot de passe incorrect et une autre a vu email incorrect donc il a compris que le premier compte existait.

**Il y a deux problèmes dans cette route. Le second est dans les messages d'erreur : lequel ?**
Les messages d'erreurs donne trop d'informations a un attaquant (compte avec cet email qui existe).

**Qu'est-ce qu'un attaquant apprend en comparant les deux réponses ?**
Que le compte existe.

**Proposez trois protections, et la réponse HTTP exacte que renvoie la route une fois protégée.**
On renvoie un message uniforme, connection a échoué, on met un ban sur l'ip ou une désactivation temporaire du compte après x attempt, on met du MFA
Code de retour 401

## Cas 3

**Que fait exactement cette fonction avec le jeton ? Que ne fait-elle pas ?**
Elle sépare le contenue et le role par rapport aux espaces et '.' puis renvoie directement, elle ne vérifie pas la signature du token ni le contenue.

**Un membre veut devenir coach. Décrivez précisément ce qu'il fait, étape par étape.**
il envoie userId.coach en tant que token, très simple.

**Regardez le contenu du jeton : quelle information manque ? Quel est le risque si un jeton est volé ?**
Il manque l'expiration donc si le token est volé c'est un token utilisable a vie.

**Que doit faire la fonction à la place ? Décrivez les vérifications, dans l'ordre.**
On vérifie la signature du token, on vérifie que le user existe, on vérifie l'expiration du token, on vérifie que le role du token est existe, on vérifie que le role du token c'est le role que le serveur a attribué a l'utilisateur

## Cas 4

**À combien d'adhérents NutriApp a-t-elle accès ? À combien devrait-elle avoir accès ?**
Elle a accès aux 12 000 adhérents: la clé marche pour n'importe quel memberId. Elle devrait avoir accès qu'aux 300 adhérents qui utilisent NutriApp et qui sont d'accord, pas aux 12 000.

**Qui a donné son accord ? Est-ce un problème au regard du RGPD ?**
Personne n'a donné son accord, c'est la salle qui a décidé sans l'accord des autres. Oui, c'est un problème parce que le poids, le rythme cardiaque et les blessures c'est des données de santé, donc il faut l'accord de chaque personne. C'est un problème pour le RGPD parce qu'on donne plus de données que nécessaire. Les adhérents ont donné leurs données pour le sport, pas pour qu'une autre entreprise s'en serve pour autre chose.

**NutriApp se fait pirater et sa clé fuit. Que faut-il faire, et quelles conséquences pour les 300 utilisateurs ?**
Il faut couper la clé tout de suite et en donner une nouvelle à NutriApp. On peut aussi regarder les journaux pour voir quelles données ont été lues. Les conséquences sont que avec cette clé, ce sont les 12 000 adhérents qui sont touchés, pas seulement les 300. Et des données de santé, on ne peut pas les changer comme un mot de passe, donc le risque reste.

**Décrivez le fonctionnement qu'il aurait fallu : qui clique où, et que reçoit NutriApp ?**
Il aurait fallu que:

1. L'adhérent clique sur un bouton comme "Connecter ma salle" dans NutriApp.
2. Il arrive sur une page de la salle, se connecte, et il voit un message qui le prévient "NutriApp demande à lire votre poids et votre rythme cardiaque" puis il donne son accord en cliquant sur un bouton "Autoriser".
3. NutriApp reçoit un jeton qui marche seulement pour cet adhérent, seulement pour ces données, et pour une durée limitée.
4. Si NutriApp essaie de lire un autre adhérent, elle reçoit une erreur 403.
5. L'adhérent doit pouvoir retirer son accord quand il veut et le jeton ne marche plus.

Comme ça, NutriApp n'a accès qu'aux 300 adhérents qui ont cliqué sur "Autoriser".

## Cas 5

- Le problème : N'importe quel personne connecté peut exporté les clients dans la route du back et en front le bouton s'affiche normalement uniquement dans le front sauf qu'il ne faut pas faire confiance au front
- Ce que l'attaquant peut faire, concrètement : Une personne connecté peut appeler la route sans être admin
- La règle du cours : il faut vérifier qui est la personne qui exécute la route et si elle possède les droits ainsi qu'une vérification du token signé
- Notre correction :

```js
function verifierAdmin(req, res, next) {
    if (!req.user?.isAdmin) {
      return res.status(403).json({ error: 'Accès réservé aux administrateurs' });
    }
    next();
  }

  app.get('/v1/admin/export-clients', verifierJeton, verifierAdmin, async (req, res) => {
    res.json(await db.clients.findAll());
  });
```

## Cas 6

- Le problème : Il n'y a pas de vérification de la personne connecté (age), et le typage est mauvais pour le token et non signé
- Ce que l'attaquant peut faire, concrètement : il peut modifier la requête pour mettre le prix souhaité
- La règle du cours : La requête doit être vérifié et bien typé et les valeurs renseigné doivent être vérifié dans le back notamment l'âge
- Notre correction :

```js
const TARIFS = ['plein', 'jeune', 'senior'];

  app.post('/v1/billets', verifierJeton, async (req, res) => {
    const { trajet, tarif } = req.body;
    if (!TARIFS.includes(tarif)) return res.status(400).end();

    const billet = await db.billets.insert({
      trajet,
      tarif,
      prix: await calculerPrix(trajet, tarif),
      valide: false,
      userId: req.user.id,
    });
    res.status(201).json(billet);
  });
```

## Cas 7

- Le problème : Requête non clean / non préparé
- Ce que l'attaquant peut faire, concrètement : il peut faire des injections sql
- La règle du cours : il faut faire des requêtes préparés et nettoyé
- Notre correction :

```js
app.get('/v1/livres', async (req, res) => {
    const q = String(req.query.q ?? '');
    res.json(await db.query('SELECT * FROM livres WHERE titre LIKE ?', [`%${q}%`]));
  });
```

## Cas 8

**La clé est-elle encore accessible ? Comment ?**
Oui elle est encore accessible parce que Git garde tout l'historique, donc la clé est toujours dans l'ancien commit. On peut la voir avec `git show 7be0d13:config.js` ou `git log -p`. Comme le dépôt est public n'importe qui peut le faire et des robots cherchent justement des clés dans les dépôts publics.

**Il y a un second problème dans ce fichier, indépendant de Git. Lequel ?**
Le mot de passe admin123 est beaucoup trop facile à deviner. Et en plus les secrets ont l'air d'être écrits directement dans le code.

**Quelle est la première chose à faire, avant même de toucher au dépôt ?**
- Désactiver la clé d'API et en créer une nouvelle.
- Changer aussi le mot de passe de la base.
- Et nettoyer l'historique Git.

**Comment l'équipe aurait-elle dû ranger ces deux valeurs ?**
- Dans des variables d'environnement, avec un fichier .env qu'on met dans le .gitignore. Ce qui permet d'écrire seulement process.env.MAIL_API_KEY et process.env.DB_PASSWORD dans le code.
- On met dans Git un .env.example avec les noms des variables mais sans les valeurs.
- Le mot de passe doit être long et aléatoire, pas admin123.

## Cas 9

**Listez chaque faille : la ligne concernée, la règle du cours, et ce qu'un attaquant peut faire**

L1:
- pas de règle d'accès: il n'y a ni connexion obligatoire ni rôle.
- Règle: refus par défaut.
- N'importe qui peut appeler la route.

L2:
- jwt.decode on lit le jeton mais on ne vérifie pas sa signature.
- Règle: authentifier.
- Un attaquant peut fabriquer un faux jeton.

L6:
- req.body.id l'id vient de la requête et pas du jeton.
- Règle: l'identité vient du jeton.
- Un attaquant peut modifier le profil de n'importe qui.

L5-L6:
- la concaténation: c'est une injection SQL.
- Règle: requêtes paramétrées.
- Un attaquant peut tout lire, modifier ou supprimer, par exemple avec 1 OR 1=1.

L8:
- `JWT_SECRET` dans les logs
- Règle: protéger les secrets.
- Quelqu'un qui lit les logs peut fabriquer de vrais jetons administrateur.

L9:
- SELECT *: on renvoie tout, y compris le hash du mot de passe.
- Règle: afficher seulement le nécessaire.

Les deux défauts du bloc 1:
- L1: un verbe dans l'URL, pas de version et un POST au lieu d'un PATCH. On aurait dû avoir PATCH /api/v1/users/me.
- L9: le SELECT * qui renvoie trop de données.

**Laquelle est la plus grave, selon vous ?**
Le plus grave pour moi c'est l'injection SQL, parce qu'elle donne accès à toute la base. Même avec une bonne authentification, un utilisateur normal peut s'en servir.

**Réécrivez la route**

```
ROUTE PATCH /api/v1/users/me

utilisateur = vérifier le jeton (signature + expiration)
si le jeton est absent ou faux -> répondre 401

si utilisateur.rôle n'est pas CLIENT, COURIER ou ADMIN -> répondre 403

corps = lire le JSON de la requête
si le JSON est illisible -> répondre 400

champs autorisés = prénom, nom, téléphone (rien d'autre : pas de rôle, pas d'email, pas d'id)
si une valeur est interdite (vide, trop longue...) -> répondre 422

modifier la table users avec : prénom, nom et téléphone reçus (copiés un par un)
là où : id = utilisateur.id (l'id vient du jeton, pas de la requête)
en utilisant une requête paramétrée (jamais de texte collé dans le SQL)

renvoyer : id, prénom, nom, email, téléphone, rôle (jamais le mot de passe)
répondre 200
```

**Quelles consignes auriez-vous données à une IA pour qu'elle ne produise pas ce code ?**
- Vérifier la signature du jeton, ne jamais utiliser jwt.decode.
- Prendre l'identité de l'utilisateur dans le jeton, jamais dans le corps de la requête.
- Accepter seulement une liste précise de champs, et recopier les champs un par un.
- Utiliser uniquement des requêtes paramétrées, jamais de SQL collé avec du texte.
- Choisir les colonnes renvoyées : pas de SELECT *, jamais le mot de passe.
- Ne mettre aucun secret dans le code ni dans les logs.
- Respecter REST : pas de verbe dans l'URL, une version, le bon verbe HTTP.
- Gérer les erreurs proprement (400, 401, 403, 422) et écrire des tests d'attaque.
