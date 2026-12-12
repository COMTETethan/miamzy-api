#!/usr/bin/env bash
# Preuve (cours chapitre 2, notion 6) : corps lisible mais invalide ⇒ 422 ; requête mal formée ⇒ 400.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Cours ch. 2 — 422 pour une requête lisible mais invalide"
J='Content-Type: application/json'; TC=$(login client1@miamzy.fr)

echo "## 1. Corps JSON au mauvais type (quantité en texte, identifiant qui n'est pas un UUID) : 422"
callf '.error | {code, details}' -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H "Authorization: Bearer $TC" -H "$J" \
  -d '{"items":[{"menuItemId":"pas-un-uuid","quantity":"deux"}]}'
echo "## 2. Corps au mauvais format (téléphone) : 422"
callf '.error | {code, details}' -X PATCH "$API/api/v1/users/me" -H "Authorization: Bearer $TC" -H "$J" -d '{"phone":"<script>"}'
echo "## 3. Valeur hors liste (moyen de paiement) : 422"
O=$($PSQL -Atc "SELECT id FROM orders WHERE user_id = '$DEMO_USER' AND status = 'PENDING' LIMIT 1")
callf '.error | {code, details}' -X POST "$API/api/v1/orders/$O/payments" -H "Authorization: Bearer $TC" -H "$J" \
  -H "Idempotency-Key: $(uuidgen)" -d '{"method":"BITCOIN"}'

echo "## 4. En revanche, une requête MAL FORMÉE reste en 400"
echo "# identifiant d'URL invalide"
callf '.error | {code, details}' "$API/api/v1/orders/123" -H "Authorization: Bearer $TC"
echo "# JSON illisible"
callf '.error | {code}' -X POST "$API/api/v1/restaurants/$DEMO_RESTAURANT/orders" -H "Authorization: Bearer $TC" -H "$J" -d '{"items": ['
