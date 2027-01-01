import { FieldValue } from 'firebase-admin/firestore';
import { requireUser } from './auth';
import type { UserDoc } from './db';
import { json, type Env } from './http';

/** No 0/O or 1/l, so a link read aloud still works. */
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';

/**
 * Random, not made from the address, because anyone could check a guess at an email against that.
 * 256 divides evenly by 32, so every letter is equally likely.
 */
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => LETTERS[n % 32]).join('');

/** A person's invite link code, made the first time they ask, and how many accounts came from it. */
export async function inviteFriend(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  const userRef = env.db.doc(`users/${user.id}`);
  const result = await env.db.runTransaction(async (tx) => {
    const { invite_code: code } = (await tx.get(userRef)).data() as UserDoc;
    if (code) return { code, joined: ((await tx.get(env.db.doc(`friendInvites/${code}`))).data()?.joined as number) ?? 0 };
    const fresh = newCode();
    tx.create(env.db.doc(`friendInvites/${fresh}`), { user_id: user.id, joined: 0 });
    tx.update(userRef, { invite_code: fresh });
    return { code: fresh, joined: 0 };
  });
  return json(result);
}

/** Adds one to the total behind a link. Never stops anyone joining: a bad code or a failed count is just not counted. */
export async function countFriend(env: Env, via: unknown): Promise<boolean> {
  if (typeof via !== 'string' || !/^[a-z2-9]{10}$/.test(via)) return false;
  return env.db.doc(`friendInvites/${via}`).update({ joined: FieldValue.increment(1) }).then(
    () => true,
    () => false
  );
}
