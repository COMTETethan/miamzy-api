# Fonctions communes aux preuves du bloc 2 (réutilise celles du TP 1 : header, call, callf, sql).
source scripts/preuves/lib.sh
DEMO_PASSWORD="${SEED_PASSWORD:-Miamzy-Demo-2026}"

# login EMAIL [MOT_DE_PASSE] : affiche le jeton obtenu (rien d'autre).
login() {
  curl -s "$API/api/v1/auth/login" -H 'Content-Type: application/json' \
    -d "{\"email\":\"$1\",\"password\":\"${2:-$DEMO_PASSWORD}\"}" | jq -r .accessToken
}
# Raccourci pour l'affichage : « Bearer <début du jeton>… » au lieu de 300 caractères.
short() { echo "${1:0:24}…"; }

# Affichage des commandes : un jeton (≈ 300 caractères) est abrégé en « Bearer eyJhbGciOi… ».
# Seul l'AFFICHAGE est abrégé : la requête envoyée utilise le jeton complet.
eval "$(declare -f quote_args | sed '1s/quote_args/quote_args_tp1/')"
quote_args() { quote_args_tp1 "$@" | sed -E 's/(Bearer )(eyJ[A-Za-z0-9_-]{10})[A-Za-z0-9_.-]+/\1\2…/g'; }

# Corps des réponses : un jeton complet (ex. réponse de /auth/login) est abrégé de la même façon.
# Ainsi aucun jeton utilisable n'est écrit dans les preuves versionnées (gitleaks les détecterait, à raison).
eval "$(declare -f callf | sed '1s/callf/callf_tp1/')"
callf() { callf_tp1 "$@" | sed -E 's/(eyJ[A-Za-z0-9_-]{10})[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/\1…/g'; }
call() { callf . "$@"; }
