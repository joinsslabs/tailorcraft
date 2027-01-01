import type { Firestore } from 'firebase-admin/firestore';
import { audit, purgeAudit } from './audit';
import { deleteUpTo, type UserDoc } from './db';
import { sendEmail } from './email';
import { countFriend } from './friends';
import { HttpError, clientIp, json, rateLimit, readJson, safeEqual, sha256, type Env } from './http';

const CODE_TTL = 10 * 60_000;
const SESSION_TTL = 30 * 24 * 60 * 60_000;
const HOUR = 60 * 60_000;
/** Firebase Hosting passes only this cookie name on to the server. */
const COOKIE = '__session';

export interface User extends UserDoc {
  id: string;
  is_admin: boolean;
}

export const userById = (env: Env, id: string) => readUser(env.db, id);

async function readUser(db: Firestore, id: string): Promise<User | null> {
  const data = (await db.doc(`users/${id}`).get()).data() as UserDoc | undefined;
  if (!data) return null;
  const admin = await db.doc(`admins/${encodeURIComponent(data.email)}`).get();
  return { ...data, id, is_admin: admin.exists };
}

export const isComped = (env: Env, email: string) =>
  env.PRO_EMAILS.split(',').some((e) => e.trim().toLowerCase() === email);

export const isOwner = (env: Env, email: string) => env.OWNER_EMAIL.trim().toLowerCase() === email;

/** The owner comes from functions/.env; other admins are people the owner invited. */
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
  const match = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)__session=([\w-]+)/);
  return match ? match[1] : null;
}

function cookie(req: Request, value: string, maxAge: number): string {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function currentUser(req: Request, env: Env): Promise<User | null> {
  const token = sessionToken(req);
  if (!token) return null;
  const session = (await env.db.doc(`sessions/${await sha256(token)}`).get()).data();
  if (!session || session.expires_at <= Date.now()) return null;
  return readUser(env.db, session.user_id);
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
    `${code} is your TailorCraftedCV sign-in code`,
    `Your TailorCraftedCV sign-in code is ${code}\n\nIt expires in 10 minutes. If you didn't ask for it, you can ignore this email. Never share this code with anyone.`
  );
}

export async function requestCode(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const email = parseEmail(body.email);
  const ip = clientIp(req);
  await rateLimit(env, `code-ip:${ip}`, 15, HOUR);
  await rateLimit(env, `code-pair:${ip}:${email}`, 5, HOUR);
  await rateLimit(env, `code-email:${email}`, 20, HOUR);
  // Someone calling the server directly could fake their address, so the total is limited too.
  await rateLimit(env, 'code-total', 500, HOUR);

  const id = crypto.randomUUID();
  const code = randomCode();
  await env.db.doc(`loginCodes/${id}`).create({
    email,
    code_hash: await sha256(`${id}:${code}`),
    expires_at: Date.now() + CODE_TTL,
    attempts: 0,
    used: false,
  });
  await sendCode(env, email, code);
  return json({ challenge: id });
}

export async function verifyCode(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const id = String(body.challenge || '');
  const code = String(body.code || '').replace(/\D/g, '');
  const now = Date.now();
  const expired = new HttpError(400, 'That code has expired. Request a new one.', 'code_expired');
  if (!/^[\da-f-]{36}$/.test(id)) throw expired;
  const guess = await sha256(`${id}:${code}`);
  const ref = env.db.doc(`loginCodes/${id}`);
  // Counting the attempt and checking the code are one transaction, so parallel guesses can't slip by.
  const result = await env.db.runTransaction(async (tx) => {
    const row = (await tx.get(ref)).data();
    if (!row || row.used || row.attempts >= 5 || row.expires_at <= now) return null;
    const right = safeEqual(row.code_hash, guess);
    tx.update(ref, { attempts: row.attempts + 1, used: right });
    return { email: row.email as string, right };
  });
  if (!result) throw expired;
  const { email } = result;
  if (!result.right) {
    await audit(env, { kind: 'signin', actor: email, req, detail: 'Entered a wrong sign-in code' });
    throw new HttpError(400, 'That code is not right. Check the email and try again.');
  }

  // The ID comes from the address, so one address can never get two accounts.
  const userId = await sha256(email);
  const userRef = env.db.doc(`users/${userId}`);
  const created = await env.db.runTransaction(async (tx) => {
    if ((await tx.get(userRef)).exists) return false;
    const fresh: UserDoc = {
      email,
      created_at: now,
      pro_until: 0,
      subscription_status: null,
      subscription_code: null,
      customer_code: null,
    };
    tx.create(userRef, fresh);
    return true;
  });
  // Only a new account counts, so signing in again can't add to anyone's total.
  const invited = created && (await countFriend(env, body.via));
  const user = await readUser(env.db, userId);
  if (!user) throw new HttpError(500, 'Could not create your account.');

  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
  await env.db.doc(`sessions/${await sha256(token)}`).create({
    user_id: userId,
    expires_at: now + SESSION_TTL,
  });
  await audit(env, {
    kind: 'signin',
    actor: user.email,
    req,
    detail: invited ? 'Joined from a friend’s link and signed in' : created ? 'Created an account and signed in' : 'Signed in',
  });
  return json({ user: publicUser(env, user) }, 200, {
    'Set-Cookie': cookie(req, token, SESSION_TTL / 1000),
  });
}

export async function signOut(req: Request, env: Env): Promise<Response> {
  const token = sessionToken(req);
  if (token) {
    await env.db.doc(`sessions/${await sha256(token)}`).delete();
  }
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(req, '', 0) });
}

export async function purgeExpired(env: Env) {
  const now = Date.now();
  const removed = await Promise.all(
    ['loginCodes', 'sessions', 'rateLimits'].map((c) => deleteUpTo(env.db, c, 'expires_at', now))
  );
  await purgeAudit(env);
  return removed.reduce((a, b) => a + b, 0);
}
