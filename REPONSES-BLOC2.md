# Études de cas, bloc 2 — Groupe : Groupe 1

**Répartition :** cas 1 / 2 / 3 par Ethan · cas 4 / 8 / 9 par Safia · cas 5 / 6 / 7 par Adrien

> Partie 1 du bloc 2 — réponses rédigées par le groupe, recopiées telles quelles.
> Cas 1 à 4 et 8 : réponses aux questions « Votre analyse » du sujet. Cas 5 à 7 : gabarit du sujet.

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

## Cas 4 — Le partenaire nutrition

**À combien d'adhérents NutriApp a-t-elle accès ? À combien devrait-elle avoir accès ?**

Avec cette clé, NutriApp peut voir les 12 000 adhérents. La clé ne dit pas de quels adhérents elle a le droit de parler : la route répond pour n'importe quel memberId. Comme les numéros se suivent (88, 89, 90…), il suffit de faire une boucle pour récupérer toute la base. La clé ouvre toutes les portes.

Elle devrait avoir accès seulement aux 300 adhérents qui utilisent NutriApp et qui sont d'accord, soit 2,5 % de la base. Et elle ne devrait recevoir que ce qui lui sert : pour suivre l'alimentation, les blessures (injuries) n'ont rien à faire là.

Il manque trois limites à cette clé :

- qui : quels adhérents ;
- quoi : quelles données, et en lecture seulement ;
- combien de temps : là, elle ne s'arrête jamais.

**Qui a donné son accord ? Est-ce un problème au regard du RGPD ?**

Personne a donné son accord. Les 11 700 adhérents qui n'utilisent pas NutriApp n'ont rien demandé. Les 300 autres ont accepté d'utiliser une appli, mais pas forcément que la salle lui donne leurs données de santé. La salle a décidé toute seule, pour aller vite.

Oui, c'est un gros problème pour le RGPD :

- le poids, le rythme cardiaque et les blessures sont des données de santé. Elles sont très protégées (art. 9) et il faut un accord clair de la personne pour s'en servir ;
- on n'a pas respecté le principe du « juste nécessaire » : trop de gens et trop de données ;
- on a détourné le but de départ : les adhérents ont donné ces infos à la salle pour le sport, pas pour qu'une autre société s'en serve ;
- la sécurité est trop faible : une clé fixe, sans limite, qui n'expire jamais ;
- il faudrait un contrat avec NutriApp qui dit qui est responsable de quoi. Donner une clé n'est pas un contrat.

**NutriApp se fait pirater et sa clé fuit. Que faut-il faire, et quelles conséquences pour les 300 utilisateurs ?**

Ce qu'il faut faire, dans l'ordre :

1. Couper la clé tout de suite. Avec une clé fixe, il faut la changer partout, et NutriApp ne marche plus du tout. Avec un jeton qu'on peut annuler, comme celui de notre étape 10 (DELETE /admin/partner-tokens/{id}), on coupe seulement ce jeton, dès la requête suivante.
2. Regarder les journaux pour voir quels adhérents ont été lus avec cette clé. Comme elle ouvre tout, on doit partir du principe que les 12 000 sont touchés.
3. Prévenir la CNIL dans les 72 heures (art. 33) et les personnes concernées (art. 34), puisque ce sont des données de santé.
4. Donner un nouveau jeton, limité cette fois, et revoir le fonctionnement.

Les conséquences :

- Avec la clé actuelle, les 12 000 adhérents sont touchés, même ceux qui n'ont jamais entendu parler de NutriApp. Et une donnée de santé, on ne peut pas la changer comme un mot de passe : on ne change pas son poids ni ses blessures. Il y a des risques de discrimination (assurance, travail), de harcèlement ou d'arnaques ciblées.
- Avec le bon fonctionnement, la fuite ne touche que les 300 utilisateurs, seulement sur les données qu'ils ont autorisées, en lecture, et jusqu'à ce qu'on coupe l'accès. On sait exactement qui est concerné.

**Le fonctionnement qu'il aurait fallu : qui clique où, et que reçoit NutriApp ?**

Il aurait fallu faire comme le bouton « Se connecter avec Google » (OAuth 2) : c'est l'adhérent qui donne son accord, et NutriApp reçoit un jeton limité.

| # | Qui | Où | Ce qui se passe |
|---|-----|----|-----------------|
| 1 | L'adhérent (n° 88) | Dans NutriApp | Clique sur « Connecter ma salle de sport ». |
| 2 | NutriApp | | Envoie l'adhérent sur la page d'autorisation de la salle, en précisant ce qu'elle veut (poids, rythme cardiaque). |
| 3 | L'adhérent | Site de la salle | Se connecte chez la salle (NutriApp ne voit jamais son mot de passe). |
| 4 | L'adhérent | Écran d'accord | Lit « NutriApp demande à lire votre poids et votre rythme cardiaque » et clique sur « Autoriser » (ou « Refuser »). |
| 5 | L'API de la salle | | Note l'accord (qui, quoi, quand) et donne à NutriApp un code à usage unique. |
| 6 | NutriApp | Entre serveurs | Échange ce code contre un jeton d'accès qui dure peu de temps. |
| 7 | NutriApp | GET /v1/members/me/health-data avec Authorization: Bearer <jeton> | Reçoit seulement { "weight": 71.5, "heartRate": 64 }, et uniquement pour l'adhérent 88. |
| 8 | NutriApp | Essai sur 89, 90… | Reçoit une erreur 403 : le jeton ne marche que pour le 88. |
| 9 | L'adhérent | « Applications connectées » | Clique sur « Retirer l'accès » : le jeton est annulé et refusé dès l'appel suivant. |

NutriApp reçoit donc un jeton qui dit pour qui (l'adhérent 88), pour quoi (poids et rythme cardiaque, en lecture) et pour combien de temps. C'est le même principe que notre jeton partenaire de l'étape 10 : un droit précis, une ligne en base qu'on vérifie à chaque appel, et une annulation immédiate. La différence, c'est que dans notre projet le jeton est créé par un administrateur. L'écran d'accord du client (étape 12, en bonus) n'est pas fait.

Au final, NutriApp n'a accès qu'aux 300 adhérents qui ont cliqué sur « Autoriser », et chacun peut reprendre son accord quand il veut.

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

## Cas 8 — « C'est bon, je l'ai retirée »

**La clé est-elle encore accessible ? Comment ?**

Oui. Retirer la ligne dans un nouveau commit ne l'efface pas : Git garde tout l'historique, et le dépôt est public. Le commit 7be0d13 est toujours là avec le fichier d'origine, et tout le monde peut le lire :

- avec git show 7be0d13:config.js ;
- avec git log -p, qui montre la ligne supprimée ;
- avec git checkout 7be0d13, pour revenir à cet état du dépôt ;
- directement sur GitHub, en ouvrant ce commit dans l'onglet Commits.

En plus, des robots passent leur temps à fouiller les dépôts publics pour trouver des clés, et ils en trouvent en quelques minutes. Des gens ont peut-être déjà cloné ou copié le dépôt, et même en réécrivant l'historique, on ne peut pas récupérer ces copies.

**Il y a un second problème dans ce fichier, indépendant de Git. Lequel ?**

*(à compléter)*

**Quelle est la première chose à faire, avant même de toucher au dépôt ?**

*(à compléter)*

**Comment l'équipe aurait-elle dû ranger ces deux valeurs ?**

*(à compléter)*

## Cas 9

- Le problème :
- Ce que l'attaquant peut faire, concrètement :
- La règle du cours :
- Notre correction :
