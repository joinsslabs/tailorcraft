import type { Firestore } from 'firebase-admin/firestore';

/*
 * Firestore collections. Browsers can't reach any of them (firestore.rules); only this server can.
 *   users/{sha256(email)}   admins/{email}          settings/site
 *   loginCodes/{id}         sessions/{token hash}   rateLimits/{sha256(key)}   auditLog/{auto}
 *   friendInvites/{code}, whose link it is and how many joined, never who
 *   alerts/{user id}        sync/{user id}, locked with a code only the person has
 */

export interface UserDoc {
  email: string;
  created_at: number;
  pro_until: number;
  subscription_status: string | null;
  subscription_code: string | null;
  customer_code: string | null;
  /** Their link for inviting friends, once they've asked for one. */
  invite_code?: string;
}

/** Deletes documents whose `field` is at or before `limit`, in batches Firestore accepts. */
export async function deleteUpTo(db: Firestore, collection: string, field: string, limit: number) {
  let removed = 0;
  for (;;) {
    const { docs } = await db.collection(collection).where(field, '<=', limit).limit(400).get();
    if (!docs.length) return removed;
    const batch = db.batch();
    docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    removed += docs.length;
  }
}
