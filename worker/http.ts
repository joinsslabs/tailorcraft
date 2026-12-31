export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  PRO_EMAILS: string;
  OWNER_EMAIL: string;
  PAYSTACK_PLAN_CODE: string;
  EMAIL_FROM: string;
  RESEND_API_KEY?: string;
  PAYSTACK_SECRET_KEY?: string;
  DEV_LOG_CODES?: string;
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

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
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

/** Fixed-window limiter. Counts the call and throws 429 once `max` is exceeded. */
export async function rateLimit(env: Env, key: string, max: number, windowMs: number) {
  const now = Date.now();
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, count, expires_at) VALUES (?1, 1, ?2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN expires_at <= ?3 THEN 1 ELSE count + 1 END,
       expires_at = CASE WHEN expires_at <= ?3 THEN ?2 ELSE expires_at END
     RETURNING count`
  )
    .bind(key, now + windowMs, now)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > max) {
    throw new HttpError(429, 'Too many requests. Please wait a while and try again.', 'rate_limited');
  }
}
