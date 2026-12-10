#!/usr/bin/env bash
# Preuves étape 1 : les cinq routes répondent, avec des données venant de PostgreSQL.
set -u; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 1 — les cinq routes"

ITEMS=$($PSQL -Atc "SELECT string_agg(id::text, ' ') FROM (SELECT id FROM menu_items WHERE restaurant_id='$DEMO_RESTAURANT' ORDER BY name LIMIT 2) t")
read -r ITEM1 ITEM2 <<< "$ITEMS"

echo "## 1. Lister les commandes (aperçu : nombre d'éléments, pagination, 1re commande)"
callf '{nbElements: (.data|length), pagination, premiere: .data[0]}' "$API/api/v1/orders"

ORDER=$($PSQL -Atc "SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 1")
echo "## 2. Consulter une commande"
call "$API/api/v1/orders/$ORDER"

echo "## 3. Créer une commande dans un restaurant (prix calculés côté serveur) → 201 + Location"
BODY="{\"userId\":\"$DEMO_USER\",\"items\":[{\"menuItemId\":\"$ITEM1\",\"quantity\":2},{\"menuItemId\":\"$ITEM2\",\"quantity\":1}]}"
NEW=$(curl -s -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H 'Content-Type: application/json' -d "$BODY" -D /dev/stderr 2>/tmp/h.$$ | tee /tmp/b.$$ | jq -r .id)
echo "\$ curl -X POST $API/api/v1/restaurants/$DEMO_RESTAURANT/orders -H 'Content-Type: application/json' -d '$BODY'"
tr -d '\r' < /tmp/h.$$ | grep -viE '^(date|connection|keep-alive|content-length|vary):' | sed '/^$/d'; echo; jq . /tmp/b.$$; rm -f /tmp/h.$$ /tmp/b.$$; echo

echo "## 3bis. La commande créée est bien persistée dans PostgreSQL"
sql "SELECT id, status, subtotal_cents, delivery_fee_cents, total_cents FROM orders WHERE id='$NEW'"
sql "SELECT name, unit_price_cents, quantity, line_total_cents FROM order_items WHERE order_id='$NEW' ORDER BY name"

echo "## 4. Payer la commande créée"
call -X POST "$API/api/v1/orders/$NEW/payments" -H 'Content-Type: application/json' -H "Idempotency-Key: demo-etape1-$NEW" -d '{"method":"CARD"}'
sql "SELECT id, order_id, amount_cents, method, status FROM payments WHERE order_id='$NEW'"

echo "## 5. Consulter le profil d'un utilisateur"
call "$API/api/v1/users/$DEMO_USER/profile"
