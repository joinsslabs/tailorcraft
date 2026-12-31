#!/usr/bin/env bash
# Sets up TailorCraftedCV in a Firebase project and deploys it. Safe to run again.
# The project can hold other apps: this only touches the site, database, functions and secrets named after this one.
set -euo pipefail
cd "$(dirname "$0")/.."
project="${1:?Usage: bash scripts/go-live.sh <firebase-project-id> [web-address-name]}"
# The second value picks the <name>.web.app address. Without it, the one already in firebase.json is used.
site="${2:-$(node -p 'require("./firebase.json").hosting.site')}"
if ! [[ "$site" =~ ^[a-z0-9][a-z0-9-]{4,28}[a-z0-9]$ ]]; then
  echo "\"$site\" can't be a web address name. Use 6 to 30 lowercase letters, numbers or dashes." >&2
  exit 1
fi
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "This needs Node 22 or later. In Cloud Shell, run: nvm install 22" >&2
  exit 1
fi
database="$(node -p 'require("./firebase.json").firestore.database')"
fb() { npx -y firebase-tools@16 "$@" --project "$project"; }

echo "Checking access to $project…"
if ! found=$(fb hosting:sites:list 2>&1); then
  printf '%s\nCould not open the project "%s". Check the ID with: npx -y firebase-tools@16 projects:list\n' "$found" "$project" >&2
  exit 1
fi

echo "Installing…"
npm ci --no-audit --no-fund
npm --prefix functions ci --no-audit --no-fund

if ! fb hosting:sites:get "$site" > /dev/null 2>&1; then
  echo "Creating $site.web.app…"
  if ! fb hosting:sites:create "$site"; then
    echo "Could not create $site.web.app. If the name is taken, run this again with another one:" >&2
    echo "  bash scripts/go-live.sh $project another-name" >&2
    exit 1
  fi
fi
if ! fb firestore:databases:get "$database" > /dev/null 2>&1; then
  echo "Creating the database in Europe…"
  fb firestore:databases:create "$database" --location eur3
fi
node - "$site" <<'JS'
const fs = require('node:fs');
const site = process.argv[2];
const config = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
config.hosting.site = site;
fs.writeFileSync('firebase.json', JSON.stringify(config, null, 2) + '\n');
// A custom domain that is already the main address stays the main address.
const env = fs.readFileSync('functions/.env', 'utf8');
fs.writeFileSync('functions/.env', env.replace(/^SITE_URL=https:\/\/[\w-]+\.web\.app$/m, `SITE_URL=https://${site}.web.app`));
JS

for key in TAILORCRAFTEDCV_RESEND_API_KEY TAILORCRAFTEDCV_PAYSTACK_SECRET_KEY; do
  # Adds a placeholder only when the key is certainly missing, so a real one is never replaced.
  if ! found=$(fb functions:secrets:get "$key" 2>&1); then
    if grep -qiE '404|not found|has not been used|is disabled|not enabled' <<< "$found"; then
      printf unset | fb functions:secrets:set "$key" --data-file -
    else
      printf 'Could not check %s, so nothing was changed. Try again.\n%s\n' "$key" "$found" >&2
      exit 1
    fi
  fi
done

npm run build
fb deploy --only "hosting:$site,functions:tailorcraftedcv,firestore:$database"
echo "Done: https://$site.web.app"
