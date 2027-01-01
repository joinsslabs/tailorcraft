import { requirePro, requireUser } from './auth';
import { HttpError, json, rateLimit, readJson, type Env } from './http';

const HOUR = 60 * 60_000;
/** A Firestore document holds 1 MiB. This leaves room for the other fields. */
const MAX_BYTES = 1_000_000;

/** One locked copy of a person's work. The key is their sync code, which never reaches this server. */
interface SyncDoc {
  /** Changes when someone starts sync afresh, so older devices know their code no longer applies. */
  vault: string;
  /** Goes up by one with every save, so a device can't overwrite a change it hasn't seen. */
  rev: number;
  data: Uint8Array;
  updated_at: number;
}

const syncDoc = (env: Env, userId: string) => env.db.doc(`sync/${userId}`);

export async function getSync(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  await rateLimit(env, `sync-read:${user.id}`, 1000, HOUR);
  const params = new URL(req.url).searchParams;
  const ref = syncDoc(env, user.id);
  const head = (await env.db.getAll(ref, { fieldMask: ['vault', 'rev'] }))[0].data() as Pick<SyncDoc, 'vault' | 'rev'> | undefined;
  if (!head) return json({ vault: null, rev: 0 });
  // Most checks find nothing new, so the work itself is only sent when it has changed.
  if (params.has('peek') || (params.get('vault') === head.vault && params.get('rev') === String(head.rev))) return json(head);
  const doc = (await ref.get()).data() as SyncDoc | undefined;
  if (!doc) return json({ vault: null, rev: 0 });
  return json({ vault: doc.vault, rev: doc.rev, data: Buffer.from(doc.data).toString('base64') });
}

export async function saveSync(req: Request, env: Env): Promise<Response> {
  const user = await requirePro(req, env);
  await rateLimit(env, `sync-write:${user.id}`, 600, HOUR);
  const { vault, rev, data } = await readJson(req);
  if (typeof vault !== 'string' || !/^[0-9a-f-]{36}$/.test(vault) || !Number.isSafeInteger(rev) || typeof data !== 'string' || !data) {
    throw new HttpError(400, 'Invalid request body.');
  }
  const bytes = Buffer.from(data, 'base64');
  if (bytes.length > MAX_BYTES) {
    throw new HttpError(413, 'You have more saved than sync can hold. Delete some old applications or saved jobs, then try again.', 'sync_full');
  }
  const ref = syncDoc(env, user.id);
  const next = await env.db.runTransaction(async (tx) => {
    const now = (await tx.get(ref)).data() as SyncDoc | undefined;
    if (now ? now.vault !== vault || now.rev !== rev : rev !== 0) return null;
    const doc: SyncDoc = { vault, rev: (rev as number) + 1, data: bytes, updated_at: Date.now() };
    tx.set(ref, doc);
    return doc.rev;
  });
  if (next === null) throw new HttpError(409, 'Another device saved first.', 'sync_conflict');
  return json({ vault, rev: next });
}

/** Open to everyone, so people whose Pro has ended can still remove their copy. */
export async function deleteSync(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  await syncDoc(env, user.id).delete();
  return json({ ok: true });
}
