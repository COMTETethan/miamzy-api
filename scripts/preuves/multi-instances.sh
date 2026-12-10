#!/usr/bin/env bash
# Preuve : 3 instances de l'API (ports 3000, 3001, 3002) partagent le même PostgreSQL et le même Redis.
#  - rate limiting : le compteur d'une IP est global, pas par instance ;
#  - idempotence : 30 requêtes simultanées réparties sur les 3 instances ⇒ un seul paiement.
# Prérequis : API de dev déjà lancée sur 3000 (RATE_LIMIT_MAX=100, TRUST_PROXY=false).
set -u; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Trois instances de l'API derrière le même PostgreSQL + Redis"
REDIS="docker compose exec -T redis redis-cli"

PIDS=()
for port in 3001 3002; do PORT=$port LOG_LEVEL=warn node --import tsx src/server.ts > /dev/null 2>&1 & PIDS+=($!); done
for port in 3001 3002; do for _ in $(seq 1 40); do curl -sf "localhost:$port/health" > /dev/null && break; sleep 0.25; done; done
trap 'kill "${PIDS[@]}" 2>/dev/null' EXIT
$REDIS FLUSHDB > /dev/null
echo "Instances actives : $(for p in 3000 3001 3002; do curl -sf "localhost:$p/health" > /dev/null && printf '%s ' "$p"; done)"; echo

echo "## A. Rate limiting : 210 requêtes du MÊME client (127.0.0.3), réparties à tour de rôle sur les 3 instances"
echo "   (avec un compteur local par instance, on aurait 3 × 70 = 210 succès ; avec Redis, la limite de 100 est globale)"
for i in $(seq 0 209); do
  port=$((3000 + i % 3))
  printf '%s %s\n' "$port" "$(curl -s -o /dev/null -w '%{http_code}' --interface 127.0.0.3 "localhost:$port/api/v1/orders?limit=1")"
done | sort | uniq -c | awk '{printf "   instance :%s → HTTP %s × %s\n", $2, $3, $1}'
echo "   Compteur Redis partagé : $($REDIS GET ratelimit:ip:127.0.0.3 | tr -d '\r')"
echo

echo "## B. Idempotence : 30 requêtes de paiement SIMULTANÉES, même clé, réparties sur les 3 instances"
$REDIS FLUSHDB > /dev/null
ITEM=$($PSQL -Atc "SELECT id FROM menu_items WHERE restaurant_id='$DEMO_RESTAURANT' ORDER BY name LIMIT 1")
ORDER=$(curl -s -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$DEMO_USER\",\"items\":[{\"menuItemId\":\"$ITEM\",\"quantity\":1}]}" | jq -r .id)
KEY=$(cat /proc/sys/kernel/random/uuid)
echo "   commande $ORDER, clé $KEY"
OUT=$(mktemp -d)
seq 0 29 | xargs -P 30 -I{} sh -c "curl -s -o $OUT/{}.body -w '%{http_code}' -X POST localhost:\$((3000 + {} % 3))/api/v1/orders/$ORDER/payments -H 'Idempotency-Key: $KEY' -H 'Content-Type: application/json' -d '{\"method\":\"CARD\"}' > $OUT/{}.code"
echo "   Codes HTTP reçus : $(for f in "$OUT"/*.code; do cat "$f"; echo; done | sort | uniq -c | awk '{printf "%s × %s ", $2, $1}')"
echo "   Corps distincts reçus (sha256 → nombre) :"
sha256sum "$OUT"/*.body | awk '{print $1}' | sort | uniq -c | awk '{printf "     %s → %s réponses\n", $2, $1}'
echo "   Corps : $(cat "$OUT/0.body")"
rm -rf "$OUT"
sql "SELECT count(*) AS paiements_en_base FROM payments WHERE order_id = '$ORDER'"
