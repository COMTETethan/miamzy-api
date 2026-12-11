#!/usr/bin/env bash
# Preuves bloc 2, étape 5 : route admin (admin / client / sans jeton) et passage à « livrée ».
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 5 — des routes réservées"
J='Content-Type: application/json'
TA=$(login admin@miamzy.fr); TC=$(login client1@miamzy.fr); TL=$(login livreur1@miamzy.fr)

echo "## 1. La route admin appelée par l'ADMIN : 200, les commandes de tous les clients"
callf '{pagination, clients_differents_sur_la_page: ([.data[].user.id] | unique | length), premiere: .data[0] | {id, user, status}}' \
  "$API/api/v1/admin/orders?limit=100" -H "Authorization: Bearer $TA"
echo "## 2. La même route appelée par un CLIENT : 403"
call "$API/api/v1/admin/orders" -H "Authorization: Bearer $TC"
echo "## 3. La même route SANS jeton : 401"
call "$API/api/v1/admin/orders"

echo "## 4. Passer une commande à « livrée » : le client est refusé, son livreur réussit"
echo "# client1 commande et paie ; la commande est confiée à livreur1 (pas de route d'attribution : faite en base)."
ITEM=$($PSQL -Atc "SELECT id FROM menu_items WHERE restaurant_id='$DEMO_RESTAURANT' AND is_available ORDER BY name LIMIT 1")
O=$(curl -s "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H "Authorization: Bearer $TC" -H "$J" -d "{\"items\":[{\"menuItemId\":\"$ITEM\",\"quantity\":1}]}" | jq -r .id)
curl -s -o /dev/null "$API/api/v1/orders/$O/payments" -H "Authorization: Bearer $TC" -H "$J" -H "Idempotency-Key: $(uuidgen)" -d '{"method":"CARD"}'
$PSQL -qc "UPDATE orders SET courier_id = (SELECT id FROM users WHERE email = 'livreur1@miamzy.fr') WHERE id = '$O'"
sql "SELECT o.id, u.email AS client, c.email AS livreur, o.status FROM orders o JOIN users u ON u.id = o.user_id JOIN users c ON c.id = o.courier_id WHERE o.id = '$O'"
echo "# le CLIENT de la commande essaie de la déclarer livrée"
callf . -X PATCH "$API/api/v1/orders/$O/status" -H "Authorization: Bearer $TC" -H "$J" -d '{"status":"DELIVERED"}'
echo "# son LIVREUR la déclare livrée"
callf '{id, status, user}' -X PATCH "$API/api/v1/orders/$O/status" -H "Authorization: Bearer $TL" -H "$J" -d '{"status":"DELIVERED"}'
sql "SELECT id, status FROM orders WHERE id = '$O'"

echo "## 5. Refus par défaut : la règle d'accès de chaque route, lue dans l'application"
echo "\$ npx tsx scripts/print-policies.ts"
npx tsx scripts/print-policies.ts 2>/dev/null
echo
echo "# Une route ajoutée sans allow(...) empêche l'API de démarrer (test « Refus par défaut » dans tests/security/roles.test.ts)."
