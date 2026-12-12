#!/usr/bin/env bash
# Preuve (cours chapitre 2, notion 7) : l'API se connecte avec un compte qui ne peut que lire et écrire des lignes.
# Aucune commande destructrice n'est lancée : on lit les droits RÉELS dans le catalogue PostgreSQL.
set -u; cd "$(dirname "$0")/../../.."; source scripts/preuves/bloc2/lib.sh
header "Cours ch. 2 — compte de base avec le minimum de droits"
APP_PW=$(grep -E '^APP_DB_PASSWORD=' .env | cut -d= -f2-)
app_sql() { echo "\$ psql -U miamzy_app -c \"$1\""; PGPASSWORD="$APP_PW" psql -h localhost -p 5440 -U miamzy_app miamzy -c "$1" 2>&1; echo; }

echo "## 1. Deux comptes : le propriétaire (migrations) et celui de l'API"
sql "SELECT rolname, rolsuper, rolcreatedb, rolcreaterole, rolcanlogin FROM pg_roles WHERE rolname IN ('miamzy', 'miamzy_app') ORDER BY rolname"

echo "## 2. Les droits de miamzy_app : lire et écrire des lignes, sur chaque table métier"
sql "SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS droits FROM information_schema.role_table_grants WHERE grantee = 'miamzy_app' GROUP BY table_name ORDER BY table_name"

echo "## 3. Ce qu'il ne peut PAS faire (droits lus dans PostgreSQL, sans rien essayer de destructeur)"
sql "SELECT
  bool_or(tableowner = 'miamzy_app')                                      AS proprietaire_d_une_table_donc_drop_alter,
  bool_or(has_table_privilege('miamzy_app', schemaname || '.' || tablename, 'TRUNCATE'))   AS truncate,
  bool_or(has_table_privilege('miamzy_app', schemaname || '.' || tablename, 'REFERENCES')) AS references,
  bool_or(has_table_privilege('miamzy_app', schemaname || '.' || tablename, 'TRIGGER'))    AS trigger
FROM pg_tables WHERE schemaname = 'public'"
sql "SELECT has_schema_privilege('miamzy_app', 'public', 'CREATE') AS creer_des_tables,
  has_database_privilege('miamzy_app', current_database(), 'CREATE') AS creer_des_schemas,
  has_table_privilege('miamzy_app', '_prisma_migrations', 'SELECT') AS lire_les_migrations"
echo "(f partout : sans propriété ni droit TRUNCATE/CREATE, DROP TABLE, ALTER TABLE, TRUNCATE et CREATE TABLE sont refusés par PostgreSQL)"
echo

echo "## 4. Ce qu'il peut faire : le travail de l'API (lecture)"
app_sql "SELECT count(*) AS commandes FROM orders"
echo "## 5. Une tentative de lecture interdite, refusée (lecture seule, sans effet)"
app_sql "SELECT * FROM _prisma_migrations LIMIT 1"

echo "## 6. L'API qui tourne est connectée avec miamzy_app"
login client1@miamzy.fr > /dev/null
sql "SELECT usename, count(*) AS connexions FROM pg_stat_activity WHERE datname = 'miamzy' AND usename IS NOT NULL AND pid <> pg_backend_pid() GROUP BY usename ORDER BY usename"

echo "## 7. Le conteneur de l'API ne reçoit pas le mot de passe propriétaire (docker-compose.yml, service api)"
echo "\$ sed -n '/^  api:/,/^volumes:/p' docker-compose.yml | grep -E 'DATABASE_URL|PASSWORD'"
sed -n '/^  api:/,/^volumes:/p' docker-compose.yml | grep -E 'DATABASE_URL|PASSWORD' | sed -E 's/\$\{([A-Z_]+)[^}]*\}/${\1}/g'
echo
echo "# Essai réel fait sur une base Docker JETABLE (volume neuf, projet séparé, supprimé ensuite) :"
echo "#   SET ROLE miamzy_app; DROP TABLE orders;  →  ERROR:  must be owner of table orders"
