# Miamzy — frontend de test

Interface web pour **tester toute l'API** du bloc 2 avec les trois rôles, sans curl : commander, payer et
rejouer un paiement, livrer, envoyer sa position, administrer les jetons partenaires, et un **« Labo sécurité »**
qui rejoue les attaques du cours contre la vraie API.

React 19 + TypeScript (strict) + Vite, aucune autre dépendance. CSS écrit à la main.

## Lancer

Prérequis : l'API tourne sur `http://localhost:3000` avec les données de démo (voir le [README principal](../README.md)).

```bash
cd frontend
npm install
npm run dev                      # http://localhost:5173 (rechargement à chaud)
# ou, version construite avec la CSP stricte :
npm run build && npm run preview # http://localhost:4173
```

API ailleurs : `MIAMZY_API=http://autre-hote:3000 npm run dev`.

Comptes de démo (mot de passe `Miamzy-Demo-2026`) : `client1@miamzy.fr`, `client2@miamzy.fr`,
`livreur1@miamzy.fr`, `livreur2@miamzy.fr`, `admin@miamzy.fr`. Les boutons de l'écran de connexion remplissent l'e-mail.

## Ce qu'on peut tester

| Rôle | Onglets |
|------|---------|
| Client | **Commander** (recherche, carte, panier, code promo) · **Mes commandes** (détail, paiement, rejeu idempotent) · **Mon profil** · **Labo sécurité** |
| Livreur | **Mes livraisons** (passer une commande payée à « livrée ») · **Ma position** (envoi, rafale de 25 envois ⇒ 429) · Mon profil · Labo |
| Admin | **Toutes les commandes** (route admin, livrer, annuler) · **Jetons partenaires** (émettre, essayer, révoquer) · Mon profil · Labo |

Le **journal des appels** (à droite) montre chaque requête : méthode, chemin, statut, code d'erreur, durée, et quel
jeton a été utilisé (session, aucun, autre). Il n'affiche jamais un jeton, un mot de passe ni un corps de requête.

Le **Labo sécurité** joue huit attaques et compare le statut obtenu au statut attendu :
- appel sans jeton ;
- rôle ADMIN écrit dans le jeton ;
- jeton `alg: none` ;
- route admin appelée avec son propre jeton ;
- commande d'un autre compte ;
- `role: ADMIN` envoyé dans le profil ;
- injection SQL dans la recherche ;
- force brute (6 essais).

## Sécurité du frontend

- **Jeton en mémoire seulement** : il n'est écrit ni dans `localStorage`, ni dans `sessionStorage`, ni dans un cookie. Un script injecté ne peut pas l'y voler, et il disparaît en rechargeant la page ou en se déconnectant (il faut alors se reconnecter, c'est voulu).
- **Même origine que l'API** : Vite relaie `/api` vers l'API (proxy). L'API n'a pas à ouvrir le CORS, et le navigateur ne parle qu'à une seule origine. Les requêtes partent avec `credentials: 'omit'` (aucun cookie) et `redirect: 'error'`.
- **CSP stricte** sur la version construite : `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`. Aucun script ni style inline : le code n'utilise ni `style={…}`, ni `dangerouslySetInnerHTML`. React échappe tout le texte affiché, données de l'API comprises. En développement, la CSP autorise en plus l'inline et le WebSocket dont le rechargement à chaud a besoin.
- **Autres en-têtes** : `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`.
- **Jeton expiré** : toute réponse 401 sur un appel de session ramène à l'écran de connexion. Le compte à rebours du jeton (15 min) est affiché.
- **L'interface ne décide rien** : elle cache les boutons inutiles pour un rôle, mais c'est l'API qui refuse (le Labo le prouve en appelant les routes interdites). Les montants affichés avant commande sont des estimations ; le total vient de l'API.
- **Mot de passe** : il est effacé du formulaire après l'envoi. Les champs ont l'`autocomplete` adapté pour les gestionnaires de mots de passe.

## Vérification automatique

`node scripts/frontend-smoke.mjs` (depuis la racine, avec l'API et `npm run preview` lancés) joue un parcours complet
dans un navigateur headless avec la CSP stricte :
- client : commande avec code promo, paiement et rejeu, Labo 8/8 ;
- livreur : position, rafale ⇒ 429 ;
- admin : jeton partenaire essayé puis révoqué.

Le script échoue s'il voit une erreur dans la console, violations de CSP comprises. Les captures sont dans [`captures/`](captures/).

![Commander](captures/02-client-commander.png)
![Labo sécurité](captures/04-client-labo-securite.png)
![Jetons partenaires](captures/09-admin-jeton-partenaire.png)
