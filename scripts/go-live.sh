#!/usr/bin/env bash
# Sets up a Firebase project for ApplySharp and deploys it. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."
project="${1:?Usage: bash scripts/go-live.sh <firebase-project-id>}"
if [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  echo "This needs Node 22 or later. In Cloud Shell, run: nvm install 22" >&2
  exit 1
fi
fb() { npx -y firebase-tools@16 "$@" --project "$project"; }

echo "Checking access to $project…"
fb hosting:sites:list > /dev/null

echo "Installing and building…"
npm ci --no-audit --no-fund
npm --prefix functions ci --no-audit --no-fund
npm run build

if ! fb hosting:sites:get applysharp > /dev/null 2>&1; then
  echo "Creating the applysharp.web.app site…"
  fb hosting:sites:create applysharp
fi
if ! fb firestore:databases:get "(default)" > /dev/null 2>&1; then
  echo "Creating the database in Europe…"
  fb firestore:databases:create "(default)" --location eur3
fi
for key in RESEND_API_KEY PAYSTACK_SECRET_KEY; do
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

fb deploy
echo "Done: https://applysharp.web.app"
