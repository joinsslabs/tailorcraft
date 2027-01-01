# TailorCraftedCV

Tailor a resume, cover letter and LinkedIn profile to a job description. Every suggested edit is shown as a diff that you accept, edit or reject.

- **App:** React + Vite (`src/`). Scoring, parsing and export run in the browser. Resumes are stored per account in the browser's local storage. Pro users can turn on sync (`src/lib/useSync.ts`): their work is encrypted in the browser with a code the server never receives, and the server stores only that encrypted copy (`sync/{user id}`).
- **Server:** one Firebase function (`server/`, bundled into `functions/`) with a Firestore database. It handles sign-in, subscriptions, job-link import and job search, and adds the chosen theme to each page. Firebase Hosting serves the other files.

## Run it locally

```bash
npm install
npm --prefix functions install
printf 'TAILORCRAFTEDCV_SMTP_PASSWORD=unset\nTAILORCRAFTEDCV_PAYSTACK_SECRET_KEY=unset\n' > functions/.secret.local
npm run dev
```

You need Node 22 and Java 25 or later (for the database emulator). Open the address Vite prints. Sign-in codes appear in the terminal instead of being emailed. Restart after changing `server/`.

`npm test`, `npm run lint` and `npm run build` are the checks to run before a change goes in. `npm run preview` serves the production build.

## Accounts and Pro

People sign in with a one-time code sent to their email, so an address can only be used by someone who can read its inbox.

Find & Apply (job search, apply assistant, form auto-fill) is the Pro feature. Jobs come from Himalayas and Jobicy; their terms require visible credit and unchanged apply links, so keep both. `isPro` in `server/auth.ts` is the only place access is decided. An account is Pro if:

- its email is listed in `PRO_EMAILS` in `functions/.env` (currently `raphael@joinsslabs.com`), or
- it has a paid period running from a Paystack subscription.

To make another API feature Pro, call `requirePro` in its handler.

## Admin

`/admin` holds the audit log (sign-ins with approximate location, admin changes, billing and errors), maintenance mode and the site theme. `OWNER_EMAIL` in `functions/.env` owns it and can invite or remove other admins there. Admins don't get Pro.

Locations come from Google and are often just the country; the IP address isn't stored. Log entries are deleted after a year.

Themes are listed in `src/lib/themes.ts`, with colours in `src/index.css` and icons in `public/icons`.

## Deploy

You need a Firebase project on the Blaze (pay as you go) plan, which functions require. It can hold other apps: this one has its own site, database, functions codebase and secrets, all named after it. Always deploy with the script or with `--only`.

```bash
bash scripts/go-live.sh <project-id>
```

`.web.app` names are shared by everyone on Firebase. If `tailorcraftedcv` is taken, add another as a second value: `bash scripts/go-live.sh <project-id> <name>`. The script saves it in `firebase.json` and `functions/.env`; commit those.

The script creates the database and the Hosting site, fills in placeholders for keys that aren't set, builds and deploys. It is safe to run again. After the first time, `npm run deploy -- --project <project-id>` is enough.

Then:

1. **Email:** sign-in codes and job alerts are sent from the `EMAIL_FROM` mailbox in `functions/.env`, through its mail server (`SMTP_HOST`, currently Hostinger). Run `bash scripts/set-email.sh <project-id>` to check and save its password. Run it again whenever the password changes.
2. **Paystack:** create a plan, put its `PLN_...` code in `PAYSTACK_PLAN_CODE` in `functions/.env`, and run `npx firebase-tools@16 functions:secrets:set TAILORCRAFTEDCV_PAYSTACK_SECRET_KEY --project <project-id>`. The site reads the price and billing interval from the plan.
3. In the Paystack dashboard, set the webhook URL to `<SITE_URL>/api/billing/webhook`. Renewals and cancellations arrive there.
4. Deploy again so the new values are used.

Until Paystack is set up, the app says subscriptions aren't open yet. Until the mailbox password is set, only `OWNER_EMAIL` can sign in: ask for a code on the site, then run `bash scripts/owner-code.sh <project-id>` to read it from the server log.

Refunds don't end access automatically: set the user's `pro_until` to `0` in Firestore.

## Web addresses

`SITE_URL` in `functions/.env` is the main address, and pages opened on any other address go there. It starts as the `.web.app` address. To move to `tailorcraftedcv.joinsslabs.com`:

1. In the Firebase console, open Hosting, choose the site and add the custom domain.
2. Add the DNS records it shows to joinsslabs.com at Hostinger, and wait until Firebase says Connected.
3. Set `SITE_URL=https://tailorcraftedcv.joinsslabs.com`, deploy, and update the Paystack webhook URL.

Do this before people start using the site: saved resumes live in the browser per address, so they don't follow a change of address.
