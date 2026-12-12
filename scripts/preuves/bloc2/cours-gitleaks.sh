#!/usr/bin/env bash
# Preuve (cours chapitre 2, notion 8) : recherche automatique de secrets (gitleaks) — historique, CI et hook pre-commit.
set -u; cd "$(dirname "$0")/../../.."
IMG=$(grep -oE 'zricethezav/gitleaks:v[0-9.]+' package.json | head -1)
strip() { sed -E 's/\x1b\[[0-9;]*m//g; s/^[0-9]{1,2}:[0-9]{2}(AM|PM) //'; }
echo "# Cours ch. 2 — recherche automatique de secrets"
echo "# Généré le $(date -u +%Y-%m-%dT%H:%M:%SZ) par $0 ($IMG)"; echo

echo "## 1. Tout l'historique Git : npm run secrets:scan"
echo "\$ npm run secrets:scan"
docker run --rm -v "$PWD:/repo:ro" "$IMG" git /repo --no-banner --redact --config /repo/.gitleaks.toml \
  --gitleaks-ignore-path /repo/.gitleaksignore 2>&1 | strip
echo

echo "## 2. Le détecteur fonctionne : sur le dossier de travail, il trouve les secrets du fichier .env (ignoré par Git)"
echo "\$ docker run … $IMG dir /repo --redact   # valeurs masquées"
docker run --rm -v "$PWD:/repo:ro" "$IMG" dir /repo --no-banner --redact --config /repo/.gitleaks.toml -v 2>&1 | strip |
  grep -E '^(Finding|File|RuleID):|leaks found'
echo

echo "## 3. Le hook pre-commit refuse un commit qui contient un secret (essai dans un clone jetable, hors du dépôt)"
T=$(mktemp -d)
git -c safe.directory='*' clone -q . "$T/depot"
(
  cd "$T/depot" && cp scripts/git-hooks/pre-commit .git/hooks/pre-commit   # = npm run hooks:install
  echo "\$ echo 'const STRIPE_KEY = \"sk_live_…\";' > fuite.js && git add fuite.js && git commit -m 'oups'"
  printf 'const STRIPE_KEY = "sk_live_%s";\n' "$(openssl rand -hex 16)" > fuite.js && git add fuite.js
  git -c user.name=demo -c user.email=demo@exemple.fr commit -qm oups 2>&1 | strip | grep -E 'leaks found|Secret détecté'
  echo "\$ git log --oneline -1   # le commit n'a pas eu lieu : HEAD n'a pas bougé"
  git log --oneline -1
)
rm -rf "$T"
echo

echo "## 4. En CI : .github/workflows/secrets.yml (à chaque push et pull request, sur l'historique complet)"
grep -E 'fetch-depth|gitleaks:v' .github/workflows/secrets.yml | sed 's/^ *//'
