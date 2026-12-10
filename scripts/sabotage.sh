#!/usr/bin/env bash
# Sabotage volontaire et CONTRÔLÉ : désactive une protection, montre qu'un test devient rouge,
# puis restaure le fichier d'origine (même en cas d'erreur ou d'interruption, via trap).
# Usage : scripts/sabotage.sh idempotence|pagination|profil
set -u; cd "$(dirname "$0")/.."
CASE="${1:-idempotence}"
case "$CASE" in
  idempotence)
    FILE=src/modules/payments/idempotency.ts; TEST=tests/payments.test.ts
    DESC="la réservation de clé (INSERT … ON CONFLICT) est contournée : chaque envoi exécute le paiement"
    sabotage() { perl -0pi -e 's/(  return prisma\.\$transaction\(\n    async \(tx\) => \{\n)/$1      { const r = await operation(tx); return { status: r.status, body: JSON.stringify(r.body), replayed: false }; } \/\/ SABOTAGE\n/' "$FILE"; } ;;
  pagination)
    FILE=src/modules/orders/orders.schema.ts; TEST=tests/pagination.test.ts
    DESC="le plafond de 100 éléments est retiré"
    sabotage() { sed -i 's/Math.min(limit, MAX_PAGE_SIZE)/limit \/* SABOTAGE *\//' "$FILE"; } ;;
  profil)
    FILE=src/modules/users/users.dto.ts; TEST=tests/profile.test.ts
    DESC="le DTO public est contourné : l'objet lu en base est renvoyé tel quel (avec l'e-mail ajouté au select)"
    sabotage() {
      sed -i 's/^export function toPublicUserProfile(row: PublicProfileRow): PublicUserProfileDto {/&\n  return row as unknown as PublicUserProfileDto; \/\/ SABOTAGE/' "$FILE"
      sed -i 's/^  lastName: true,$/&\n  email: true, \/\/ SABOTAGE/' src/modules/users/users.repository.ts
    } ;;
  *) echo "cas inconnu : $CASE"; exit 2 ;;
esac

BACKUP=$(mktemp -d)
cp src/modules/users/users.repository.ts "$BACKUP/users.repository.ts"; cp "$FILE" "$BACKUP/original"
restore() {
  cp "$BACKUP/original" "$FILE"; cp "$BACKUP/users.repository.ts" src/modules/users/users.repository.ts; rm -rf "$BACKUP"
}
trap restore EXIT
SUM_BEFORE=$(cat "$FILE" src/modules/users/users.repository.ts | sha256sum)

echo "=== 1. SABOTAGE ($CASE) : $DESC"
sabotage
echo "--- diff du code saboté :"
diff -u "$BACKUP/original" "$FILE" | sed -n '3,$p'
diff -u "$BACKUP/users.repository.ts" src/modules/users/users.repository.ts | sed -n '3,$p'
echo
echo "=== 2. Tests avec le code saboté (on ATTEND du rouge) : npx vitest run $TEST"
npx vitest run "$TEST" 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -vE '^\s*$' | grep -E '✓|×|FAIL|AssertionError|Expected|Received|^\s+[-+] |Test Files|Tests ' | head -40
echo
echo "=== 3. RESTAURATION du code d'origine"
restore; trap - EXIT
SUM_AFTER=$(cat "$FILE" src/modules/users/users.repository.ts | sha256sum)
[[ "$SUM_BEFORE" == "$SUM_AFTER" ]] && echo "Fichiers restaurés à l'identique (sha256 identique avant/après)." || { echo "ERREUR : restauration incomplète"; exit 1; }
grep -rn "SABOTAGE" src && { echo "ERREUR : du code saboté subsiste"; exit 1; } || echo "Aucune trace de sabotage dans src/."
echo
echo "=== 4. Tests après restauration (on ATTEND du vert) : npm test"
npx vitest run 2>&1 | sed 's/\x1b\[[0-9;]*m//g' | grep -E 'Test Files|Tests '
