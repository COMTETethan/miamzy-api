#!/usr/bin/env bash
# Preuves étape 5 : la base contient les données sensibles, l'API ne les renvoie jamais.
set -u; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 5 — profil sans fuite"

echo "## 1. Colonnes de la table users en base"
sql "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' ORDER BY ordinal_position"
echo "## 2. Les données sensibles existent bien en base (hash tronqué pour la preuve)"
sql "SELECT id, first_name, last_name, email, phone, left(password_hash, 30) || '…' AS password_hash FROM users WHERE id = '$DEMO_USER'"
echo "## 3. Réponse de l'API pour ce même utilisateur"
call "$API/api/v1/users/$DEMO_USER/profile"
echo "## 4. Recherche des valeurs sensibles dans les réponses de TOUTES les routes de lecture"
EMAIL=$($PSQL -Atc "SELECT email FROM users WHERE id='$DEMO_USER'")
PHONE=$($PSQL -Atc "SELECT phone FROM users WHERE id='$DEMO_USER'")
ORDER=$($PSQL -Atc "SELECT id FROM orders WHERE user_id='$DEMO_USER' ORDER BY created_at DESC LIMIT 1")
for path in "/api/v1/users/$DEMO_USER/profile" "/api/v1/orders/$ORDER" "/api/v1/orders?limit=100"; do
  BODY=$(curl -s "$API$path")
  printf '%-70s email:%s  téléphone:%s  clé "email|phone|password":%s\n' "$path" \
    "$(grep -cF "$EMAIL" <<< "$BODY")" "$(grep -cF "$PHONE" <<< "$BODY")" "$(grep -ciE '"(email|phone|password[a-z_]*)"' <<< "$BODY")"
done
echo "(0 partout = aucune fuite)"; echo
echo "## 5. L'utilisateur dans une commande : référence minimale uniquement"
callf '{id, user}' "$API/api/v1/orders/$ORDER"
