#!/usr/bin/env bash
# Preuves étape 2 : des erreurs différentes, toutes au même format.
set -u; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 2 — erreurs au format unique"
URL="$API/api/v1/restaurants/$DEMO_RESTAURANT/orders"

echo "## 1. Commande inexistante → 404"
call "$API/api/v1/orders/00000000-0000-4000-8000-000000000000"
echo "## 2. Panier vide → 422 avec un message explicite"
call -X POST "$URL" -H 'Content-Type: application/json' -d "{\"userId\":\"$DEMO_USER\",\"items\":[]}"
echo "## 3. JSON illisible → 400 (jamais 500)"
call -X POST "$URL" -H 'Content-Type: application/json' -d '{"userId": "abc", items: ['
echo "## 4. (bonus) Champs invalides → 400 avec détail par champ"
call -X POST "$URL" -H 'Content-Type: application/json' -d '{"userId":"pas-un-uuid","items":[{"menuItemId":"x","quantity":0}]}'
echo "## 5. (bonus) Route inexistante → 404 au même format"
call "$API/api/v1/commandes"
echo "## 6. (bonus) Mauvais Content-Type → 415"
call -X POST "$URL" -H 'Content-Type: text/plain' -d 'bonjour'
echo "## Vérification : toutes les réponses ci-dessus ont exactement les clés error.{code,message,details,timestamp,path}"
for args in "$API/api/v1/orders/00000000-0000-4000-8000-000000000000" "-X POST $URL -H Content-Type:application/json -d {\"userId\":\"$DEMO_USER\",\"items\":[]}" "-X POST $URL -H Content-Type:application/json -d {oops" "$API/api/v1/commandes"; do
  # shellcheck disable=SC2086
  curl -s $args | jq -c '[(keys), (.error|keys)]'
done
