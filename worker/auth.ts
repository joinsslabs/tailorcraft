import { audit, purgeAudit } from './audit';
import { sendEmail } from './email';
import { HttpError, json, rateLimit, readJson, safeEqual, sha256, type Env } from './http';

const CODE_TTL = 10 * 60_000;
const SESSION_TTL = 30 * 24 * 60 * 60_000;
const HOUR = 60 * 60_000;
const COOKIE = 'tc_session';

export interface User {
  id: string;
  email: string;
  pro_until: number;
  subscription_status: string | null;
  subscription_code: string | null;
  is_admin: number;
}

const USER_COLUMNS = `u.id, u.email, u.pro_until, u.subscription_status, u.subscription_code,
  EXISTS (SELECT 1 FROM admins a WHERE a.email = u.email) AS is_admin`;

export const isComped = (env: Env, email: string) =>
  env.PRO_EMAILS.split(',').some((e) => e.trim().toLowerCase() === email);

export const isOwner = (env: Env, email: string) => env.OWNER_EMAIL.trim().toLowerCase() === email;

/** Owners come from wrangler.jsonc; other admins are people the owner invited. */
function roleOf(env: Env, user: User): 'owner' | 'admin' | null {
  if (isOwner(env, user.email)) return 'owner';
  return user.is_admin ? 'admin' : null;
}

/** The only place Pro access is decided. */
export function isPro(env: Env, user: User): boolean {
  return isComped(env, user.email) || user.pro_until > Date.now();
}

export function publicUser(env: Env, user: User) {
  return {
    id: user.id,
    email: user.email,
    pro: isPro(env, user),
    role: roleOf(env, user),
    subscription: user.subscription_code
      ? { status: user.subscription_status, paidUntil: user.pro_until }
      : null,
  };
}

function sessionToken(req: Request): string | null {
  const match = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)tc_session=([\w-]+)/);
  return match ? match[1] : null;
}

function cookie(req: Request, value: string, maxAge: number): string {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function currentUser(req: Request, env: Env): Promise<User | null> {
  const token = sessionToken(req);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT ${USER_COLUMNS}
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`
  )
    .bind(await sha256(token), Date.now())
    .first<User>();
}

export async function requireUser(req: Request, env: Env): Promise<User> {
  const user = await currentUser(req, env);
  if (!user) throw new HttpError(401, 'Please sign in to continue.', 'signed_out');
  return user;
}

export async function requirePro(req: Request, env: Env): Promise<User> {
  const user = await requireUser(req, env);
  if (!isPro(env, user)) {
    throw new HttpError(402, 'This is a Pro feature. Subscribe to use it.', 'pro_required');
  }
  return user;
}

export async function requireAdmin(req: Request, env: Env): Promise<User> {
  const user = await requireUser(req, env);
  if (!roleOf(env, user)) throw new HttpError(403, 'Only an admin can do this.', 'admin_only');
  return user;
}

export async function requireOwner(req: Request, env: Env): Promise<User> {
  const user = await requireUser(req, env);
  if (roleOf(env, user) !== 'owner') throw new HttpError(403, 'Only the owner can do this.', 'owner_only');
  return user;
}

export function parseEmail(value: unknown): string {
  const email = String(value || '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) {
    throw new HttpError(400, 'Enter a valid email address.');
  }
  return email;
}

function randomCode(): string {
  // Eight digits; rejection sampling keeps every code equally likely.
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= 4_200_000_000);
  return String(buf[0] % 100_000_000).padStart(8, '0');
}

async function sendCode(env: Env, email: string, code: string) {
  await sendEmail(
    env,
    email,
    `${code} is your ApplySharp sign-in code`,
    `Your ApplySharp sign-in code is ${code}\n\nIt expires in 10 minutes. If you didn't ask for it, you can ignore this email. Never share this code with anyone.`
  );
}

export async function requestCode(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const email = parseEmail(body.email);
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  await rateLimit(env, `code-ip:${ip}`, 15, HOUR);
  await rateLimit(env, `code-pair:${ip}:${email}`, 5, HOUR);
  await rateLimit(env, `code-email:${email}`, 20, HOUR);

  const id = crypto.randomUUID();
  const code = randomCode();
  await env.DB.prepare(
    'INSERT INTO login_codes (id, email, code_hash, expires_at) VALUES (?, ?, ?, ?)'
  )
    .bind(id, email, await sha256(`${id}:${code}`), Date.now() + CODE_TTL)
    .run();
  await sendCode(env, email, code);
  return json({ challenge: id });
}

export async function verifyCode(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const id = String(body.challenge || '');
  const code = String(body.code || '').replace(/\D/g, '');
  const now = Date.now();
  // Counting the attempt and reading the hash are one statement, so parallel guesses can't slip by.
  const row = await env.DB.prepare(
    `UPDATE login_codes SET attempts = attempts + 1
     WHERE id = ? AND used = 0 AND attempts < 5 AND expires_at > ?
     RETURNING email, code_hash`
  )
    .bind(id, now)
    .first<{ email: string; code_hash: string }>();
  if (!row) throw new HttpError(400, 'That code has expired. Request a new one.', 'code_expired');
  if (!safeEqual(row.code_hash, await sha256(`${id}:${code}`))) {
    await audit(env, { kind: 'signin', actor: row.email, req, detail: 'Entered a wrong sign-in code' });
    throw new HttpError(400, 'That code is not right. Check the email and try again.');
  }
  const claimed = await env.DB.prepare('UPDATE login_codes SET used = 1 WHERE id = ? AND used = 0')
    .bind(id)
    .run();
  if (!claimed.meta.changes) throw new HttpError(400, 'That code was already used.', 'code_expired');

  const created = await env.DB.prepare(
    'INSERT INTO users (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING'
  )
    .bind(crypto.randomUUID(), row.email, now)
    .run();
  const user = await env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users u WHERE u.email = ?`)
    .bind(row.email)
    .first<User>();
  if (!user) throw new HttpError(500, 'Could not create your account.');

  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), user.id, now + SESSION_TTL)
    .run();
  await audit(env, {
    kind: 'signin',
    actor: user.email,
    req,
    detail: created.meta.changes ? 'Created an account and signed in' : 'Signed in',
  });
  return json({ user: publicUser(env, user) }, 200, {
    'Set-Cookie': cookie(req, token, SESSION_TTL / 1000),
  });
}

export async function signOut(req: Request, env: Env): Promise<Response> {
  const token = sessionToken(req);
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  }
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(req, '', 0) });
}

export async function purgeExpired(env: Env) {
  const now = Date.now();
  const results = await env.DB.batch(
    ['login_codes', 'sessions', 'rate_limits'].map((t) =>
      env.DB.prepare(`DELETE FROM ${t} WHERE expires_at <= ?`).bind(now)
    )
  );
  await purgeAudit(env);
  return results.reduce((n, r) => n + r.meta.changes, 0);
}
