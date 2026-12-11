#!/usr/bin/env bash
# Séance de captures guidée.
# Pour chaque capture : le script efface l'écran, lance la commande, puis attend.
#   1. Appuyez sur Impr. écran (capturez la fenêtre du terminal).
#   2. Revenez au terminal et appuyez sur Entrée : la dernière capture de ~/Pictures/Screenshots
#      est copiée dans preuves/<étape>/<nom>.png.
#   Tapez « s » + Entrée pour passer une capture, « r » + Entrée pour relancer la commande.
#
# Usage : scripts/captures-guidees.sh            (toutes les captures)
#         scripts/captures-guidees.sh 4.1        (reprendre à partir de la capture 4.1)
#
# Prérequis : docker compose up -d (postgres, redis, api) et base seedée. Terminal en plein écran.
set -u
cd "$(dirname "$0")/.."
START_AT="${1:-0}"
SHOTS="${SHOTS:-$HOME/Pictures/Screenshots}"
API=http://localhost:3000
R=a0000000-0000-4000-8000-000000000001
U=b0000000-0000-4000-8000-000000000001
export PGPASSWORD="$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)"  # lu dans .env, jamais écrit ici
PSQL="psql -h localhost -p 5440 -U miamzy miamzy"
JSON='Content-Type: application/json'
MARK=$(mktemp)
DEV_PID=""
trap '[[ -n $DEV_PID ]] && kill $DEV_PID 2>/dev/null; rm -f "$MARK"' EXIT

c_title=$'\e[1;36m'; c_cmd=$'\e[1;33m'; c_ok=$'\e[1;32m'; c_warn=$'\e[1;31m'; c_off=$'\e[0m'

# Affiche la commande puis l'exécute.
show() { echo "${c_cmd}\$ $1${c_off}"; eval "$1"; echo; }

# capture ID FICHIER TITRE FONCTION
capture() {
  local id="$1" file="$2" title="$3" fn="$4"
  if [[ "$START_AT" != 0 ]] && [[ "$(printf '%s\n%s\n' "$START_AT" "$id" | sort -V | head -1)" != "$START_AT" ]]; then return; fi
  while true; do
    clear
    echo "${c_title}[$id] preuves/$file — $title${c_off}"; echo
    touch "$MARK"; sleep 1
    $fn
    echo "${c_title}→ Impr. écran (fenêtre du terminal), puis Entrée.  s = passer, r = relancer${c_off}"
    read -r answer
    [[ $answer == s ]] && return
    [[ $answer == r ]] && continue
    local shot; shot=$(find "$SHOTS" -maxdepth 1 -name '*.png' -newer "$MARK" -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2-)
    if [[ -z $shot ]]; then
      echo "${c_warn}Aucune nouvelle capture trouvée dans $SHOTS. Entrée pour réessayer.${c_off}"; read -r; continue
    fi
    cp "$shot" "preuves/$file" && echo "${c_ok}Copiée : preuves/$file${c_off}"; sleep 1
    return
  done
}

new_order() { # crée une commande PENDING et renvoie son id
  curl -s -X POST "$API/api/v1/restaurants/$R/orders" -H "$JSON" -d "{\"userId\":\"$U\",\"items\":[{\"menuItemId\":\"$I1\",\"quantity\":2}]}" | jq -r .id
}

read -r I1 I2 <<< "$($PSQL -Atc "SELECT string_agg(id::text,' ') FROM (SELECT id FROM menu_items WHERE restaurant_id='$R' ORDER BY name LIMIT 2) t")"
docker compose exec -T redis redis-cli FLUSHDB > /dev/null
ORDER=$(new_order); KEY=$(uuidgen)

# ---------- Étape 1 ----------
s11() { show "curl -s -i '$API/api/v1/orders?limit=2' | head -9"; show "curl -s '$API/api/v1/orders' | jq -C '{nbElements: (.data|length), pagination, premiere: .data[0]}'"; }
s12() { local id; id=$($PSQL -Atc "SELECT id FROM orders ORDER BY created_at DESC LIMIT 1"); show "curl -s -i $API/api/v1/orders/$id | head -5"; show "curl -s $API/api/v1/orders/$id | jq -C 'del(.items[2:])'"; }
s13() { show "curl -s -i -X POST $API/api/v1/restaurants/$R/orders -H '$JSON' -d '{\"userId\":\"$U\",\"items\":[{\"menuItemId\":\"$I1\",\"quantity\":2},{\"menuItemId\":\"$I2\",\"quantity\":1}]}'"; }
s14() { ORDER=$(new_order); show "curl -s -i -X POST $API/api/v1/orders/$ORDER/payments -H 'Idempotency-Key: $(uuidgen)' -H '$JSON' -d '{\"method\":\"CARD\"}'"; }
s15() { show "curl -s -i $API/api/v1/users/$U/profile"; }
s16() { show "$PSQL -c \"SELECT (SELECT count(*) FROM restaurants) AS restaurants, (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM orders) AS orders, (SELECT count(*) FROM order_items) AS order_items\""; }
capture 1.1 etape-1/capture-liste.png "GET /api/v1/orders → 200" s11
capture 1.2 etape-1/capture-detail.png "GET /api/v1/orders/{id} → 200" s12
capture 1.3 etape-1/capture-creation.png "Création → 201 + Location" s13
capture 1.4 etape-1/capture-paiement.png "Paiement → 201" s14
capture 1.5 etape-1/capture-profil.png "Profil → 200" s15
capture 1.6 etape-1/capture-base.png "20 restaurants, 5 000+ commandes en base" s16

# ---------- Étape 2 ----------
s22() { show "curl -s -i -X POST $API/api/v1/restaurants/$R/orders -H '$JSON' -d '{\"userId\":\"$U\",\"items\":[]}'"; }
s23() { show "curl -s -i -X POST $API/api/v1/restaurants/$R/orders -H '$JSON' -d '{\"userId\": oops'"; }
capture 2.2 etape-2/capture-panier-vide.png "Panier vide → 422 EMPTY_CART" s22
capture 2.3 etape-2/capture-json-illisible.png "JSON illisible → 400 INVALID_JSON" s23

# ---------- Étape 3 ----------
s32() { show "curl -s '$API/api/v1/orders?page=2' | jq -C '{nbElements: (.data|length), pagination}'"; }
s33() { show "$PSQL -c \"EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 100 OFFSET 100\""; }
capture 3.2 etape-3/capture-page-2.png "Page suivante" s32
capture 3.3 etape-3/capture-explain.png "EXPLAIN : seule la page est lue" s33

# ---------- Étape 4 ----------
s41() {
  ORDER=$(new_order); KEY=$(uuidgen)
  echo "Commande : $ORDER   Clé : $KEY"; echo
  for i in 1 2 3; do
    echo "${c_cmd}\$ curl -s -i -X POST $API/api/v1/orders/$ORDER/payments -H 'Idempotency-Key: $KEY' -d '{\"method\":\"CARD\"}'   # envoi n°$i${c_off}"
    curl -s -i -X POST "$API/api/v1/orders/$ORDER/payments" -H "Idempotency-Key: $KEY" -H "$JSON" -d '{"method":"CARD"}' | tr -d '\r' | grep -iE '^(HTTP|idempotent-replayed)|^\{'
    echo
  done
}
s42() { show "$PSQL -c \"SELECT id, order_id, amount_cents, method, status, created_at FROM payments WHERE order_id = '$ORDER'\""; }
s43() { local o2; o2=$(new_order); show "curl -s -i -X POST $API/api/v1/orders/$o2/payments -H 'Idempotency-Key: $(uuidgen)' -H '$JSON' -d '{\"method\":\"PAYPAL\"}'"; }
s44() { local o3; o3=$(new_order); show "curl -s -i -X POST $API/api/v1/orders/$o3/payments -H '$JSON' -d '{\"method\":\"CARD\"}'"; }
s45() { show "curl -s -i -X POST $API/api/v1/orders/$ORDER/payments -H 'Idempotency-Key: $KEY' -H '$JSON' -d '{\"method\":\"PAYPAL\"}'"; }
capture 4.1 etape-4/capture-trois-envois.png "3 envois, même clé → 3 réponses identiques" s41
capture 4.2 etape-4/capture-table-payments.png "Table payments : une seule ligne" s42
capture 4.3 etape-4/capture-nouvelle-cle.png "Nouvelle clé → nouveau paiement" s43
capture 4.4 etape-4/capture-sans-cle.png "Sans clé → 400" s44
capture 4.5 etape-4/capture-cle-reutilisee.png "Même clé, contenu différent → 409" s45

# ---------- Étape 5 ----------
s51() { show "curl -s $API/api/v1/users/$U/profile | jq -C"; show "$PSQL -c '\\d users'"; }
s52() { show "curl -s $API/api/v1/orders/$ORDER | jq -C '{id, user}'"; }
capture 5.1 etape-5/capture-profil-et-colonnes.png "Profil vs colonnes de la table users" s51
capture 5.2 etape-5/capture-commande-sans-user.png "Utilisateur réduit dans une commande" s52

# ---------- Étape 6 (API lancée hors Docker pour voir les vraies IP) ----------
if [[ "$START_AT" == 0 ]] || [[ "$(printf '%s\n%s\n' "$START_AT" 6.9 | sort -V | head -1)" == "$START_AT" ]]; then
  clear; echo "Étape 6 : arrêt du conteneur api et lancement de l'API en local (npm run dev)…"
  docker compose stop api > /dev/null 2>&1
  npm run dev > /tmp/miamzy-captures-api.log 2>&1 & DEV_PID=$!
  for _ in $(seq 1 60); do curl -sf $API/health > /dev/null && break; sleep 0.5; done
  docker compose exec -T redis redis-cli FLUSHDB > /dev/null
  s61() { show "for i in \$(seq 200); do curl -s -o /dev/null -w '%{http_code}\\n' --interface 127.0.0.1 '$API/api/v1/orders?limit=1'; done | sort | uniq -c"; }
  s62() { show "curl -s -i --interface 127.0.0.1 '$API/api/v1/orders?limit=1'"; }
  s63() { show "curl -s -i --interface 127.0.0.2 '$API/api/v1/orders?limit=1' | head -8"; }
  capture 6.1 etape-6/capture-boucle-200.png "Boucle de 200 requêtes : 100 × 200, 100 × 429" s61
  capture 6.2 etape-6/capture-429.png "Réponse 429 avec Retry-After" s62
  capture 6.3 etape-6/capture-deuxieme-client.png "Client B (autre IP) non bloqué" s63
  kill $DEV_PID 2>/dev/null; wait $DEV_PID 2>/dev/null; DEV_PID=""
  pkill -f 'tsx watch src/server.ts' 2>/dev/null
  docker compose start api > /dev/null 2>&1
  for _ in $(seq 1 60); do curl -sf $API/health > /dev/null && break; sleep 0.5; done
  docker compose exec -T redis redis-cli FLUSHDB > /dev/null
fi

# ---------- Étape 7 ----------
s71() { show "curl -s -X POST $API/api/v1/restaurants/$R/orders -H '$JSON' -d @preuves/etape-7/requete-commande.json | jq -C 'del(.items)'"; }
s72() { show "jq -c '. + {promoCode: \"BIENVENUE10\"}' preuves/etape-7/requete-commande.json | curl -s -X POST $API/api/v1/restaurants/$R/orders -H '$JSON' -d @- | jq -C 'del(.items)'"; }
s73() { show "jq -c '. + {promoCode: \"NOEL2025\"}' preuves/etape-7/requete-commande.json | curl -s -i -X POST $API/api/v1/restaurants/$R/orders -H '$JSON' -d @-"; }
capture 7.1 etape-7/capture-sans-promo.png "Commande SANS code promo" s71
capture 7.2 etape-7/capture-avec-promo.png "La même commande AVEC BIENVENUE10" s72
capture 7.3 etape-7/capture-promo-invalide.png "Code expiré → 422" s73

# ---------- Étape 8 ----------
s81() { show "npm test"; }
s82() { show "scripts/sabotage.sh pagination"; }
capture 8.1 etape-8/capture-tests-verts.png "npm test : tout vert" s81
capture 8.2 etape-8/capture-test-rouge.png "Sabotage : test rouge, restauration, puis vert" s82

clear; echo "${c_ok}Terminé. Captures rangées :${c_off}"; ls preuves/*/capture-*.png
