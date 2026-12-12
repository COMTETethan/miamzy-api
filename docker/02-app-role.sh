#!/bin/sh
# Initialisation d'un volume PostgreSQL NEUF : crée le compte de l'API (miamzy_app) avec le minimum de droits.
# Les tables n'existent pas encore : les « default privileges » leur donneront les droits à leur création (migrations).
set -eu
sh /miamzy/render-app-role.sh | psql -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"
