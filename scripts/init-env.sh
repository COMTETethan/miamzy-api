#!/usr/bin/env bash
# Crée le fichier .env à partir de .env.example en générant des secrets ALÉATOIRES propres à ce poste.
# Usage : npm run env:init            (refuse d'écraser un .env existant)
# Les secrets ne quittent jamais la machine : ils ne sont ni affichés, ni versionnés.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -f .env ]]; then echo ".env existe déjà : rien n'est modifié (supprimez-le d'abord pour en générer un nouveau)." >&2; exit 1; fi

DB_PASSWORD=$(openssl rand -hex 24)                 # 48 caractères, sans caractère spécial à échapper dans une URL
APP_DB_PASSWORD=$(openssl rand -hex 24)             # compte de l'API (droits minimaux), même format
JWT_SECRET=$(openssl rand -base64 48 | tr -d '\n')  # 64 caractères aléatoires

umask 077  # .env lisible uniquement par son propriétaire
sed -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$DB_PASSWORD|" \
    -e "s|^JWT_SECRET=.*|JWT_SECRET=$JWT_SECRET|" \
    -e "s|^APP_DB_PASSWORD=.*|APP_DB_PASSWORD=$APP_DB_PASSWORD|" \
    -e "s|<APP_DB_PASSWORD>|$APP_DB_PASSWORD|g" \
    -e "s|<POSTGRES_PASSWORD>|$DB_PASSWORD|g" .env.example > .env
echo ".env créé (secrets aléatoires générés localement, droits 600)."
echo "Volume PostgreSQL neuf : le compte de l'API (miamzy_app) est créé au premier démarrage. Volume existant : npm run db:app-role."
