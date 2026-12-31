# ApplySharp

Tailor a resume, cover letter and LinkedIn profile to a job description. Every suggested edit is shown as a diff that you accept, edit or reject.

- **App:** React + Vite (`src/`). Scoring, parsing and export run in the browser. Resumes are stored per account in the browser's local storage, never on the server.
- **API:** one Cloudflare Worker (`worker/`) with a D1 database (`migrations/`). It handles sign-in, subscriptions, job-link import and job search, and it serves the built app.

## Run it locally

```bash
npm install
cp .dev.vars.example .dev.vars
npm run dev
```

Open the address Vite prints. With `DEV_LOG_CODES=1`, sign-in codes appear in the terminal instead of being emailed.

`npm test`, `npm run lint` and `npm run build` are the checks to run before a change goes in. `npm run preview` serves the production build.

## Accounts and Pro

People sign in with a one-time code sent to their email, so an address can only be used by someone who can read its inbox.

Find & Apply (job search, apply assistant, form auto-fill) is the Pro feature. Jobs come from Himalayas and Jobicy; their terms require visible credit and unchanged apply links, so keep both. `isPro` in `worker/auth.ts` is the only place access is decided. An account is Pro if:

- its email is listed in `PRO_EMAILS` in `wrangler.jsonc` (currently `raphael@joinsslabs.com`), or
- it has a paid period running from a Paystack subscription.

To make another API feature Pro, call `requirePro` in its handler.

## Admin

`/admin` holds the audit log (sign-ins with approximate location, admin changes, billing and errors), maintenance mode and the site theme. `OWNER_EMAIL` in `wrangler.jsonc` owns it and can invite or remove other admins there. Admins don't get Pro.

Locations come from Cloudflare and are only as precise as an IP lookup; the IP address isn't stored. Log entries are deleted after a year.

Themes are listed in `src/lib/themes.ts`, with colours in `src/index.css` and icons in `public/icons`.

## Deploy

1. **Email:** verify your sending domain in [Resend](https://resend.com) and set `EMAIL_FROM` in `wrangler.jsonc`.
2. **Paystack:** create a plan and put its `PLN_...` code in `PAYSTACK_PLAN_CODE`. The site reads the price and billing interval from the plan.
3. Run `npx wrangler login`, then `npm run deploy`. The first deploy creates the database.
4. Add the secrets:
   ```bash
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put PAYSTACK_SECRET_KEY
   ```
5. In the Paystack dashboard, set the webhook URL to `https://<your-domain>/api/billing/webhook`. Renewals and cancellations arrive there.

Until step 2 and the Paystack secret are in place, the app says subscriptions aren't open yet. Until the Resend key is set, nobody can sign in.

Refunds don't end access automatically: set the user's `pro_until` to `0` in D1.

## Web addresses

The app runs on Cloudflare at `applysharp.joinsslabs.com`. The DNS for joinsslabs.com stays at Hostinger, so the address is connected as a custom hostname on the `gabispay.com` zone. If gabispay.com leaves that Cloudflare account, this address stops working. `applysharp.web.app` is a Firebase Hosting site that only forwards there. To publish the forwarding, run `npx firebase-tools deploy --only hosting --project <project-id>` in `firebase/`.
