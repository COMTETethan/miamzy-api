#!/usr/bin/env bash
# Preuves étape 9 (bonus) : position des livreurs et rate limiting PAR LIVREUR.
# Démo : deux livreurs simulés depuis la MÊME adresse IP. Léa fonctionne normalement (1 envoi / 5 s),
# le téléphone de Karim bugue et envoie 50 positions par seconde.
# Prérequis : API de dev sur le port 3000, base seedée (livreurs d0000000-…-0001 et -0002), Redis.
set -u; cd "$(dirname "$0")/../.."; source scripts/preuves/lib.sh
header "Étape 9 — position des livreurs (limite par livreur : 20 requêtes / 60 s)"
REDIS="docker compose exec -T redis redis-cli"
LEA=d0000000-0000-4000-8000-000000000001
KARIM=d0000000-0000-4000-8000-000000000002
$REDIS FLUSHDB > /dev/null
put() { curl -s -o /dev/null -w '%{http_code}\n' -X PUT "$API/api/v1/couriers/$1/position" -H 'Content-Type: application/json' -d "{\"latitude\":45.764,\"longitude\":4.8357,\"accuracyMeters\":8}"; }

echo "## 1. Léa envoie sa position, un client la lit"
call -X PUT "$API/api/v1/couriers/$LEA/position" -H 'Content-Type: application/json' -d '{"latitude":45.764,"longitude":4.8357,"accuracyMeters":8}'
call "$API/api/v1/couriers/$LEA/position"

echo "## 2. Le téléphone de Karim bugue : 50 positions en 1 seconde (même IP que Léa)"
echo "\$ for i in \$(seq 50); do curl -s -o /dev/null -w '%{http_code}\n' -X PUT …/couriers/\$KARIM/position …; done | sort | uniq -c"
for i in $(seq 50); do put $KARIM; done | sort | uniq -c
echo
echo "## 3. Détail d'un refus de Karim (429 + Retry-After + format d'erreur uniforme)"
call -X PUT "$API/api/v1/couriers/$KARIM/position" -H 'Content-Type: application/json' -d '{"latitude":45.764,"longitude":4.8357}'

echo "## 4. Pendant ce temps, Léa (même IP) n'est PAS ralentie : 3 envois espacés → 3 × 200"
for i in 1 2 3; do put $LEA; sleep 1; done | sort | uniq -c
echo
echo "## 5. Les clients peuvent toujours lire (le spam n'a pas consommé le quota général de l'IP)"
callf '{courierId, latitude, longitude, updatedAt}' "$API/api/v1/couriers/$LEA/position"

echo "## 6. Compteurs Redis : un compteur par livreur, indépendants"
for k in $($REDIS --scan --pattern 'ratelimit:courier*' | tr -d '\r' | sort); do echo "$k → valeur=$($REDIS GET "$k" | tr -d '\r'), expire dans $($REDIS TTL "$k" | tr -d '\r') s"; done
echo
echo "## 7. Une seule ligne par livreur en base (la position est remplacée, jamais accumulée)"
sql "SELECT courier_id, latitude, longitude, updated_at FROM courier_positions ORDER BY courier_id"
