#!/usr/bin/env bash
# Preuves bloc 2, étape 1 : comptes, rôles, mots de passe hachés.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Bloc 2, étape 1 — des comptes et des rôles"

EMAIL="inscription.$(date +%s)@exemple.fr"
echo "## 1. Inscription en envoyant \"role\": \"ADMIN\" : le compte est créé CLIENT, sans mot de passe dans la réponse"
call -X POST "$API/api/v1/auth/register" -H 'Content-Type: application/json' \
  -d "{\"firstName\":\"Eve\",\"lastName\":\"Pirate\",\"email\":\"$EMAIL\",\"phone\":\"+33 6 12 34 56 78\",\"password\":\"un-mot-de-passe-solide\",\"role\":\"ADMIN\"}"

echo "## 2. Le même compte en base : rôle CLIENT, mot de passe illisible (hash Argon2id)"
sql "SELECT email, role, password_hash FROM users WHERE email = '$EMAIL'"

echo "## 3. Table des utilisateurs : rôles et hash (comptes de démo + répartition)"
sql "SELECT email, role, left(password_hash, 40) || '…' AS password_hash FROM users WHERE role <> 'CLIENT' OR email LIKE 'client_@miamzy.fr' ORDER BY role, email"
sql "SELECT role, count(*) AS comptes FROM users GROUP BY role ORDER BY role"

echo "## 4. Aucun mot de passe en clair : aucun hash qui ne soit pas un Argon2id"
sql "SELECT count(*) AS hash_non_argon2id FROM users WHERE password_hash NOT LIKE '\$argon2id\$%'"

echo "## 5. Deux comptes avec le MÊME mot de passe de démo ont des hash différents (sel unique par compte)"
sql "SELECT email, substr(password_hash, 31, 22) AS sel FROM users WHERE email IN ('client1@miamzy.fr', 'client2@miamzy.fr')"
