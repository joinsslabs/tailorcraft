import { createTransport, type Transporter } from 'nodemailer';
import { HttpError, type Env } from './http';

let mailbox: Transporter | undefined;

/** The mailbox that sends sign-in codes: the address in EMAIL_FROM, signed in with its own password. */
function openMailbox(env: Env): Transporter {
  const port = Number(env.SMTP_PORT);
  return createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user: env.EMAIL_FROM.match(/<(.+)>/)?.[1] ?? env.EMAIL_FROM, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

/** Whether emails reach people. Locally they are printed instead. */
export const canEmail = (env: Env) => Boolean(env.SMTP_PASSWORD || env.LOG_EMAILS);

export async function sendEmail(
  env: Env,
  to: string,
  subject: string,
  text: string,
  extra: { html?: string; headers?: Record<string, string> } = {}
) {
  if (!env.SMTP_PASSWORD) {
    if (env.LOG_EMAILS) {
      console.log(`[dev] email to ${to}: ${subject}`);
      return;
    }
    // Lets the owner in before email works. Only people who can open the Firebase project can read its log.
    if (to === env.OWNER_EMAIL.trim().toLowerCase()) {
      console.log(`[owner sign-in] ${subject}`);
      return;
    }
    throw new HttpError(503, 'Email is not set up yet. Please try again later.');
  }
  try {
    await (mailbox ??= openMailbox(env)).sendMail({ from: env.EMAIL_FROM, to, subject, text, ...extra });
  } catch (err) {
    const { code, responseCode, message } = err as { code?: string; responseCode?: number; message?: string };
    console.error('Email error', code, responseCode, message);
    throw new HttpError(502, `We could not send the email (${code ?? 'unknown error'}). Please try again.`);
  }
}
