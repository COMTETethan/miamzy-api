#!/usr/bin/env bash
# Preuves bloc 2, étape 2 : connexion, jeton signé de 15 min, 401 sans jeton, 401 avec un jeton expiré.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 2 — une connexion qui rend un jeton"
J='Content-Type: application/json'

echo "## 1. Bons identifiants : 200 et un jeton signé"
call -X POST "$API/api/v1/auth/login" -H "$J" -d "{\"email\":\"client1@miamzy.fr\",\"password\":\"$DEMO_PASSWORD\"}"
TOKEN=$(login client1@miamzy.fr)
echo "## 2. Contenu du jeton (partie centrale décodée) : identifiant, rôle, dates — exp − iat = 900 s = 15 min"
echo "\$ cut -d. -f2 <<< \"\$TOKEN\" | base64 -d | jq"
cut -d. -f2 <<< "$TOKEN" | tr '_-' '/+' | { b=$(cat); while (( ${#b} % 4 )); do b+='='; done; base64 -d <<< "$b"; } | jq '. + {"exp - iat (s)": (.exp - .iat)}'
echo

echo "## 3. Mauvais identifiants : 401, MÊME message que le compte existe ou non"
callf .error.message -X POST "$API/api/v1/auth/login" -H "$J" -d '{"email":"client1@miamzy.fr","password":"mauvais-mot-de-passe"}'
callf .error.message -X POST "$API/api/v1/auth/login" -H "$J" -d '{"email":"personne@miamzy.fr","password":"mauvais-mot-de-passe"}'

echo "## 4. Toutes les routes du TP 1 sans jeton : 401"
ORDER=$($PSQL -Atc "SELECT id FROM orders WHERE user_id='$DEMO_USER' LIMIT 1")
for req in "GET /api/v1/orders" "GET /api/v1/orders/$ORDER" "POST /api/v1/restaurants/$DEMO_RESTAURANT/orders" \
           "POST /api/v1/orders/$ORDER/payments" "GET /api/v1/users/$DEMO_USER/profile"; do
  set -- $req
  printf '%-6s %-75s → %s\n' "$1" "$2" "$(curl -s -o /dev/null -w '%{http_code}' -X "$1" "$API$2" -H "$J" -d '{}')"
done
echo
call "$API/api/v1/orders"
echo "## 5. Les mêmes routes AVEC le jeton : elles répondent (ex. la liste des commandes)"
callf '{pagination}' "$API/api/v1/orders?limit=1" -H "Authorization: Bearer $TOKEN"

echo "## 6. Jeton expiré : 401 TOKEN_EXPIRED"
echo "# Une 2e instance de l'API est lancée avec une durée de vie de 3 s (JWT_TTL_SECONDS=3, port 3001)."
PORT=3001 JWT_TTL_SECONDS=3 node --import tsx src/server.ts > /dev/null 2>&1 & PID=$!
for _ in $(seq 1 40); do curl -sf localhost:3001/health > /dev/null && break; sleep 0.25; done
SHORT=$(API=http://localhost:3001 login client1@miamzy.fr)
echo "\$ curl http://localhost:3001/api/v1/orders?limit=1 -H 'Authorization: Bearer <jeton de 3 s>'   (tout de suite)"
curl -s -o /dev/null -w 'HTTP %{http_code}\n' "http://localhost:3001/api/v1/orders?limit=1" -H "Authorization: Bearer $SHORT"
echo "\$ sleep 4"; sleep 4
callf . "http://localhost:3001/api/v1/orders?limit=1" -H "Authorization: Bearer $SHORT"
kill $PID
