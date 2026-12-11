# Fonctions communes aux preuves du bloc 2 (réutilise celles du TP 1 : header, call, callf, sql).
source scripts/preuves/lib.sh
# Le mot de passe PostgreSQL vient du fichier .env local (jamais écrit dans le dépôt).
if [[ -f .env ]]; then PGPASSWORD=$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-); export PGPASSWORD; fi
DEMO_PASSWORD="${SEED_PASSWORD:-Miamzy-Demo-2026}"

# login EMAIL [MOT_DE_PASSE] : affiche le jeton obtenu (rien d'autre).
login() {
  curl -s "$API/api/v1/auth/login" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"${2:-$DEMO_PASSWORD}\"}" | jq -r .accessToken
}
# Raccourci pour l'affichage : « Bearer <début du jeton>… » au lieu de 300 caractères.
short() { echo "${1:0:24}…"; }
