import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/https';
import { onSchedule } from 'firebase-functions/scheduler';
import { handle } from './index';
import { sendDueAlerts } from './alerts';
import { purgeExpired } from './auth';
import type { Env } from './http';

// The Firebase project hosts other apps too, so the database, functions and secrets all carry this app's name.
const DATABASE = 'tailorcraftedcv';

// maxInstances caps the bill if the site is flooded.
setGlobalOptions({ region: 'europe-west1', maxInstances: 10 });
initializeApp();

const smtpPassword = defineSecret('TAILORCRAFTEDCV_SMTP_PASSWORD');
const paystackKey = defineSecret('TAILORCRAFTEDCV_PAYSTACK_SECRET_KEY');
const secrets = [smtpPassword, paystackKey];
const emulated = process.env.FUNCTIONS_EMULATOR === 'true';

/** Firebase won't deploy with a secret missing, so one that isn't ready yet is saved as "unset". */
const secret = (value: string) => (value && value !== 'unset' ? value : undefined);

let env: Env | undefined;
const getEnv = (): Env =>
  (env ??= {
    db: getFirestore(DATABASE),
    PAGE: readFileSync(new URL('./page.html', import.meta.url), 'utf8'),
    SITE_URL: emulated ? '' : (process.env.SITE_URL ?? ''),
    PRO_EMAILS: process.env.PRO_EMAILS ?? '',
    OWNER_EMAIL: process.env.OWNER_EMAIL ?? '',
    PAYSTACK_PLAN_CODE: process.env.PAYSTACK_PLAN_CODE ?? '',
    EMAIL_FROM: process.env.EMAIL_FROM ?? '',
    SMTP_HOST: process.env.SMTP_HOST ?? '',
    SMTP_PORT: process.env.SMTP_PORT ?? '465',
    SMTP_PASSWORD: secret(smtpPassword.value()),
    PAYSTACK_SECRET_KEY: secret(paystackKey.value()),
    LOG_EMAILS: emulated,
  });

export const tailorcraftedcvWeb = onRequest({ secrets, memory: '512MiB', concurrency: 40, invoker: 'public' }, async (req, res) => {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  }
  // Hosting puts the address the visitor used here. Browsers can't be made to forge it across sites.
  const host = req.get('x-forwarded-host') || req.get('host');
  const url = new URL(req.originalUrl, `${emulated ? 'http' : 'https'}://${host}`);
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const reply = await handle(
    new Request(url, { method: req.method, headers, body: hasBody ? new Uint8Array(req.rawBody ?? []) : undefined }),
    getEnv()
  );
  res.status(reply.status);
  reply.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(Buffer.from(await reply.arrayBuffer()));
});

export const tailorcraftedcvCleanup = onSchedule({ schedule: '17 3 * * *', secrets }, async () => {
  await purgeExpired(getEnv());
});

/** Each person's alert is due at 7am where they live, so this looks every hour. */
export const tailorcraftedcvAlerts = onSchedule(
  { schedule: '4 * * * *', secrets, memory: '512MiB', timeoutSeconds: 540, maxInstances: 1 },
  async () => {
    await sendDueAlerts(getEnv());
  }
);
