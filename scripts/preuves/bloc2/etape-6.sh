#!/usr/bin/env bash
# Preuves bloc 2, étape 6 : 5 échecs sur un compte ⇒ 429 + Retry-After, même avec le bon mot de passe ; journaux sans mot de passe.
# Prérequis : API lancée avec scripts/dev-restart.sh (journaux dans $API_LOG).
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
API_LOG="${API_LOG:-/tmp/miamzy-api.log}"
header "Bloc 2, étape 6 — une connexion qu'on ne peut pas forcer"
J='Content-Type: application/json'
REDIS="docker compose exec -T redis redis-cli"
# Point de départ propre : aucun échec enregistré (compteurs Redis de l'étape 6).
$REDIS --scan --pattern 'login:fail:*' | xargs -r $REDIS del > /dev/null
LOG_START=$(wc -l < "$API_LOG")
TENTATIVE='essai-de-mot-de-passe-123'

echo "## 1. La série de 6 appels sur le compte client2@miamzy.fr"
for i in 1 2 3 4 5; do
  echo "# appel $i : mauvais mot de passe"
  callf '.error | {code, message}' -X POST "$API/api/v1/auth/login" -H "$J" -d "{\"email\":\"client2@miamzy.fr\",\"password\":\"$TENTATIVE-$i\"}"
done
echo "# appel 6 : le BON mot de passe, pendant le blocage"
call -X POST "$API/api/v1/auth/login" -H "$J" -d "{\"email\":\"client2@miamzy.fr\",\"password\":\"$DEMO_PASSWORD\"}"

echo "## 2. Le blocage vise le compte : un autre compte depuis la même machine se connecte"
callf '{tokenType, expiresIn}' -X POST "$API/api/v1/auth/login" -H "$J" -d "{\"email\":\"client1@miamzy.fr\",\"password\":\"$DEMO_PASSWORD\"}"

echo "## 3. Compteurs dans Redis (l'e-mail n'y est pas en clair : empreinte SHA-256)"
for key in $($REDIS --scan --pattern 'login:fail:*'); do
  echo "$key = $($REDIS get "$key") échecs, expire dans $($REDIS ttl "$key") s"
done
echo

echo "## 4. Journaux du serveur pendant la série : les échecs sont notés, sans le mot de passe tenté"
echo "\$ tail -n +$((LOG_START + 1)) $API_LOG | grep -iE 'connexion|bloqué'"
tail -n +$((LOG_START + 1)) "$API_LOG" | grep -iE 'connexion|bloqué'
echo
echo "\$ grep -c '$TENTATIVE\\|$DEMO_PASSWORD' $API_LOG   # le mot de passe tenté, ou le vrai, apparaît-il ?"
grep -c "$TENTATIVE\|$DEMO_PASSWORD" "$API_LOG"

# Nettoyage : on débloque client2 pour les autres démonstrations.
$REDIS --scan --pattern 'login:fail:*' | xargs -r $REDIS del > /dev/null
