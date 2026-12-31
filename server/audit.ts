import type { WriteBatch } from 'firebase-admin/firestore';
import { deleteUpTo } from './db';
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

/** Approximate place Google derives from the IP address, often just the country. The address itself is not stored. */
function locationOf(req?: Request): string | null {
  const read = (...names: string[]) => names.map((n) => req?.headers.get(n)).find((v) => v && !/^(\?|zz)$/i.test(v));
  const code = read('X-Country-Code', 'X-AppEngine-Country');
  let country = code;
  try {
    if (code) country = new Intl.DisplayNames('en', { type: 'region' }).of(code.toUpperCase());
  } catch {
    // Not a country code. Keep what was sent.
  }
  return [read('X-AppEngine-City'), country].filter(Boolean).join(', ').slice(0, 100) || null;
}

/** Adds the entry to a batch, so a change and its log entry succeed or fail together. */
export function auditInBatch(env: Env, batch: WriteBatch, { kind, detail, actor, req }: Entry) {
  batch.create(env.db.collection('auditLog').doc(), {
    at: Date.now(),
    kind,
    actor: actor ?? null,
    detail: detail.slice(0, 500),
    location: locationOf(req),
  });
}

/** Logging must never break the request being logged. */
export async function audit(env: Env, entry: Entry) {
  try {
    const batch = env.db.batch();
    auditInBatch(env, batch, entry);
    await batch.commit();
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

export const purgeAudit = (env: Env) => deleteUpTo(env.db, 'auditLog', 'at', Date.now() - KEEP);
