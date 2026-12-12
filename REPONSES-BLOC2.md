# Études de cas, bloc 2 — Groupe : Groupe 1

**Répartition :** cas 1 / 2 / 3 par Ethan · cas 4 / 8 / 9 par Safia · cas 5 / 6 / 7 par Adrien

> Partie 1 du bloc 2 — réponses rédigées par le groupe, recopiées telles quelles.
> Cas 1 à 3 : réponses aux questions « Votre analyse » du sujet. Cas 5 à 7 : gabarit du sujet.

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

- Le problème :
- Ce que l'attaquant peut faire, concrètement :
- La règle du cours :
- Notre correction :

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

- Le problème :
- Ce que l'attaquant peut faire, concrètement :
- La règle du cours :
- Notre correction :

## Cas 9

- Le problème :
- Ce que l'attaquant peut faire, concrètement :
- La règle du cours :
- Notre correction :
