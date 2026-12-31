#!/usr/bin/env bash
# Asks for the password of the mailbox that sends sign-in codes, checks that it works, then saves it for the server.
set -euo pipefail
cd "$(dirname "$0")/.."
project="${1:?Usage: bash scripts/set-email.sh <firebase-project-id>}"
[ -d functions/node_modules/nodemailer ] || npm --prefix functions ci --no-audit --no-fund
setting() { sed -nE "s/^$1=\"?([^\"]*)\"?\$/\1/p" functions/.env; }
from="$(setting EMAIL_FROM)"
SMTP_USER="$(sed -E 's/.*<(.+)>.*/\1/' <<< "$from")"
SMTP_HOST="$(setting SMTP_HOST)"
SMTP_PORT="$(setting SMTP_PORT)"
export SMTP_USER SMTP_HOST SMTP_PORT

read -rsp "Password for the mailbox $SMTP_USER (nothing shows as you type): " SMTP_PASSWORD
echo
export SMTP_PASSWORD
echo "Checking it with $SMTP_HOST…"
if ! (cd functions && node --input-type=module -e '
  import { createTransport } from "nodemailer";
  const { SMTP_HOST: host, SMTP_PORT, SMTP_USER: user, SMTP_PASSWORD: pass } = process.env;
  const port = Number(SMTP_PORT);
  try {
    await createTransport({ host, port, secure: port === 465, requireTLS: true, auth: { user, pass }, connectionTimeout: 15000 }).verify();
  } catch (err) {
    console.error(err.code === "EAUTH" ? "The mail server refused that address and password." : `Could not reach the mail server: ${err.message}`);
    process.exit(1);
  }
'); then
  echo "Nothing was saved." >&2
  exit 1
fi
printf %s "$SMTP_PASSWORD" | npx -y firebase-tools@16 functions:secrets:set TAILORCRAFTEDCV_SMTP_PASSWORD --data-file - --force --project "$project"
echo "Saved. Now publish so the site uses it: bash scripts/go-live.sh $project"
