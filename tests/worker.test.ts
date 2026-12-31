import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { addInterval } from '../worker/billing';
import { hmacSha512, type Env } from '../worker/http';
import worker from '../worker/index';
import { assertPublicUrl, fromHtml, stripHtml } from '../worker/jobs';

const ORIGIN = 'https://app.test';
const PLAN = 'PLN_test';
let env: Env;
let dispose: () => Promise<void>;
let mail: string[] = [];

beforeAll(async () => {
  const proxy = await getPlatformProxy<Env>({ persist: false });
  dispose = proxy.dispose;
  env = {
    DB: proxy.env.DB,
    ASSETS: { fetch: async () => new Response('<html></html>') } as unknown as Fetcher,
    PRO_EMAILS: 'raphael@joinsslabs.com',
    OWNER_EMAIL: 'raphael@joinsslabs.com',
    PAYSTACK_PLAN_CODE: PLAN,
    PAYSTACK_SECRET_KEY: 'sk_test',
    RESEND_API_KEY: 're_test',
    EMAIL_FROM: 'x@y.z',
  };
  const sql = ['0001_init', '0002_admin']
    .map((f) => readFileSync(`migrations/${f}.sql`, 'utf8'))
    .join('\n')
    .replace(/^--.*$/gm, '');
  for (const stmt of sql.split(';').filter((s) => s.trim())) await env.DB.prepare(stmt).run();
}, 30_000);
afterAll(() => dispose());

beforeEach(() => {
  mail = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!String(url).startsWith('https://api.resend.com')) throw new Error(`unexpected fetch ${url}`);
    mail.push(JSON.parse(String(init.body)).text.match(/\d{8}/)?.[0]);
    return new Response('{}');
  });
});

const ctx = {} as ExecutionContext;
const call = (path: string, init: RequestInit = {}) =>
  worker.fetch!(new Request(ORIGIN + path, init) as never, env, ctx) as Promise<Response>;
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  call(path, { method: 'POST', body: JSON.stringify(body), headers });

let ip = 0;
async function requestCode(email: string) {
  const res = await post('/api/auth/request', { email }, { 'CF-Connecting-IP': `10.0.0.${++ip}` });
  return { challenge: ((await res.json()) as { challenge: string }).challenge, code: mail.at(-1)! };
}
async function signIn(email: string) {
  const res = await post('/api/auth/verify', await requestCode(email));
  return res.headers.get('Set-Cookie')!.split(';')[0];
}
const me = async (Cookie: string) =>
  ((await (await call('/api/me', { headers: { Cookie } })).json()) as { user: { pro: boolean; role: string | null } | null }).user;

async function hook(event: string, data: unknown, secret = 'sk_test') {
  const raw = JSON.stringify({ event, data });
  return call('/api/billing/webhook', {
    method: 'POST',
    body: raw,
    headers: { 'x-paystack-signature': await hmacSha512(secret, raw) },
  });
}
const charge = (email: string, over = {}) => ({
  status: 'success',
  reference: 'ref',
  paid_at: new Date().toISOString(),
  plan: { plan_code: PLAN, interval: 'monthly' },
  customer: { email, customer_code: `CUS_${email}` },
  ...over,
});

test('only the comped account is Pro without paying', async () => {
  const raphael = await signIn('Raphael@JoinssLabs.com');
  const other = await signIn('raphael@joinsslabs.co');
  expect((await me(raphael))?.pro).toBe(true);
  expect((await me(other))?.pro).toBe(false);
  const status = async (headers: Record<string, string>) =>
    (await call('/api/autofill-script', { headers })).status;
  expect(await status({ Cookie: raphael })).toBe(200);
  expect(await status({ Cookie: other })).toBe(402);
  expect(await status({})).toBe(401);
});

test('codes are single use and lock after five wrong guesses', async () => {
  const used = await requestCode('a@test.dev');
  expect((await post('/api/auth/verify', used)).status).toBe(200);
  expect((await post('/api/auth/verify', used)).status).toBe(400);

  const guessed = await requestCode('a@test.dev');
  const wrong = guessed.code === '00000000' ? '00000001' : '00000000';
  for (let i = 0; i < 5; i++) await post('/api/auth/verify', { ...guessed, code: wrong });
  expect((await post('/api/auth/verify', guessed)).status).toBe(400);
});

test('sign-out ends the session on the server', async () => {
  const cookie = await signIn('b@test.dev');
  await post('/api/auth/signout', {}, { Cookie: cookie });
  expect(await me(cookie)).toBeNull();
});

test('code requests are rate limited and cross-site posts refused', async () => {
  const headers = { 'CF-Connecting-IP': '9.9.9.9' };
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await post('/api/auth/request', { email: 'c@test.dev' }, headers)).status);
  expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  expect((await post('/api/auth/request', { email: 'c@test.dev' }, { Origin: 'https://evil.test' })).status).toBe(403);
});

test('a paid charge grants Pro; forged, failed and foreign ones do not', async () => {
  const email = 'payer@test.dev';
  const cookie = await signIn(email);
  expect((await hook('charge.success', charge(email), 'wrong')).status).toBe(401);
  await hook('charge.success', charge(email, { status: 'failed' }));
  await hook('charge.success', charge(email, { plan: { plan_code: 'PLN_other', interval: 'annually' } }));
  await hook('charge.success', charge(email, { plan: {} }));
  await hook('charge.success', charge(email, { paid_at: '2020-01-01T00:00:00Z' }));
  expect((await me(cookie))?.pro).toBe(false);

  const paid = charge(email);
  const until = () =>
    env.DB.prepare('SELECT pro_until FROM users WHERE email = ?').bind(email).first<number>('pro_until');
  await hook('charge.success', paid);
  expect((await me(cookie))?.pro).toBe(true);
  const first = await until();
  await hook('charge.success', paid);
  expect(await until()).toBe(first);

  // Cancelling stops renewal but keeps the period already paid for.
  await hook('subscription.create', { subscription_code: 'SUB_1', plan: { plan_code: PLAN }, customer: paid.customer });
  await hook('subscription.disable', { subscription_code: 'SUB_1' });
  expect(await me(cookie)).toMatchObject({ pro: true, subscription: { status: 'ended' } });
});

test('billing periods clamp to the end of short months', () => {
  const iso = (d: string, i: string) => new Date(addInterval(Date.parse(d), i)).toISOString().slice(0, 10);
  expect(iso('2027-01-31T00:00:00Z', 'monthly')).toBe('2027-02-28');
  expect(iso('2026-12-15T00:00:00Z', 'annually')).toBe('2027-12-15');
});

test('job links must be public web addresses', () => {
  for (const bad of ['http://127.0.0.1/', 'http://[::1]/', 'http://localhost/', 'http://2130706433/', 'file:///etc/passwd', 'http://a.internal/', 'https://u:p@x.com/', 'http://x.com:8080/']) {
    expect(() => assertPublicUrl(bad), bad).toThrow();
  }
  expect(assertPublicUrl('https://jobs.lever.co/a/b').hostname).toBe('jobs.lever.co');
});

test('escaped HTML and JSON-LD postings become clean text', () => {
  expect(stripHtml('&lt;p&gt;R&amp;amp;D&lt;/p&gt;&lt;li&gt;SQL&lt;/li&gt;')).toBe('R&D\n\n- SQL');
  const html = `<script type="application/ld+json">{"@graph":[{"@type":"JobPosting","title":"Analyst","hiringOrganization":{"name":"Acme"},"description":"<p>Know SQL</p>"}]}</script>`;
  expect(fromHtml(html)).toMatchObject({ title: 'Analyst — Acme', description: 'Analyst — Acme\n\nKnow SQL' });
});

test('only the admin can change the site theme, and everyone gets it', async () => {
  const theme = async () => ((await (await call('/api/me')).json()) as { theme: string }).theme;
  expect(await theme()).toBe('royal');
  const visitor = await signIn('visitor@example.com');
  expect((await post('/api/admin/theme', { theme: 'plum' })).status).toBe(401);
  expect((await post('/api/admin/theme', { theme: 'plum' }, { Cookie: visitor })).status).toBe(403);
  // Paying for Pro does not make someone an admin.
  await hook('charge.success', charge('visitor@example.com', { reference: 'theme-ref' }));
  expect((await post('/api/admin/theme', { theme: 'plum' }, { Cookie: visitor })).status).toBe(403);
  expect(await theme()).toBe('royal');
  const admin = await signIn('raphael@joinsslabs.com');
  expect((await post('/api/admin/theme', { theme: '"><script>' }, { Cookie: admin })).status).toBe(400);
  expect((await post('/api/admin/theme', { theme: 'plum' }, { Cookie: admin })).status).toBe(200);
  expect(await theme()).toBe('plum');
});

const get = async <T>(path: string, Cookie = '') =>
  (await (await call(path, { headers: { Cookie } })).json()) as T;
type Log = { entries: { kind: string; actor: string | null; detail: string; location: string | null }[] };

test('only the owner invites admins, and removal takes effect at once', async () => {
  const owner = await signIn('raphael@joinsslabs.com');
  const helper = await signIn('helper@example.com');
  const status = async (Cookie: string) => (await call('/api/admin/audit', { headers: { Cookie } })).status;
  expect(await status('')).toBe(401);
  expect(await status(helper)).toBe(403);
  expect((await post('/api/admin/invite', { email: 'helper@example.com' }, { Cookie: helper })).status).toBe(403);

  const invite = await post('/api/admin/invite', { email: ' Helper@Example.com ' }, { Cookie: owner });
  expect(await invite.json()).toEqual({ email: 'helper@example.com', emailed: true });
  expect(await status(helper)).toBe(200);
  // Managing the site doesn't include Pro, inviting others or removing them.
  expect(await me(helper)).toMatchObject({ role: 'admin', pro: false });
  expect((await post('/api/admin/invite', { email: 'x@example.com' }, { Cookie: helper })).status).toBe(403);
  expect((await post('/api/admin/remove', { email: 'helper@example.com' }, { Cookie: helper })).status).toBe(403);

  await post('/api/admin/remove', { email: 'helper@example.com' }, { Cookie: owner });
  expect(await status(helper)).toBe(403);
  const { entries } = await get<Log>('/api/admin/audit?kind=admin', owner);
  expect(entries.slice(0, 2).map((e) => e.detail)).toEqual([
    'Removed helper@example.com as an admin',
    'Invited helper@example.com as an admin',
  ]);
});

test('maintenance mode pauses the app for everyone but admins', async () => {
  const owner = await signIn('raphael@joinsslabs.com');
  await post('/api/admin/maintenance', { on: true, message: 'Back at noon' }, { Cookie: owner });
  const paused = await call('/api/fetch-job?url=nope');
  expect(paused.status).toBe(503);
  expect(await paused.json()).toEqual({ error: 'Back at noon', code: 'maintenance' });
  expect((await call('/api/autofill-script', { headers: { Cookie: owner } })).status).toBe(200);
  expect(await get('/api/me')).toMatchObject({ maintenance: 'Back at noon' });
  await post('/api/admin/maintenance', { on: false }, { Cookie: owner });
  // Open again, so the usual sign-in check answers.
  expect((await call('/api/fetch-job?url=nope')).status).toBe(401);
});

test('sign-ins are logged with their location, and errors are logged', async () => {
  const owner = await signIn('raphael@joinsslabs.com');
  const body = JSON.stringify(await requestCode('traveller@example.com'));
  const req = new Request(`${ORIGIN}/api/auth/verify`, { method: 'POST', body });
  Object.defineProperty(req, 'cf', { value: { city: 'Lagos', region: 'Lagos', country: 'NG' } });
  await worker.fetch!(req as never, env, ctx);
  const signins = await get<Log>('/api/admin/audit?kind=signin', owner);
  expect(signins.entries[0]).toMatchObject({
    actor: 'traveller@example.com',
    detail: 'Created an account and signed in',
    location: 'Lagos, Lagos, NG',
  });

  vi.stubGlobal('fetch', async () => new Response('no', { status: 422 }));
  await post('/api/auth/request', { email: 'z@example.com' }, { 'CF-Connecting-IP': '8.8.4.4' });
  await post('/api/errors', { message: 'x is undefined', path: '/app' });
  const errors = await get<Log>('/api/admin/audit?kind=error', owner);
  expect(errors.entries[0].detail).toBe('Browser, /app: x is undefined');
  expect(errors.entries[1].detail).toContain('email service error 422');
});

test('job search drops unrelated, expired and repeated listings, and respects country', async () => {
  const Cookie = await signIn('raphael@joinsslabs.com');
  const now = Date.now() / 1000;
  const h = (title: string, over = {}) => ({
    title, companyName: 'Acme', description: '<p>SQL</p>', guid: title, applicationLink: `https://himalayas.app/${title.length}`,
    locationRestrictions: ['Nigeria'], pubDate: now - 86400, expiryDate: now + 86400, ...over,
  });
  const jobicy = (jobTitle: string, jobGeo: string) => ({
    id: jobTitle, url: 'https://jobicy.com/j', jobTitle, companyName: jobTitle, jobGeo, jobDescription: 'x', pubDate: new Date().toISOString(),
  });
  const asked: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(String(url));
    return Response.json({
      jobs: String(url).includes('jobicy')
        ? [jobicy('Data Engineer II', 'USA'), jobicy('Data Engineer III', 'Anywhere')]
        : String(url).includes('page=1')
          ? [h('Senior Data Engineer'), h('Data Engineer'), h('Office Assistant'), h('Data Engineer, Risk', { expiryDate: now - 1 })]
          : [],
    });
  });
  const res = await call('/api/search-jobs?q=data%20engineer&country=NG', { headers: { Cookie } });
  const { jobs } = (await res.json()) as { jobs: { title: string; source: string }[] };
  expect(jobs.map((j) => j.title).sort()).toEqual(['Data Engineer III', 'Senior Data Engineer']);
  expect(asked.some((u) => u.includes('country=NG'))).toBe(true);
  expect((await call('/api/search-jobs?q=x', { headers: { Cookie } })).status).toBe(400);
});
