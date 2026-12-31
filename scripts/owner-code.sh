#!/usr/bin/env bash
# Shows the owner's latest sign-in code while email isn't set up. Run it in Cloud Shell within 10 minutes of asking for the code.
set -euo pipefail
project="${1:?Usage: bash scripts/owner-code.sh <firebase-project-id>}"
filter='resource.type="cloud_run_revision" AND resource.labels.service_name="tailorcraftedcvweb" AND textPayload:"[owner sign-in]"'
for _ in 1 2 3 4 5 6; do
  line=$(gcloud logging read "$filter" --project "$project" --freshness=10m --limit=1 --format='value(textPayload)')
  if [ -n "$line" ]; then
    echo "Your sign-in code: $(grep -oE '[0-9]{8}' <<< "$line" | head -1)"
    exit 0
  fi
  echo "Waiting for the code…"
  sleep 5
done
echo "No code found from the last 10 minutes. Click \"Email me a code\" on the site, then run this again." >&2
exit 1
