#!/usr/bin/env bash
# Preuves bloc 2, étape 8 : recherche de restaurants sans injection SQL.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
API_LOG="${API_LOG:-/tmp/miamzy-api.log}"
header "Bloc 2, étape 8 — une recherche sans injection"
TC=$(login client1@miamzy.fr)

echo "## 1. ?q=piz renvoie les pizzerias"
callf '{pagination, noms: [.data[].name]}' -G "$API/api/v1/restaurants" --data-urlencode "q=piz" -H "Authorization: Bearer $TC"
echo "## 2. ?q=' OR '1'='1 renvoie 0 résultat (et pas les 20 restaurants de la table)"
call -G "$API/api/v1/restaurants" --data-urlencode "q=' OR '1'='1" -H "Authorization: Bearer $TC"
sql "SELECT count(*) AS restaurants_en_base FROM restaurants"

echo "## 3. La ligne de code qui construit la requête : le texte reçu est un PARAMÈTRE, jamais collé dans le SQL"
echo "\$ sed -n '/search(q: string/,/^  },/p' src/modules/restaurants/restaurants.repository.ts"
sed -n '/search(q: string/,/^  },/p' src/modules/restaurants/restaurants.repository.ts
echo
echo "## 4. La requête réellement envoyée à PostgreSQL (journal Prisma, API relancée en LOG_LEVEL=debug)"
LOG_LEVEL=debug scripts/dev-restart.sh > /dev/null
TC=$(login client1@miamzy.fr)
START=$(wc -l < "$API_LOG")
curl -s -o /dev/null -G "$API/api/v1/restaurants" --data-urlencode "q=' OR '1'='1" -H "Authorization: Bearer $TC"
sleep 0.3
tail -n +$((START + 1)) "$API_LOG" | grep '"sql"' | jq -r 'select(.sql | test("restaurants")) | .sql' | head -2
scripts/dev-restart.sh > /dev/null
echo "(\$1 reçoit la valeur « %' OR '1'='1% » SÉPARÉMENT de la requête : PostgreSQL la traite comme du texte à chercher)"
echo
echo "## 5. Aucune requête du projet n'est construite en collant du texte reçu"
echo "\$ grep -rnE '\\\$(queryRaw|executeRaw)' src/"
grep -rnE '\$(queryRaw|executeRaw)' src/
echo "# → uniquement des « tagged templates » Prisma (\`…\${x}…\` après \$queryRaw) : chaque \${x} devient un paramètre \$1, \$2…"
echo "\$ grep -rnE '(queryRaw|executeRaw)Unsafe|\\+ *req\\.|query\\(\"' src/ | wc -l"
grep -rnE '(queryRaw|executeRaw)Unsafe|\+ *req\.|query\("' src/ | wc -l
