#!/usr/bin/env bash
# Preuves étape 4 : paiement idempotent.
set -u; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 4 — paiement idempotent"

new_order() {
  local items; items=$($PSQL -Atc "SELECT id FROM menu_items WHERE restaurant_id='$DEMO_RESTAURANT' ORDER BY name LIMIT 1")
  curl -s -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H 'Content-Type: application/json' \
    -d "{\"userId\":\"$DEMO_USER\",\"items\":[{\"menuItemId\":\"$items\",\"quantity\":3}]}" | jq -r .id
}
ORDER=$(new_order); KEY=$(cat /proc/sys/kernel/random/uuid)
echo "Commande PENDING créée pour la démo : $ORDER"
echo "Clé d'idempotence : $KEY"; echo

for i in 1 2 3; do
  echo "## Envoi n°$i — même commande, même corps, même clé"
  echo "\$ curl -X POST $API/api/v1/orders/$ORDER/payments -H 'Idempotency-Key: $KEY' -H 'Content-Type: application/json' -d '{\"method\":\"CARD\"}'"
  curl -s -D /dev/stdout -o "/tmp/pay$i.$$" -X POST "$API/api/v1/orders/$ORDER/payments" -H "Idempotency-Key: $KEY" -H 'Content-Type: application/json' -d '{"method":"CARD"}' \
    | tr -d '\r' | grep -iE '^(HTTP|idempotent-replayed)'
  cat "/tmp/pay$i.$$"; echo; echo
done
echo "## Comparaison des trois corps de réponse (octet par octet)"
echo "\$ sha256sum reponse1 reponse2 reponse3"
sha256sum /tmp/pay1.$$ /tmp/pay2.$$ /tmp/pay3.$$ | awk '{print $1"  reponse"NR}'
cmp -s /tmp/pay1.$$ /tmp/pay2.$$ && cmp -s /tmp/pay1.$$ /tmp/pay3.$$ && echo "=> Les trois réponses sont IDENTIQUES." || echo "=> DIFFÉRENCE détectée !"
rm -f /tmp/pay?.$$; echo

echo "## Contenu de la table payments pour cette commande : un seul paiement"
sql "SELECT id, order_id, amount_cents, method, status, created_at FROM payments WHERE order_id='$ORDER'"
echo "## Clé enregistrée durablement en base"
sql "SELECT user_id, scope, key, left(request_hash, 16) || '…' AS request_hash, response_status, created_at, expires_at FROM idempotency_keys WHERE key='$KEY'"

ORDER2=$(new_order); KEY2=$(cat /proc/sys/kernel/random/uuid)
echo "## Nouvelle clé sur une autre commande ($ORDER2) → nouvelle opération, nouveau paiement"
call -X POST "$API/api/v1/orders/$ORDER2/payments" -H "Idempotency-Key: $KEY2" -H 'Content-Type: application/json' -d '{"method":"PAYPAL"}'
echo "## Nouvelle clé sur la commande déjà payée → nouvelle opération, refusée par la règle métier"
call -X POST "$API/api/v1/orders/$ORDER/payments" -H "Idempotency-Key: $(cat /proc/sys/kernel/random/uuid)" -H 'Content-Type: application/json' -d '{"method":"CARD"}'
echo "## Sans clé → 400"
call -X POST "$API/api/v1/orders/$ORDER2/payments" -H 'Content-Type: application/json' -d '{"method":"CARD"}'
echo "## Même clé, contenu différent (PAYPAL au lieu de CARD) → 409"
call -X POST "$API/api/v1/orders/$ORDER/payments" -H "Idempotency-Key: $KEY" -H 'Content-Type: application/json' -d '{"method":"PAYPAL"}'

ORDER3=$(new_order); KEY3=$(cat /proc/sys/kernel/random/uuid)
echo "## Concurrence : 20 requêtes SIMULTANÉES (20 processus curl en parallèle) avec la même clé sur $ORDER3"
echo "\$ seq 20 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code} ' -X POST .../orders/$ORDER3/payments -H 'Idempotency-Key: $KEY3' ..."
seq 20 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' -X POST "$API/api/v1/orders/$ORDER3/payments" -H "Idempotency-Key: $KEY3" -H 'Content-Type: application/json' -d '{"method":"CARD"}' | sort | uniq -c
sql "SELECT count(*) AS paiements_pour_la_commande FROM payments WHERE order_id='$ORDER3'"
