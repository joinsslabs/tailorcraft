import { HttpError, type Env } from './http';

export async function sendEmail(env: Env, to: string, subject: string, text: string) {
  if (!env.RESEND_API_KEY) {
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
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
  });
  if (!res.ok) {
    console.error('Resend error', res.status, await res.text());
    throw new HttpError(502, `We could not send the email (email service error ${res.status}). Please try again.`);
  }
}
