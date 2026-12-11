#!/usr/bin/env bash
# Preuves bloc 2, étape 9 : aucun secret dans le code ni dans l'historique Git.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 9 — aucun secret dans le code"
G="git -c safe.directory=*"
JWT=$(grep -E '^JWT_SECRET=' .env | cut -d= -f2-); DBP=$(grep -E '^POSTGRES_PASSWORD=' .env | cut -d= -f2-)

echo "## 1. Les secrets et leur seul emplacement : le fichier .env local (droits 600), ignoré par Git"
echo "\$ ls -l .env && $G check-ignore -v .env"
ls -l .env | awk '{print $1, $3, $9}'
$G check-ignore -v .env
echo "\$ grep -E '^(POSTGRES_PASSWORD|JWT_SECRET)=' .env | sed -E 's/=(.{4}).*/=\\1… (masqué)/'"
grep -E '^(POSTGRES_PASSWORD|JWT_SECRET)=' .env | sed -E 's/=(.{4}).*/=\1… (masqué)/'
echo "\$ grep -E '^JWT_SECRET=' .env | cut -d= -f2- | tr -d '\\n' | wc -c   # longueur de la clé de signature"
printf '%s' "$JWT" | wc -c
echo

echo "## 2. Le fichier d'exemple versionné : aucune valeur pour les secrets"
echo "\$ grep -nE 'PASSWORD|SECRET|DATABASE_URL' .env.example"
grep -nE 'PASSWORD|SECRET|DATABASE_URL' .env.example
echo

echo "## 3. Le code : aucune clé ni mot de passe, seulement des lectures de l'environnement"
echo "\$ $G grep -nE 'JWT_SECRET|POSTGRES_PASSWORD' -- src docker-compose.yml"
$G grep -nE 'JWT_SECRET|POSTGRES_PASSWORD' -- src docker-compose.yml
echo
echo "\$ $G grep -c -F \"<valeur de JWT_SECRET>\" -- . ; $G grep -c -F \"<mot de passe PostgreSQL>\" -- .   # dans les fichiers versionnés"
echo "JWT_SECRET : $($G grep -c -F "$JWT" -- . | wc -l) fichier(s) ; POSTGRES_PASSWORD : $($G grep -c -F "$DBP" -- . | wc -l) fichier(s)"
echo

echo "## 4. TOUT l'historique Git ($($G rev-list --all | wc -l) commits, toutes branches) : recherche des secrets"
echo "\$ $G log --all -p -S \"<valeur de JWT_SECRET>\" --format=%h | wc -l"
$G log --all -p -S "$JWT" --format=%h | wc -l
echo "\$ $G log --all -p -S \"<mot de passe PostgreSQL>\" --format=%h | wc -l"
$G log --all -p -S "$DBP" --format=%h | wc -l
echo "\$ $G log --all --format=%h -- .env | wc -l   # le fichier .env a-t-il été commité un jour ?"
$G log --all --format=%h -- .env | wc -l
echo "\$ $G log --all -p | grep -E '^\\+.*(JWT_SECRET|POSTGRES_PASSWORD)=[^\$<]' | sort -u   # toute valeur jamais ajoutée"
$G log --all -p | grep -E '^\+.*(JWT_SECRET|POSTGRES_PASSWORD)=[^$<]' | sort -u
echo

echo "## 5. L'ancien mot de passe de dev « change-me » est dans l'historique : il a été CHANGÉ (rotation), il n'ouvre plus rien"
echo "\$ $G log --all --format='%h %ad %s' --date=short -S change-me | tail -3"
$G log --all --format='%h %ad %s' --date=short -S change-me | tail -3
echo "\$ PGPASSWORD=change-me psql -h localhost -p 5440 -U miamzy miamzy -c 'select 1'"
PGPASSWORD=change-me psql -h localhost -p 5440 -U miamzy miamzy -c 'select 1' 2>&1 | tail -1
echo "\$ $G grep -n change-me -- . ':!preuves'   # encore présent dans le code actuel ?"
$G grep -n change-me -- . ':!preuves'
echo "# → seulement la règle qui REFUSE une clé de ce genre, et ses tests : plus aucune configuration ne l'utilise." 
