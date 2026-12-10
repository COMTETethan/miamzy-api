#!/usr/bin/env bash
# Preuves étape 3 : pagination réelle en base. Nécessite l'API lancée avec LOG_LEVEL=debug
# et API_LOG pointant vers son fichier de logs (pour récupérer le SQL réellement exécuté).
set -u; : "${API_LOG:?API_LOG doit pointer vers le fichier de logs de l API (LOG_LEVEL=debug)}"; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 3 — pagination des commandes"
F='{nbElements: (.data|length), pagination, premierId: .data[0].id, dernierId: .data[-1].id}'

echo "## 1. Sans paramètre : une seule page (20), pas 5 000 commandes"
callf "$F" "$API/api/v1/orders"
echo "## 2. Page suivante"
callf "$F" "$API/api/v1/orders?page=2"
echo "## 3. Demande de 100 000 éléments → plafonnée à 100"
START=$(wc -l < "$API_LOG")
callf "$F" "$API/api/v1/orders?limit=100000"
sleep 0.3
echo "## 4. SQL réellement envoyé à PostgreSQL par l'appel n°3 (extrait des logs de l'API, LOG_LEVEL=debug)"
tail -n +"$((START + 1))" "$API_LOG" | tr -d '\000' | grep '"sql"' | jq -r '"-- (\(.durationMs) ms)\n\(.sql)\n"'
echo "## 5. Plan d'exécution PostgreSQL de la requête de page (limit=100, page 2) : index utilisé, 100 lignes lues"
sql "EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id, status, subtotal_cents, delivery_fee_cents, total_cents, created_at, restaurant_id, user_id FROM orders ORDER BY created_at DESC, id DESC LIMIT 100 OFFSET 100"
