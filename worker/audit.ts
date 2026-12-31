import { rateLimit, type Env } from './http';

export const AUDIT_KINDS = ['signin', 'admin', 'billing', 'error'] as const;
export type AuditKind = (typeof AUDIT_KINDS)[number];

const KEEP = 365 * 24 * 60 * 60_000;

interface Entry {
  kind: AuditKind;
  detail: string;
  actor?: string | null;
  req?: Request;
}

/** Approximate place Cloudflare derives from the IP address. The address itself is not stored. */
function locationOf(req?: Request): string | null {
  const cf = req?.cf as IncomingRequestCfProperties | undefined;
  return [cf?.city, cf?.region, cf?.country].filter(Boolean).join(', ') || null;
}

/** For a change and its log entry that must succeed or fail together, via DB.batch. */
export function auditStatement(env: Env, { kind, detail, actor, req }: Entry) {
  return env.DB.prepare(
    'INSERT INTO audit_log (at, kind, actor, detail, location) VALUES (?, ?, ?, ?, ?)'
  ).bind(Date.now(), kind, actor ?? null, detail.slice(0, 500), locationOf(req));
}

/** Logging must never break the request being logged. */
export async function audit(env: Env, entry: Entry) {
  try {
    await auditStatement(env, entry).run();
  } catch (err) {
    console.error('Audit write failed', err);
  }
}

export async function auditError(env: Env, detail: string, req?: Request, actor?: string | null) {
  try {
    // A fault that repeats on every request shouldn't fill the database.
    await rateLimit(env, 'audit-errors', 300, 60 * 60_000);
  } catch {
    return;
  }
  await audit(env, { kind: 'error', detail, req, actor });
}

export const purgeAudit = (env: Env) =>
  env.DB.prepare('DELETE FROM audit_log WHERE at < ?').bind(Date.now() - KEEP).run();
