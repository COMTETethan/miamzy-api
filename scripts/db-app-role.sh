#!/usr/bin/env bash
# Crée ou met à jour le compte PostgreSQL de l'API (miamzy_app) dans la base de dev Docker.
# Usage : npm run db:app-role      (sans risque à relancer, par exemple après une migration)
# Le SQL (avec le mot de passe) passe par l'entrée standard de psql, jamais en argument de commande.
set -euo pipefail
cd "$(dirname "$0")/.."
get() { grep -E "^$1=" .env | cut -d= -f2-; }
APP_DB_PASSWORD=$(get APP_DB_PASSWORD) sh scripts/db/render-app-role.sh |
  docker compose exec -T postgres psql -q -v ON_ERROR_STOP=1 -U "$(get POSTGRES_USER)" -d "$(get POSTGRES_DB)"
echo "Compte miamzy_app prêt (lecture/écriture de lignes uniquement) sur la base $(get POSTGRES_DB)."
