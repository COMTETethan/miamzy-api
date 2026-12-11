# Fonctions communes aux scripts de preuves : chaque commande est affichée puis sa sortie RÉELLE.
API="${API:-http://localhost:3000}"
DEMO_RESTAURANT=a0000000-0000-4000-8000-000000000001
DEMO_USER=b0000000-0000-4000-8000-000000000001
# Mot de passe PostgreSQL : lu dans .env (jamais écrit dans le dépôt).
if [[ -z ${PGPASSWORD:-} && -f .env ]]; then PGPASSWORD=$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-); fi
export PGPASSWORD
PSQL="${PSQL:-psql -h localhost -p 5440 -U miamzy miamzy}"

header() { echo "# $1"; echo "# Généré le $(date -u +%Y-%m-%dT%H:%M:%SZ) par $0"; echo; }

# Affiche des arguments comme on les taperait dans un terminal (entre apostrophes si besoin).
quote_args() {
  local a out=""
  for a in "$@"; do
    if [[ $a =~ ^[A-Za-z0-9_./:=@%+-]+$ ]]; then out+="$a "; else out+="'${a//\'/\'\\\'\'}' "; fi
  done
  echo "${out% }"
}

# callf FILTRE_JQ ARGS_CURL... : affiche la requête, le statut + en-têtes utiles, puis le corps filtré par jq.
callf() {
  local filter="$1"; shift
  local h b; h=$(mktemp); b=$(mktemp)
  echo "\$ curl $(quote_args "$@")"
  curl -s -D "$h" -o "$b" "$@"
  tr -d '\r' < "$h" | grep -viE '^(date|connection|keep-alive|content-length|vary):' | sed '/^$/d'
  echo
  jq "$filter" "$b" 2>/dev/null || cat "$b"
  rm -f "$h" "$b"
  echo; echo
}
call() { callf . "$@"; }
sql() { echo "\$ psql -c \"$1\""; $PSQL -c "$1"; echo; }
