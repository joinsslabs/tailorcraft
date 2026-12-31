import { findTheme } from '../src/lib/themes';
import { AUDIT_KINDS, audit, auditError, auditStatement } from './audit';
import { currentUser, isOwner, parseEmail, purgeExpired, requireAdmin, requireOwner } from './auth';
import { sendEmail } from './email';
import { HttpError, json, rateLimit, readJson, type Env } from './http';
import { readSettings } from './settings';

const PAGE = 50;

export async function overview(req: Request, env: Env): Promise<Response> {
  const user = await requireAdmin(req, env);
  const now = Date.now();
  const [settings, admins, counts] = await Promise.all([
    readSettings(env),
    env.DB.prepare('SELECT email, created_at AS invitedAt FROM admins ORDER BY created_at').all(),
    env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM users) AS accounts,
              (SELECT COUNT(*) FROM users WHERE pro_until > ?1) AS subscribers,
              (SELECT COUNT(*) FROM audit_log WHERE kind = 'signin' AND at > ?2) AS signIns,
              (SELECT COUNT(*) FROM audit_log WHERE kind = 'error' AND at > ?2) AS errors`
    )
      .bind(now, now - 24 * 60 * 60_000)
      .first(),
  ]);
  return json({
    owner: isOwner(env, user.email),
    ownerEmail: env.OWNER_EMAIL,
    maintenance: settings.maintenance,
    admins: admins.results,
    counts,
    emailReady: Boolean(env.RESEND_API_KEY),
    paymentsReady: Boolean(env.PAYSTACK_SECRET_KEY && env.PAYSTACK_PLAN_CODE),
  });
}

export async function auditEntries(req: Request, env: Env): Promise<Response> {
  await requireAdmin(req, env);
  const params = new URL(req.url).searchParams;
  const kind = AUDIT_KINDS.find((k) => k === params.get('kind')) ?? null;
  const before = Number(params.get('before')) || Number.MAX_SAFE_INTEGER;
  const { results } = await env.DB.prepare(
    `SELECT id, at, kind, actor, detail, location FROM audit_log
     WHERE id < ?1 AND (?2 IS NULL OR kind = ?2) ORDER BY id DESC LIMIT ?3`
  )
    .bind(before, kind, PAGE + 1)
    .all();
  return json({ entries: results.slice(0, PAGE), more: results.length > PAGE });
}

const saveSetting = (env: Env, key: string, value: string) =>
  env.DB.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'
  ).bind(key, value);

export async function setTheme(req: Request, env: Env): Promise<Response> {
  const user = await requireAdmin(req, env);
  const theme = findTheme((await readJson(req)).theme);
  if (!theme) throw new HttpError(400, 'Choose one of the listed themes.');
  await env.DB.batch([
    saveSetting(env, 'theme', theme.id),
    auditStatement(env, { kind: 'admin', actor: user.email, req, detail: `Changed the theme to ${theme.name}` }),
  ]);
  return json({ theme: theme.id });
}

export async function setMaintenance(req: Request, env: Env): Promise<Response> {
  const user = await requireAdmin(req, env);
  const { on, message } = await readJson(req);
  if (typeof on !== 'boolean') throw new HttpError(400, 'Say whether maintenance is on or off.');
  const notice = String(message || '').trim().slice(0, 300) || 'We’re making some improvements. Please check back soon.';
  await env.DB.batch([
    on
      ? saveSetting(env, 'maintenance', notice)
      : env.DB.prepare("DELETE FROM settings WHERE key = 'maintenance'"),
    auditStatement(env, {
      kind: 'admin',
      actor: user.email,
      req,
      detail: on ? `Turned maintenance mode on: “${notice}”` : 'Turned maintenance mode off',
    }),
  ]);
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
  await env.DB.batch([
    env.DB.prepare(
      'INSERT INTO admins (email, invited_by, created_at) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING'
    ).bind(email, user.email, Date.now()),
    auditStatement(env, { kind: 'admin', actor: user.email, req, detail: `Invited ${email} as an admin` }),
  ]);
  // They have access either way; the email only tells them about it.
  const emailed = await sendEmail(
    env,
    email,
    'You can now help manage ApplySharp',
    `${user.email} has invited you to help manage ApplySharp.\n\nSign in with this email address: ${new URL(req.url).origin}/admin\n\nIf you weren't expecting this, you can ignore it.`
  ).then(
    () => true,
    () => false
  );
  return json({ email, emailed });
}

export async function removeAdmin(req: Request, env: Env): Promise<Response> {
  const user = await requireOwner(req, env);
  const email = parseEmail((await readJson(req)).email);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM admins WHERE email = ?').bind(email),
    auditStatement(env, { kind: 'admin', actor: user.email, req, detail: `Removed ${email} as an admin` }),
  ]);
  return json({ ok: true });
}

/** Crashes reported by the browser. Anyone can call this, so it is limited and treated as untrusted text. */
export async function reportError(req: Request, env: Env): Promise<Response> {
  await rateLimit(env, `report:${req.headers.get('CF-Connecting-IP') || 'local'}`, 10, 60 * 60_000);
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
