#!/usr/bin/env bash
# Preuves bloc 2, étape 3 : un jeton modifié, non signé ou signé avec une autre clé est refusé (401).
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 3 — un jeton qu'on ne peut pas modifier"

b64url() { base64 -w0 | tr '+/' '-_' | tr -d '='; }
b64url_decode() { local b; b=$(tr '_-' '/+'); while (( ${#b} % 4 )); do b+='='; done; base64 -d <<< "$b"; }
hs256() { printf '%s' "$1" | openssl dgst -sha256 -hmac "$2" -binary | b64url; }

TOKEN=$(login client1@miamzy.fr)
IFS=. read -r H P S <<< "$TOKEN"
URL="$API/api/v1/orders?limit=1"
echo "## 0. Jeton authentique d'un CLIENT : accepté"
echo "en-tête : $(b64url_decode <<< "$H")"
echo "contenu : $(b64url_decode <<< "$P")"
callf '{pagination}' "$URL" -H "Authorization: Bearer $TOKEN"

echo "## 1. Rôle modifié à la main (CLIENT → ADMIN), signature d'origine conservée : 401"
P_ADMIN=$(b64url_decode <<< "$P" | sed 's/"role":"CLIENT"/"role":"ADMIN"/' | b64url)
echo "contenu falsifié : $(b64url_decode <<< "$P_ADMIN")"
callf .error "$URL" -H "Authorization: Bearer $H.$P_ADMIN.$S"

echo "## 2. Jeton sans signature (\"alg\": \"none\", troisième partie vide) : 401"
H_NONE=$(printf '{"alg":"none","typ":"JWT"}' | b64url)
echo "en-tête falsifié : $(b64url_decode <<< "$H_NONE")"
callf .error "$URL" -H "Authorization: Bearer $H_NONE.$P_ADMIN."

echo "## 3. Jeton signé avec une AUTRE clé (même algorithme HS256, rôle ADMIN) : 401"
OTHER_KEY=$(openssl rand -base64 48)
echo "clé de l'attaquant : $OTHER_KEY"
callf .error "$URL" -H "Authorization: Bearer $H.$P_ADMIN.$(hs256 "$H.$P_ADMIN" "$OTHER_KEY")"

echo "## 4. Le code VÉRIFIE le jeton (signature + algorithme imposé), il ne se contente pas de le lire"
echo "\$ grep -rn \"verify(\\|decode(\" src/"
grep -rn "verify(\|decode(" src/ | grep -v "verifyPassword\|argon2"
echo
echo "\$ sed -n '/export async function verifyAccessToken/,/^}/p' src/shared/auth/tokens.ts"
sed -n '/export async function verifyAccessToken/,/^}/p' src/shared/auth/tokens.ts
