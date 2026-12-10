# Études de cas — Groupe : ..............

> Partie 1 — réponses rédigées par le groupe (mise en commun du 20/11/2026), recopiées dans le
> gabarit du sujet. Questions 1 à 3 dans le tableau, questions suivantes sous « Notre correction ».

## Cas 1 — Les routes de l'intranet

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| Les routes sont mal nommé : cela respecte pas le standard REST | Cela impacte la maintenabilité et donc a terme la scalabilité et la sécruité ainsi que le cout de formation d'un dev car il va arriver sur le projet et va pas pouvoir se retrouver face a quelque chsoe de famillier. | Principe REST |

**Notre correction :**

Réécrivez les cinq routes proprement, avec leur méthode HTTP :

```
GET   /students
POST  /students/delete
GET   /notes
POST  /notes
GET   /notes/student
```

La dernière ligne cache un danger particulier. Lequel ?
Il voit ce qui est delete mais mauvaise action et cela pourrait peut être delete la note.

## Cas 2 — La place F7

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| Il y a un problème de concurrence et d'accès atomique aux ressources. | Problème de scalabilité (si plus de personnes, plus de problèmes), problème de sécurité (car informations sensibles peuvent être envoyé au mauvais client). Par exemple deux client essayent de voir leurs informations de leurs comptent et c'est le second qui reçoit les info du premier... | Probablement idempotence |

**Notre correction :**

Réécrivez la réponse complète : le code de statut, l'en-tête, le corps.

```
POST /v1/bookings
{ "movieId": 12, "seat": "F7", "key" : "aoznoafhcnaàh" }

HTTP/1.1 200 OK
Content-Type: application/json

{ "ok": false, "error": "F7", "key" : "aoznoafhcnaàh" }
```

Que voulait dire E42 ? Qui est censé le savoir ?
Probablement un autre qui essaye de réserver le E42 mais c'est déjà pris.

## Cas 3 — La page d'accueil met 9 secondes

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| On ne peut pas voir les produits sur la page d'accueil autres que les 12 originels. | Manque de visibilité donc de ventes donc manques à gagner. Exemple on arrive sur le site, on voit 12 vieux produits, on quitte alors qu'avec des nouveaux on aurait plus engager. | La pagination |

**Notre correction :**

<!-- À REVOIR PAR LE GROUPE : la réponse ci-dessous a été générée avec une IA (indiqué dans la
     réponse d'origine), alors que le sujet impose une partie 1 sans IA. À réécrire à la main
     ou à assumer explicitement avant le rendu. -->

À quoi doit ressembler la requête du front, et la réponse de l'API ? Écrivez les deux.
Flemme (fait avec IA avec le prompt : "Prend ce code 'code du cours' et transforme avec de la pagination pour me donner la requête d'un frontend et une réponse de l'api avec Limit et pagination standard.", pas de followup et by Claude Opus 5.5 effort medium.

Requête :

```js
async function fetchProducts(page = 1, limit = 20) {
  const params = new URLSearchParams({ page, limit });
  const response = await fetch(`/v1/products?${params}`);

  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

// Utilisation
const { data, pagination } = await fetchProducts(2, 10);
console.log(data);                   // les produits de la page 2
console.log(pagination.hasNextPage); // pour activer/désactiver le bouton "Suivant"
```

Réponse :

```json
{
  "data": [
    { "id": 11, "name": "Clavier mécanique", "price": 89.99 },
    { "id": 12, "name": "Souris sans fil", "price": 29.90 },
    { "id": 13, "name": "Écran 27 pouces", "price": 249.00 }
  ],
  "pagination": {
    "page": 2,
    "limit": 10,
    "total": 47,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPrevPage": true
  },
  "links": {
    "self":  "https://api.example.com/v1/products?page=2&limit=10",
    "first": "https://api.example.com/v1/products?page=1&limit=10",
    "last":  "https://api.example.com/v1/products?page=5&limit=10",
    "next":  "https://api.example.com/v1/products?page=3&limit=10",
    "prev":  "https://api.example.com/v1/products?page=1&limit=10"
  }
}
```

Le front demande 500 000 produits d'un coup. Que fait votre API ?
Il dit non car on limite avec un max.

## Cas 4 — Trois dons de 20 €

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| il manque une clé d'indempotante | 69€ de dégat, on ne sait pas qui a fait la donation. | Clé d'indempotante |

**Notre correction :**

L'appli doit créer une clé d'indepotence, la transferer au serveur vérifier si elle existe déjà et si c'est le cas prendre la premier commande et annuler l'autre

Si cela échoue il n'y a pas de problème il répond 201

## Cas 5 — La fiche du conducteur

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| Il y a trop de données dans l'objet qui ne sont pas utile | Problème côté sécurité, les personnes peuvent prendre plus de données que nécessaire, iban, passwordHash | Afficher uniquement le nécessaire |

**Notre correction :**

Classement :

| Visible par tous | Réservé au conducteur | Ne sort jamais de l'API |
|------------------|-----------------------|-------------------------|
| firstname, rating | Firstname, phone, homeaddress, licence | password hash, iban (ne devrait pas etre en clair) |

« Ce n'est pas grave, le front ne les affiche pas » : Le front ne l'affiche pas, mais les calls a l'api si, et c'est des risques pour rien

## Cas 6 — La facture de mars

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| Pas de rate limiting, ddos possible sans savoir qui | Prix : Paiement pour chaque requete ddos<br>Sécurité : Normalement il y a besoin | rate limiting a mettre en place |

**Notre correction :**

Mise en place de rate limitig : par ip par second avec un certains nombre de requêtes a analyser avant

École de 800 élèves derrière une seule IP : Certains auront accès d'autres seront bloqué ou alors mettre en place un système de load balencing pour les envoyé sur un autre serveur

La météo de Lyon change-t-elle toutes les secondes ? Non

## Cas 7 — La mise à jour du 3 mars

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| Cassante ou non ?<br>- currency ajouté : non cassante, l'ancienne appli ignore ce champ.<br>- balance renommé : cassante, l'appli lit un champ qui n'existe plus et le solde s'affiche vide.<br>- iban supprimé : cassante, l'écran RIB est vide.<br>- reason obligatoire : cassante, les virements échouent (erreur 400).<br>- Route /cards ajoutée : non cassante, personne ne l'appelle encore. | soldes vides, virements bloqués, 4 000 appels (environ 20 à 30 k€ de support) et perte de confiance. | une API est un contrat. On reste compatible avec les anciennes versions : ajouter, oui ; retirer, renommer ou exiger, seulement dans une nouvelle version. |

**Notre correction :**

Plan :

- v1 : on ajoute currency, /cards et availableBalance (en gardant balance), et reason reste facultatif.
- v2 : on supprime balance et iban, et reason devient obligatoire.
- Ancienne v1 : elle est maintenue mais dépréciée, puis arrêtée à une date annoncée.

Ligne 2 : on renvoie les deux champs, balance et availableBalance, avec la même valeur.

## Cas 8 — La conversation

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| il n'y avait pas de contrat écrit entre le front et le back, seulement un « en gros ». | un coût. Le prix s'affiche 100 fois trop cher (2490 € au lieu de 24,90 €), les dates sont cassées et il y a trois semaines de travail à refaire. | contract-first : on écrit le contrat de l'API avant de coder. |

**Notre correction :**

Document : une spécification OpenAPI de GET /orders/{id}, avec les noms exacts des champs, leurs types, leurs unités (centimes, devise), le format de date (ISO 8601 UTC), un exemple JSON et les erreurs possibles.

Malentendus :

- « En gros » : approximatif pour Tom, définitif pour Sarah.
- Noms des champs : price/date attendus, amount_cents/created reçus.
- Unité du prix : euros attendus, centimes reçus.
- Format de date : date lisible attendue, timestamp Unix reçu.
- Devise jamais précisée.
- Changement annoncé à Karim au lieu de Sarah.

## Cas 9 — Le test qui dit toujours oui

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| Le test ne vérifie pas si une remise à déjà était appliquer sur le panier, donc elle applique la remise 2 fois.<br>Le test vérifie seulement que la route répond 200. Il ne contrôle jamais le total, donc il ne peut pas voir que la remise est appliquée deux fois. | On peut perdre de l'argent, si une remise est appliqué sur un panier plusieurs fois le client ne paie pas la vrai valeur de son panier. Il paie 40,50 € au lieu de 45 €, soit 4,50 € perdus par panier de 50 € (10 % du chiffre attendu).<br>**Exemple chiffré :** à 500 commandes par jour, ça fait 2 250 € perdus par jour. Sur les deux mois où le test est resté vert, ça fait environ **135 000 €**. | - Un test doit vérifier le résultat métier, pas seulement que ça ne plante pas. Un 200 veut dire « pas d'erreur », pas « bon résultat ».<br>- Un test qui ne peut pas échouer ne sert à rien. Il faut l'avoir vu rouge au moins une fois (red → green).<br>- Principe du AAA |

**Notre correction :**

Réécrivez ce test pour qu'il attrape le bug :

```js
test('le panier applique la remise de 10 % une seule fois', async () => {
  // Arrange : panier connu, créé par le test (ne pas dépendre du panier 7 existant)
  const cart = await createCart({ items: [{ sku: 'TSHIRT', price: 5000, qty: 1 }] }); // 50,00 €
  // Act
  const res = await api.post(`/v1/carts/${cart.id}/checkout`, { promoCode: 'BIENVENUE10' });
  // Assert : le statut ET les montants
  expect(res.status).toBe(200);
  expect(res.body.subtotal).toBe(5000);
  expect(res.body.discount).toBe(500);
  expect(res.body.total).toBe(4500); // 45,00 € — avec le bug : 4050 → rouge
});
```

Citez deux autres cas qu'il faudrait tester sur cette route :

- Appliquer le même code deux fois (double-clic, deuxième appel) : le total doit rester 45 €, ou l'API doit renvoyer une erreur (409 ou 422). C'est le cas le plus proche du bug réel.
- Code invalide ou expiré : on attend une 4xx, et le total doit rester à 50 €, sans remise.

## Cas 10 — Sept lignes, combien de problèmes ?

| Où est le problème ? | Quel dégât ? (prix, sécurité, scalabilité) | Quel principe du cours ? |
|----------------------|---------------------------------------------|--------------------------|
| Pas d'authentification ni de contrôle d'accès. N'importe qui peut lire les commandes de n'importe qui en changeant ?id= (faille IDOR).<br>L'objet user est renvoyé en entier, hash du mot de passe, email, téléphone, champs internes… | Voir le classement ci-dessous. | Voir le classement ci-dessous. |

**Notre correction :**

Que se passe-t-il si l'identifiant demandé n'existe pas ? Suivez le code ligne par ligne.

- findById(req.query.id) ne lève pas d'erreur il renvoie null et pareil pour id est absent (undefined)
- user.id lève TypeError: Cannot read properties of null (reading 'id')
- On a une unhandled rejection: le client ne reçoit aucune réponse et attend jusqu'au timeout / l'erreur est interceptée et le client reçoit une 500
- On aurait du mettre plutot une 404 propre, et la deuxième requête ne doit jamais être exécutée.

Classez vos problèmes du plus grave au moins grave, et défendez votre classement.

1. Pas d'authentification ni de contrôle d'accès. C'est le plus grave, parce que des données sortent, n'importe qui peut récupérer les commandes de tous les clients. On a une fuite massive, un problème RGPD.
2. L'objet user renvoyé en entier. Ça aggrave la faille du dessus: on ne fuit plus seulement des commandes, mais aussi des emails, des téléphones et des hash de mots de passe. Il est classé après, parce qu'il faut d'abord la faille au dessus pour atteindre les données des autres. Sans elle, l'utilisateur ne voit que ses propres champs internes.
3. Le plantage quand l'id n'existe pas. N'importe qui peut provoquer une erreur avec un faux id. Le client ne reçoit pas de réponse ou reçoit une 500, et le serveur peut même s'arrêter. C'est moins grave que les deux premiers, parce qu'aucune donnée ne sort et que le service redémarre, mais c'est très facile à exploiter.

Réécrivez la route entière :

```js
app.get('/getUserOrders', requireAuth, async (req, res, next) => {
  try {
    const id = req.query.id;

    // on lit que ses propres commandes
    if (req.auth.userId !== id && !req.auth.isAdmin) {
      return res.status(404).json({ error: 'USER_NOT_FOUND' }); // 404 pour ne pas révéler l'existence
    }

    // Que les champs qu'on veut
    const user = await db.users.findById(id).select('id firstName lastName');

    // si erreur on renvoie une 404 propre
    if (!user) {
      return res.status(404).json({ error: 'USER_NOT_FOUND' });
    }

    const orders = await db.orders.find({ userId: user.id });
    res.status(200).json({ user, orders });
  } catch (err) {
    next(err); // 500 générique au lieu d'un timeout ou d'un crash
  }
});
```
