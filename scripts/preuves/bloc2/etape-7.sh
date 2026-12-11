#!/usr/bin/env bash
# Preuves bloc 2, étape 7 : rôle non modifiable, quantité négative (422), prix ignoré, statut inconnu (422).
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 7 — des champs et des valeurs vérifiés"
J='Content-Type: application/json'
TC=$(login client1@miamzy.fr); TL=$(login livreur1@miamzy.fr)
ITEM=$($PSQL -Atc "SELECT id FROM menu_items WHERE restaurant_id='$DEMO_RESTAURANT' AND is_available ORDER BY name LIMIT 1")
PRICE=$($PSQL -Atc "SELECT price_cents FROM menu_items WHERE id='$ITEM'")

echo "## 1. Modifier son profil en envoyant \"role\": \"ADMIN\" : le rôle ne change pas"
callf . -X PATCH "$API/api/v1/users/me" -H "Authorization: Bearer $TC" -H "$J" -d '{"phone":"+33 6 98 76 54 32","role":"ADMIN"}'
sql "SELECT email, role, phone FROM users WHERE email = 'client1@miamzy.fr'"

echo "## 2. Créer une commande avec une quantité négative : 422"
call -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H "Authorization: Bearer $TC" -H "$J" -d "{\"items\":[{\"menuItemId\":\"$ITEM\",\"quantity\":-3}]}"

echo "## 3. Créer une commande en envoyant son propre prix (1 centime) : le prix envoyé est ignoré"
echo "# prix de l'article sur la carte, en base : $PRICE centimes"
callf '{id, items: [.items[] | {name, unitPriceCents, quantity, lineTotalCents}], subtotalCents, deliveryFeeCents, totalCents, status}' \
  -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H "Authorization: Bearer $TC" -H "$J" \
  -d "{\"items\":[{\"menuItemId\":\"$ITEM\",\"quantity\":2,\"unitPriceCents\":1}],\"totalCents\":1,\"status\":\"PAID\"}"
sql "SELECT id, status, subtotal_cents, total_cents FROM orders WHERE user_id = '$DEMO_USER' ORDER BY created_at DESC LIMIT 1"

echo "## 4. Un statut de commande qui n'existe pas : 422"
O=$($PSQL -Atc "SELECT id FROM orders WHERE user_id = '$DEMO_USER' ORDER BY created_at DESC LIMIT 1")
call -X PATCH "$API/api/v1/orders/$O/status" -H "Authorization: Bearer $TL" -H "$J" -d '{"status":"REMBOURSEE"}'
