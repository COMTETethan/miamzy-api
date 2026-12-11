#!/bin/sh
# Écrit sur la sortie standard le SQL de scripts/db/app-role.sql avec le mot de passe de l'API (variable APP_DB_PASSWORD).
# Le mot de passe doit être alphanumérique (c'est ce que génère npm run env:init) : impossible d'injecter du SQL par lui.
set -eu
dir=$(dirname "$0")
printf '%s' "${APP_DB_PASSWORD:-}" | grep -Eq '^[A-Za-z0-9]{24,}$' || {
  echo "APP_DB_PASSWORD doit faire au moins 24 caractères alphanumériques (npm run env:init)" >&2; exit 1; }
sed "s/__APP_DB_PASSWORD__/$APP_DB_PASSWORD/" "$dir/app-role.sql"
