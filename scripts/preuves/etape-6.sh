#!/usr/bin/env bash
# Preuves étape 6 : rate limiting par IP, partagé via Redis.
# Prérequis : API de dev sur le port 3000, TRUST_PROXY=false, RATE_LIMIT_MAX=100, LOG_LEVEL=debug, API_LOG défini.
set -u; : "${API_LOG:?API_LOG doit pointer vers le fichier de logs de l API (LOG_LEVEL=debug)}"; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 6 — rate limiting (100 requêtes / 60 s par IP, compteurs dans Redis)"
REDIS="docker compose exec -T redis redis-cli"
URL="$API/api/v1/orders?limit=1"
$REDIS FLUSHDB > /dev/null

echo "## 1. Boucle de 200 requêtes depuis le client A (IP 127.0.0.1)"
echo "\$ for i in \$(seq 200); do curl -s -o /dev/null -w '%{http_code}\n' --interface 127.0.0.1 '$URL'; done | sort | uniq -c"
for i in $(seq 200); do curl -s -o /dev/null -w '%{http_code}\n' --interface 127.0.0.1 "$URL"; done | sort | uniq -c
echo
echo "## 2. Détail d'une réponse 429 (en-têtes Retry-After + format d'erreur uniforme)"
call --interface 127.0.0.1 "$URL"
echo "## 3. Pendant ce temps, le client B (autre IP : 127.0.0.2) n'est PAS bloqué"
callf '{nbElements: (.data|length), pagination}' --interface 127.0.0.2 "$URL"
echo "## 4. Compteurs dans Redis (une clé par IP, avec expiration)"
for k in $($REDIS --scan --pattern 'ratelimit:*' | tr -d '\r' | sort); do echo "$k → valeur=$($REDIS GET "$k" | tr -d '\r'), expire dans $($REDIS TTL "$k" | tr -d '\r') s"; done
echo
echo "## 5. Une requête refusée ne touche pas PostgreSQL (requêtes SQL comptées dans les logs Prisma de l'API)"
START=$(wc -l < "$API_LOG")
for i in $(seq 50); do curl -s -o /dev/null --interface 127.0.0.1 "$URL"; done; sleep 0.5
echo "50 requêtes bloquées (client A) → requêtes SQL émises : $(tail -n +"$((START + 1))" "$API_LOG" | tr -d '\000' | grep -c '"sql"')"
START=$(wc -l < "$API_LOG")
curl -s -o /dev/null --interface 127.0.0.2 "$URL"; sleep 0.5
echo "1 requête autorisée (client B)  → requêtes SQL émises : $(tail -n +"$((START + 1))" "$API_LOG" | tr -d '\000' | grep -c '"sql"')"
