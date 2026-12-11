#!/usr/bin/env bash
# Preuves bloc 2, étape 10 : jeton partenaire en lecture seule, limité à un restaurant, révocable.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 10 — un jeton partenaire en lecture seule"
J='Content-Type: application/json'
TA=$(login admin@miamzy.fr); TC=$(login client1@miamzy.fr)
OTHER_RESTAURANT=$($PSQL -Atc "SELECT id FROM restaurants WHERE id <> '$DEMO_RESTAURANT' ORDER BY name LIMIT 1")
ITEM=$($PSQL -Atc "SELECT id FROM menu_items WHERE restaurant_id='$DEMO_RESTAURANT' AND is_available ORDER BY name LIMIT 1")
ORDER=$($PSQL -Atc "SELECT id FROM orders WHERE restaurant_id='$DEMO_RESTAURANT' AND status='PENDING' LIMIT 1")

echo "## 0. L'admin émet un jeton limité à la LECTURE des commandes du restaurant $DEMO_RESTAURANT"
RES=$(curl -s -X POST "$API/api/v1/admin/partner-tokens" -H "Authorization: Bearer $TA" -H "$J" \
  -d "{\"partnerName\":\"StatResto\",\"restaurantId\":\"$DEMO_RESTAURANT\",\"ttlDays\":30}")
echo "\$ curl -X POST $API/api/v1/admin/partner-tokens -H 'Authorization: Bearer <jeton admin>' -d '{\"partnerName\":\"StatResto\",\"restaurantId\":\"$DEMO_RESTAURANT\",\"ttlDays\":30}'"
jq '.accessToken |= (.[0:24] + "…")' <<< "$RES"
TP=$(jq -r .accessToken <<< "$RES"); TOKEN_ID=$(jq -r .id <<< "$RES")
echo "# Ce que le jeton dit de lui-même (partie centrale décodée) :"
cut -d. -f2 <<< "$TP" | tr '_-' '/+' | { b=$(cat); while (( ${#b} % 4 )); do b+='='; done; base64 -d <<< "$b"; } | jq -c .
echo

echo "## 1. Avec ce jeton, lire les commandes de CE restaurant : 200 (sans aucune donnée client)"
callf '{pagination, premiere_commande: .data[0]}' "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders?limit=5" -H "Authorization: Bearer $TP"

echo "## 2. Avec ce jeton, créer ou payer une commande : 403"
call -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H "Authorization: Bearer $TP" -H "$J" -d "{\"items\":[{\"menuItemId\":\"$ITEM\",\"quantity\":1}]}"
callf '.error | {code, message}' -X POST "$API/api/v1/orders/$ORDER/payments" -H "Authorization: Bearer $TP" -H "$J" -H "Idempotency-Key: $(uuidgen)" -d '{"method":"CARD"}'

echo "## 3. Avec ce jeton, lire les commandes d'un AUTRE restaurant : 403"
call "$API/api/v1/restaurants/$OTHER_RESTAURANT/orders" -H "Authorization: Bearer $TP"

echo "## 4. Retirer l'accès à CE partenaire sans toucher aux autres"
OTHER_TP=$(curl -s -X POST "$API/api/v1/admin/partner-tokens" -H "Authorization: Bearer $TA" -H "$J" \
  -d "{\"partnerName\":\"CompteurPlus\",\"restaurantId\":\"$DEMO_RESTAURANT\"}" | jq -r .accessToken)
echo "# un second partenaire (CompteurPlus) a aussi un jeton ; l'admin révoque celui de StatResto :"
callf . -X DELETE "$API/api/v1/admin/partner-tokens/$TOKEN_ID" -H "Authorization: Bearer $TA"
echo "# StatResto :"
callf '.error | {code, message}' "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders?limit=1" -H "Authorization: Bearer $TP"
echo "# CompteurPlus, lui, n'est pas touché :"
callf '{pagination}' "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders?limit=1" -H "Authorization: Bearer $OTHER_TP"
sql "SELECT partner_name, scope, restaurant_id, expires_at::date, revoked_at IS NOT NULL AS revoque FROM partner_tokens ORDER BY created_at DESC LIMIT 2"
