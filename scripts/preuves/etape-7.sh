#!/usr/bin/env bash
# Preuves étape 7 : la même commande sans puis avec code promo, et comparaison avec la réponse d'avant l'étape 7.
set -u; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 7 — codes promo sans casser l'existant"
URL="$API/api/v1/restaurants/$DEMO_RESTAURANT/orders"
REQ=preuves/etape-7/requete-commande.json
echo "Requête de référence ($REQ) : $(cat $REQ)"; echo

echo "## 1. Même commande SANS code promo (requête V1 inchangée)"
SANS=$(mktemp); AVEC=$(mktemp)
echo "\$ curl -X POST $URL -H 'Content-Type: application/json' -d @$REQ"
curl -s -i -X POST "$URL" -H 'Content-Type: application/json' -d @"$REQ" | tr -d '\r' | tee >(sed -n '/^{/p' > "$SANS") | grep -E '^HTTP'
sleep 0.2; jq 'del(.items)' "$SANS"; echo

echo "## 2. Même commande AVEC le code promo BIENVENUE10 (10 % sur les articles)"
BODY=$(jq -c '. + {promoCode: "BIENVENUE10"}' "$REQ")
echo "\$ curl -X POST $URL -H 'Content-Type: application/json' -d '$BODY'"
curl -s -i -X POST "$URL" -H 'Content-Type: application/json' -d "$BODY" | tr -d '\r' | tee >(sed -n '/^{/p' > "$AVEC") | grep -E '^HTTP'
sleep 0.2; jq 'del(.items)' "$AVEC"; echo

echo "## 3. Comparaison des montants"
jq -rn --slurpfile s "$SANS" --slurpfile a "$AVEC" '
  ["", "sans promo", "avec BIENVENUE10"], ["subtotalCents", $s[0].subtotalCents, $a[0].subtotalCents],
  ["deliveryFeeCents", $s[0].deliveryFeeCents, $a[0].deliveryFeeCents], ["discountCents", $s[0].discountCents, $a[0].discountCents],
  ["totalCents", $s[0].totalCents, $a[0].totalCents] | @tsv' | column -t -s $'\t'
echo

echo "## 4. Rétrocompatibilité : réponse d'AVANT l'étape 7 (preuves/etape-7/avant-commande-sans-promo.txt) vs réponse d'aujourd'hui sans promo"
AVANT=$(mktemp); sed -n '/^{/p' preuves/etape-7/avant-commande-sans-promo.txt > "$AVANT"
echo "Champs V1 supprimés ou renommés : $(jq -rn --slurpfile o "$AVANT" --slurpfile n "$SANS" '($o[0]|keys) - ($n[0]|keys) | if length == 0 then "aucun" else join(", ") end')"
echo "Champs ajoutés                 : $(jq -rn --slurpfile o "$AVANT" --slurpfile n "$SANS" '($n[0]|keys) - ($o[0]|keys) | join(", ")')"
echo "Montants identiques (subtotal, frais, total, lignes) : $(jq -rn --slurpfile o "$AVANT" --slurpfile n "$SANS" '
  def m: {subtotalCents, deliveryFeeCents, totalCents, items: [.items[] | {menuItemId, unitPriceCents, quantity, lineTotalCents}]};
  if ($o[0]|m) == ($n[0]|m) then "OUI" else "NON" end')"
echo

echo "## 5. Codes refusés avec une erreur explicite"
for code in INEXISTANT NOEL2025 SUSPENDU; do
  callf '.error | {code, message, details}' -X POST "$URL" -H 'Content-Type: application/json' -d "$(jq -c ". + {promoCode: \"$code\"}" "$REQ")"
done
echo "## 6. Montant fixe supérieur au panier (GROSLOT = 1 000 €) : le total ne devient jamais négatif"
callf '{subtotalCents, deliveryFeeCents, discountCents, totalCents, promoCode}' -X POST "$URL" -H 'Content-Type: application/json' -d "$(jq -c '. + {promoCode: "groslot"}' "$REQ")"
echo "## 7. Codes promo en base"
sql "SELECT code, discount_type, value, expires_at, is_active FROM promo_codes ORDER BY code"
rm -f "$SANS" "$AVEC" "$AVANT"
