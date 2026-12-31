import { audit, auditError } from './audit';
import { isPro, requireUser } from './auth';
import type { UserDoc } from './db';
import { HttpError, hmacSha512, json, rateLimit, readJson, safeEqual, sha256, type Env } from './http';

const DAY = 24 * 60 * 60_000;
/** Leeway so access doesn't lapse while a renewal charge is being processed. */
const GRACE = 2 * DAY;

interface Plan {
  plan_code?: string;
  name?: string;
  amount?: number;
  currency?: string;
  interval?: string;
}

interface Charge {
  status?: string;
  reference?: string;
  paid_at?: string | null;
  plan?: Plan | string | null;
  plan_object?: Plan | null;
  metadata?: { user_id?: string } | string | null;
  customer?: { email?: string; customer_code?: string };
}

interface Subscription {
  subscription_code?: string;
  status?: string;
  plan?: Plan;
  customer?: { email?: string; customer_code?: string };
}

const configured = (env: Env) => Boolean(env.PAYSTACK_SECRET_KEY && env.PAYSTACK_PLAN_CODE);

async function paystack<T>(env: Env, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  const body = (await res.json().catch(() => null)) as { status?: boolean; data?: T; message?: string } | null;
  if (!res.ok || !body?.status || !body.data) {
    console.error('Paystack error', path.split('?')[0], res.status, body?.message);
    throw new HttpError(502, 'The payment provider is not responding. Please try again.');
  }
  return body.data;
}

const getPlan = (env: Env) =>
  paystack<Plan>(env, `/plan/${encodeURIComponent(env.PAYSTACK_PLAN_CODE)}`);

export function addInterval(from: number, interval: string | undefined): number {
  const d = new Date(from);
  const months: Record<string, number> = { monthly: 1, quarterly: 3, biannually: 6, annually: 12 };
  if (interval === 'hourly') return from + 60 * 60_000;
  if (interval === 'daily') return from + DAY;
  if (interval === 'weekly') return from + 7 * DAY;
  const n = months[interval ?? ''];
  if (!n) return from;
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

async function userRef(env: Env, id: string) {
  const doc = await env.db.doc(`users/${id}`).get();
  return doc.exists ? doc.ref : null;
}

async function findUsers(env: Env, field: 'customer_code' | 'subscription_code', value: string) {
  return (await env.db.collection('users').where(field, '==', value).get()).docs.map((d) => d.ref);
}

/** Records a successful charge on our plan. Safe to replay: the date derives from paid_at. */
async function creditCharge(env: Env, charge: Charge): Promise<boolean> {
  if (charge.status !== 'success' || !charge.paid_at) return false;
  const plan = charge.plan_object?.plan_code
    ? charge.plan_object
    : typeof charge.plan === 'object'
      ? charge.plan
      : { plan_code: charge.plan };
  if (plan?.plan_code !== env.PAYSTACK_PLAN_CODE) return false;

  const interval = plan.interval ?? (await getPlan(env)).interval;
  const paidUntil = addInterval(Date.parse(charge.paid_at), interval) + GRACE;
  const userId = typeof charge.metadata === 'object' ? charge.metadata?.user_id : undefined;
  const customer = charge.customer?.customer_code ?? '';
  const email = (charge.customer?.email ?? '').toLowerCase();

  const ref =
    (userId && /^[\da-f]{64}$/.test(userId) && (await userRef(env, userId))) ||
    (customer && (await findUsers(env, 'customer_code', customer))[0]) ||
    (email && (await userRef(env, await sha256(email)))) ||
    null;
  const user =
    ref &&
    (await env.db.runTransaction(async (tx) => {
      const current = (await tx.get(ref)).data() as UserDoc;
      const pro_until = Math.max(current.pro_until, paidUntil);
      tx.update(ref, { pro_until, customer_code: customer || current.customer_code });
      return { email: current.email, pro_until };
    }));
  if (!user) {
    await auditError(env, `Payment ${charge.reference} matched no account. Check it in Paystack.`);
    return false;
  }
  await audit(env, {
    kind: 'billing',
    actor: user.email,
    detail: `Payment ${charge.reference} received. Pro until ${new Date(user.pro_until).toISOString().slice(0, 10)}`,
  });
  return true;
}

export async function planInfo(env: Env): Promise<Response> {
  if (!configured(env)) return json({ plan: null });
  const { amount, currency, interval } = await getPlan(env);
  return json({ plan: { amount, currency, interval } }, 200, {
    'Cache-Control': 'public, max-age=600',
  });
}

export async function checkout(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  if (isPro(env, user)) throw new HttpError(409, 'Your account already has Pro.', 'already_pro');
  if (!configured(env)) {
    throw new HttpError(503, 'Subscriptions are not open yet. Please check back soon.');
  }
  await rateLimit(env, `checkout:${user.id}`, 10, 60 * 60_000);
  const plan = await getPlan(env);
  const data = await paystack<{ authorization_url: string }>(env, '/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email: user.email,
      amount: plan.amount,
      currency: plan.currency,
      plan: env.PAYSTACK_PLAN_CODE,
      callback_url: `${new URL(req.url).origin}/app?checkout=done`,
      metadata: { user_id: user.id },
    }),
  });
  return json({ url: data.authorization_url });
}

/** Called when the customer returns from Paystack, so Pro doesn't have to wait for the webhook. */
export async function confirm(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  await rateLimit(env, `confirm:${user.id}`, 30, 60 * 60_000);
  const { reference } = await readJson(req);
  if (typeof reference !== 'string' || !/^[\w.=-]{1,100}$/.test(reference)) {
    throw new HttpError(400, 'Missing payment reference.');
  }
  if (!configured(env)) throw new HttpError(503, 'Subscriptions are not open yet.');
  const charge = await paystack<Charge>(env, `/transaction/verify/${encodeURIComponent(reference)}`);
  return json({ credited: await creditCharge(env, charge) });
}

export async function manage(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  if (!user.subscription_code || !configured(env)) {
    throw new HttpError(404, 'There is no subscription on this account.');
  }
  const data = await paystack<{ link: string }>(
    env,
    `/subscription/${encodeURIComponent(user.subscription_code)}/manage/link`
  );
  return json({ url: data.link });
}

export async function webhook(req: Request, env: Env): Promise<Response> {
  if (!configured(env)) throw new HttpError(503, 'Not configured.');
  const raw = await req.text();
  const signature = req.headers.get('x-paystack-signature') ?? '';
  if (!safeEqual(signature, await hmacSha512(env.PAYSTACK_SECRET_KEY!, raw))) {
    throw new HttpError(401, 'Bad signature.');
  }
  const { event, data } = JSON.parse(raw) as { event: string; data: unknown };

  if (event === 'charge.success') {
    await creditCharge(env, data as Charge);
  } else if (event === 'subscription.create') {
    const sub = data as Subscription;
    if (sub.plan?.plan_code === env.PAYSTACK_PLAN_CODE && sub.subscription_code) {
      const customer = sub.customer?.customer_code ?? '';
      const actor = sub.customer?.email?.toLowerCase();
      const ref =
        (actor && (await userRef(env, await sha256(actor)))) ||
        (customer && (await findUsers(env, 'customer_code', customer))[0]);
      if (ref) {
        await ref.update({
          subscription_code: sub.subscription_code,
          subscription_status: 'active',
          ...(customer && { customer_code: customer }),
        });
        await audit(env, { kind: 'billing', actor, detail: 'Subscription started' });
      } else await auditError(env, `Subscription ${sub.subscription_code} matched no account. Check it in Paystack.`);
    }
  } else if (event === 'subscription.not_renew' || event === 'subscription.disable') {
    // Access already paid for runs to pro_until; only the renewal stops.
    const sub = data as Subscription;
    const ended = event === 'subscription.disable';
    const [ref] = sub.subscription_code
      ? await findUsers(env, 'subscription_code', sub.subscription_code)
      : [];
    if (ref) {
      await ref.update({ subscription_status: ended ? 'ended' : 'cancelling' });
      await audit(env, {
        kind: 'billing',
        actor: (await ref.get()).get('email'),
        detail: ended ? 'Subscription ended' : 'Subscription set to not renew',
      });
    }
  }
  return json({ ok: true });
}
