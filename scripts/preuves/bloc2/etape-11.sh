#!/usr/bin/env bash
# Preuves bloc 2, étape 11 : une seule commande lance tous les tests (TP 1 + attaques du bloc 2).
set -u; cd "$(dirname "$0")/../../.."
echo "# Bloc 2, étape 11 — les tests de sécurité"
echo "# Généré le $(date -u +%Y-%m-%dT%H:%M:%SZ) par $0"
echo
echo "## 1. Les tests d'attaque : $(ls tests/security/*.test.ts | wc -l) fichiers, $(grep -hcE "^\s+it(\.skipIf\(.*\))?\(" tests/security/*.test.ts | paste -sd+ | bc) tests"
for f in tests/security/*.test.ts; do printf '  %-40s %2s tests\n' "$f" "$(grep -cE "^\s+it(\.skipIf\(.*\))?\(" "$f")"; done
echo
echo "## 2. UNE commande pour toute la suite (tests du TP 1 compris)"
echo "\$ npm test -- --reporter=verbose"
npm test --silent -- --reporter=verbose 2>&1 | sed -E 's/\x1b\[[0-9;]*m//g' | grep -vE '^\s*$'
