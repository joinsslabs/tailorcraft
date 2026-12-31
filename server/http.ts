import type { Firestore } from 'firebase-admin/firestore';

export interface Env {
  db: Firestore;
  /** The built index.html. */
  PAGE: string;
  /** The site's main address, such as https://tailorcraftedcv.web.app. Unset in development. */
  SITE_URL: string;
  PRO_EMAILS: string;
  OWNER_EMAIL: string;
  PAYSTACK_PLAN_CODE: string;
  EMAIL_FROM: string;
  /** The mail server that sends sign-in codes, and the password of the EMAIL_FROM mailbox. */
  SMTP_HOST: string;
  SMTP_PORT: string;
  SMTP_PASSWORD?: string;
  PAYSTACK_SECRET_KEY?: string;
  /** Set only by the local emulator: prints emails to the terminal instead of sending them. */
  LOG_EMAILS?: boolean;
}

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Firebase Hosting removes cookies from any response that isn't marked private. */
export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store', ...headers } });
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await req.json();
    if (body && typeof body === 'object') return body as Record<string, unknown>;
  } catch {
    // handled below
  }
  throw new HttpError(400, 'Invalid request body.');
}

const hex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

export async function hmacSha512(secret: string, text: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-512' },
    false,
    ['sign']
  );
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The visitor's address as reported by Firebase Hosting. */
export const clientIp = (req: Request) =>
  req.headers.get('Fastly-Client-IP') || req.headers.get('X-Forwarded-For')?.split(',')[0].trim() || 'local';

/** Fixed-window limiter. Counts the call and throws 429 once `max` is exceeded. */
export async function rateLimit(env: Env, key: string, max: number, windowMs: number) {
  const ref = env.db.doc(`rateLimits/${await sha256(key)}`);
  const allowed = await env.db.runTransaction(async (tx) => {
    const now = Date.now();
    const row = (await tx.get(ref)).data();
    if (!row || row.expires_at <= now) {
      tx.set(ref, { count: 1, expires_at: now + windowMs });
      return true;
    }
    if (row.count >= max) return false;
    tx.update(ref, { count: row.count + 1 });
    return true;
  });
  if (!allowed) {
    throw new HttpError(429, 'Too many requests. Please wait a while and try again.', 'rate_limited');
  }
}
