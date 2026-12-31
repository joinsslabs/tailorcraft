import { FieldPath, type Query, type WriteBatch } from 'firebase-admin/firestore';
import { findTheme } from '../src/lib/themes';
import { AUDIT_KINDS, audit, auditError, auditInBatch } from './audit';
import { currentUser, isOwner, parseEmail, purgeExpired, requireAdmin, requireOwner, type User } from './auth';
import { sendEmail } from './email';
import { HttpError, clientIp, json, rateLimit, readJson, type Env } from './http';
import { readSettings, settingsDoc } from './settings';

const PAGE = 50;

export async function overview(req: Request, env: Env): Promise<Response> {
  const user = await requireAdmin(req, env);
  const now = Date.now();
  const dayAgo = now - 24 * 60 * 60_000;
  const { db } = env;
  const count = async (query: Query) => (await query.count().get()).data().count;
  const recent = (kind: string) =>
    count(db.collection('auditLog').where('kind', '==', kind).where('at', '>', dayAgo).orderBy('at', 'desc'));
  const [settings, admins, accounts, subscribers, signIns, errors] = await Promise.all([
    readSettings(env),
    db.collection('admins').orderBy('created_at').get(),
    count(db.collection('users')),
    count(db.collection('users').where('pro_until', '>', now)),
    recent('signin'),
    recent('error'),
  ]);
  return json({
    owner: isOwner(env, user.email),
    ownerEmail: env.OWNER_EMAIL,
    maintenance: settings.maintenance,
    admins: admins.docs.map((d) => ({ email: d.get('email'), invitedAt: d.get('created_at') })),
    counts: { accounts, subscribers, signIns, errors },
    emailReady: Boolean(env.RESEND_API_KEY),
    paymentsReady: Boolean(env.PAYSTACK_SECRET_KEY && env.PAYSTACK_PLAN_CODE),
  });
}

export async function auditEntries(req: Request, env: Env): Promise<Response> {
  await requireAdmin(req, env);
  const params = new URL(req.url).searchParams;
  const kind = AUDIT_KINDS.find((k) => k === params.get('kind')) ?? null;
  const log = env.db.collection('auditLog');
  let query: Query = log.orderBy('at', 'desc').orderBy(FieldPath.documentId(), 'desc');
  if (kind) query = query.where('kind', '==', kind);
  const before = params.get('before') ?? '';
  if (/^\w+$/.test(before)) {
    const last = await log.doc(before).get();
    if (last.exists) query = query.startAfter(last);
  }
  const { docs } = await query.limit(PAGE + 1).get();
  return json({
    entries: docs.slice(0, PAGE).map((d) => ({ id: d.id, ...d.data() })),
    more: docs.length > PAGE,
  });
}

/** Makes a change and logs it, both or neither. */
async function change(env: Env, req: Request, user: User, detail: string, write: (batch: WriteBatch) => void) {
  const batch = env.db.batch();
  write(batch);
  auditInBatch(env, batch, { kind: 'admin', actor: user.email, req, detail });
  await batch.commit();
}

const adminDoc = (env: Env, email: string) => env.db.doc(`admins/${encodeURIComponent(email)}`);

export async function setTheme(req: Request, env: Env): Promise<Response> {
  const user = await requireAdmin(req, env);
  const theme = findTheme((await readJson(req)).theme);
  if (!theme) throw new HttpError(400, 'Choose one of the listed themes.');
  await change(env, req, user, `Changed the theme to ${theme.name}`, (b) =>
    b.set(settingsDoc(env), { theme: theme.id }, { merge: true })
  );
  return json({ theme: theme.id });
}

export async function setMaintenance(req: Request, env: Env): Promise<Response> {
  const user = await requireAdmin(req, env);
  const { on, message } = await readJson(req);
  if (typeof on !== 'boolean') throw new HttpError(400, 'Say whether maintenance is on or off.');
  const notice = String(message || '').trim().slice(0, 300) || 'We’re making some improvements. Please check back soon.';
  await change(
    env,
    req,
    user,
    on ? `Turned maintenance mode on: “${notice}”` : 'Turned maintenance mode off',
    (b) => b.set(settingsDoc(env), { maintenance: on ? notice : null }, { merge: true })
  );
  return json({ maintenance: on ? notice : null });
}

export async function cleanUp(req: Request, env: Env): Promise<Response> {
  const user = await requireAdmin(req, env);
  const removed = await purgeExpired(env);
  await audit(env, { kind: 'admin', actor: user.email, req, detail: `Cleared ${removed} expired records` });
  return json({ removed });
}

export async function inviteAdmin(req: Request, env: Env): Promise<Response> {
  const user = await requireOwner(req, env);
  const email = parseEmail((await readJson(req)).email);
  if (isOwner(env, email)) throw new HttpError(400, 'You already own this site.');
  await rateLimit(env, `invite:${user.id}`, 20, 60 * 60_000);
  await change(env, req, user, `Invited ${email} as an admin`, (b) =>
    b.set(adminDoc(env, email), { email, invited_by: user.email, created_at: Date.now() })
  );
  // They have access either way; the email only tells them about it.
  const emailed = await sendEmail(
    env,
    email,
    'You can now help manage TailorCraftedCV',
    `${user.email} has invited you to help manage TailorCraftedCV.\n\nSign in with this email address: ${new URL(req.url).origin}/admin\n\nIf you weren't expecting this, you can ignore it.`
  ).then(
    () => true,
    () => false
  );
  return json({ email, emailed });
}

export async function removeAdmin(req: Request, env: Env): Promise<Response> {
  const user = await requireOwner(req, env);
  const email = parseEmail((await readJson(req)).email);
  await change(env, req, user, `Removed ${email} as an admin`, (b) => b.delete(adminDoc(env, email)));
  return json({ ok: true });
}

/** Crashes reported by the browser. Anyone can call this, so it is limited and treated as untrusted text. */
export async function reportError(req: Request, env: Env): Promise<Response> {
  await rateLimit(env, `report:${clientIp(req)}`, 10, 60 * 60_000);
  const { message, path } = await readJson(req);
  const user = await currentUser(req, env);
  await auditError(
    env,
    `Browser, ${String(path || '').slice(0, 60)}: ${String(message || 'Unknown error').slice(0, 300)}`,
    req,
    user?.email
  );
  return json({ ok: true });
}
