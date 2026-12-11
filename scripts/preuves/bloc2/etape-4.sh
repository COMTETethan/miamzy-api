#!/usr/bin/env bash
# Preuves bloc 2, étape 4 : deux clients, les mêmes requêtes, chacun ne voit et ne paie que ce qui est à lui.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 4 — chacun ses commandes (client1 et client2, mêmes requêtes)"
J='Content-Type: application/json'
T1=$(login client1@miamzy.fr); T2=$(login client2@miamzy.fr)
U1=$(curl -s "$API/api/v1/users/me" -H "Authorization: Bearer $T1" | jq -r .id)
U2=$(curl -s "$API/api/v1/users/me" -H "Authorization: Bearer $T2" | jq -r .id)
ITEM=$($PSQL -Atc "SELECT id FROM menu_items WHERE restaurant_id='$DEMO_RESTAURANT' AND is_available ORDER BY name LIMIT 1")
# Une commande toute neuve de client2 (PENDING, donc payable) : la cible des tentatives de client1.
O2=$(curl -s "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H "Authorization: Bearer $T2" -H "$J" -d "{\"items\":[{\"menuItemId\":\"$ITEM\",\"quantity\":1}]}" | jq -r .id)
echo "client1 = $U1"; echo "client2 = $U2"; echo "commande de client2 (PENDING) = $O2"; echo

side() { # side TITRE FILTRE CURL_ARGS... : la même requête avec le jeton de client1 puis de client2, côte à côte
  local title="$1" filter="$2"; shift 2
  echo "## $title"
  echo "\$ curl $(quote_args "$@") -H 'Authorization: Bearer <jeton de client1 | client2>'"
  local a b
  a=$(curl -s -o /tmp/.p1 -w 'HTTP %{http_code}' "$@" -H "Authorization: Bearer $T1"; echo; jq "$filter" /tmp/.p1)
  b=$(curl -s -o /tmp/.p2 -w 'HTTP %{http_code}' "$@" -H "Authorization: Bearer $T2"; echo; jq "$filter" /tmp/.p2)
  paste <(echo "── avec le jeton de client1 ──"; echo "$a" | sed '/^$/d') <(echo "── avec le jeton de client2 ──"; echo "$b") | expand -t 62
  echo; echo
}
side "1. Lister « mes » commandes : chacun ne reçoit que les siennes" \
  '{total: .pagination.total, proprietaires: ([.data[].user.id] | unique)}' "$API/api/v1/orders?limit=100"
side "2. Consulter la commande de client2" '.error.code // {id, status, user}' "$API/api/v1/orders/$O2"
side "3. Consulter le profil de client2" '.error.code // {id, firstName}' "$API/api/v1/users/$U2/profile"
echo "## 4. Payer la commande de client2"
for who in 1 2; do
  T=$([[ $who == 1 ]] && echo "$T1" || echo "$T2")
  echo "# avec le jeton de client$who"
  callf '.error.code // {orderId, amountCents, status}' -X POST "$API/api/v1/orders/$O2/payments" -H "Authorization: Bearer $T" -H "$J" -H "Idempotency-Key: $(uuidgen)" -d '{"method":"CARD"}'
done
sql "SELECT o.id, u.email AS proprietaire, o.status, p.amount_cents AS paye FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN payments p ON p.order_id = o.id WHERE o.id = '$O2'"
rm -f /tmp/.p1 /tmp/.p2
