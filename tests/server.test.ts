import { readFile } from 'node:fs/promises';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { purgeExpired } from '../server/auth';
import { addInterval } from '../server/billing';
import { hmacSha512, type Env } from '../server/http';
import { handle } from '../server/index';
import { locationCovers } from '../server/employers';
import { assertPublicUrl, broaden, fromHtml, nhsAdvert, stripHtml } from '../server/jobs';
import { isPublicAddress, publicFetch } from '../server/public-fetch';

const ORIGIN = 'https://app.test';
const PLAN = 'PLN_test';
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run these with `npm test`, which starts the database emulator.');
// A new project name each run starts with an empty database.
const app = initializeApp({ projectId: `demo-test-${Date.now()}` });
const env: Env = {
  db: getFirestore(app),
  PAGE: '',
  SITE_URL: ORIGIN,
  PRO_EMAILS: 'raphael@joinsslabs.com',
  OWNER_EMAIL: 'raphael@joinsslabs.com',
  PAYSTACK_PLAN_CODE: PLAN,
  PAYSTACK_SECRET_KEY: 'sk_test',
  SMTP_HOST: 'mail.test',
  SMTP_PORT: '465',
  SMTP_PASSWORD: 'test',
  EMAIL_FROM: 'Test <x@y.z>',
};
let mail: (string | undefined)[] = [];
let mailError: Error | null = null;
vi.mock('nodemailer', () => ({
  createTransport: () => ({
    sendMail: async ({ text }: { text: string }) => {
      if (mailError) throw mailError;
      mail.push(text.match(/\d{8}/)?.[0]);
    },
  }),
}));

beforeAll(async () => {
  env.PAGE = await readFile('index.html', 'utf8');
});
afterAll(() => deleteApp(app));

beforeEach(() => {
  mail = [];
  mailError = null;
  vi.stubGlobal('fetch', async (url: string) => {
    throw new Error(`unexpected fetch ${url}`);
  });
});

const call = (path: string, init: RequestInit = {}) =>
  handle(new Request(ORIGIN + path, init), env);
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  call(path, { method: 'POST', body: JSON.stringify(body), headers });

let ip = 0;
async function requestCode(email: string) {
  const res = await post('/api/auth/request', { email }, { 'Fastly-Client-IP': `10.0.0.${++ip}` });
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

test('the session cookie survives Firebase Hosting', async () => {
  const res = await post('/api/auth/verify', await requestCode('cookie@test.dev'));
  expect(res.headers.get('Cache-Control')).toContain('private');
  expect(res.headers.get('Set-Cookie')).toMatch(/^__session=[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
});

test('sign-out ends the session on the server', async () => {
  const cookie = await signIn('b@test.dev');
  await post('/api/auth/signout', {}, { Cookie: cookie });
  expect(await me(cookie)).toBeNull();
});

test('code requests are rate limited and cross-site posts refused', async () => {
  const headers = { 'Fastly-Client-IP': '9.9.9.9' };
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
  const until = async () =>
    (await env.db.collection('users').where('email', '==', email).get()).docs[0].get('pro_until');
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
  expect(await theme()).toBe('night');
  const visitor = await signIn('visitor@example.com');
  expect((await post('/api/admin/theme', { theme: 'plum' })).status).toBe(401);
  expect((await post('/api/admin/theme', { theme: 'plum' }, { Cookie: visitor })).status).toBe(403);
  // Paying for Pro does not make someone an admin.
  await hook('charge.success', charge('visitor@example.com', { reference: 'theme-ref' }));
  expect((await post('/api/admin/theme', { theme: 'plum' }, { Cookie: visitor })).status).toBe(403);
  expect(await theme()).toBe('night');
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
  await post('/api/auth/verify', await requestCode('traveller@example.com'), {
    'X-Country-Code': 'NG',
    'X-AppEngine-City': 'Lagos',
  });
  const signins = await get<Log>('/api/admin/audit?kind=signin', owner);
  expect(signins.entries[0]).toMatchObject({
    actor: 'traveller@example.com',
    detail: 'Created an account and signed in',
    location: 'Lagos, Nigeria',
  });

  mailError = Object.assign(new Error('refused'), { code: 'EAUTH', responseCode: 535 });
  await post('/api/auth/request', { email: 'z@example.com' }, { 'Fastly-Client-IP': '8.8.4.4' });
  await post('/api/errors', { message: 'x is undefined', path: '/app' });
  const errors = await get<Log>('/api/admin/audit?kind=error', owner);
  expect(errors.entries[0].detail).toBe('Browser, /app: x is undefined');
  expect(errors.entries[1].detail).toContain('could not send the email (EAUTH)');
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
    if (/boards\/fastly\/jobs\/\d/.test(String(url))) return Response.json({ content: '&lt;p&gt;SQL&lt;/p&gt;&lt;p&gt;We can sponsor visas.&lt;/p&gt;' });
    if (String(url).includes('smartrecruiters')) {
      if (/postings\/s1/.test(String(url))) return Response.json({ jobAd: { sections: { jobDescription: { text: '<p>SQL</p>' } } } });
      const own = String(url).includes('AccorHotel') && String(url).includes('country=ng');
      return Response.json({ content: own ? [{ id: 's1', name: 'Data Engineer, Hotels', company: { name: 'Accor' }, location: { fullLocation: 'Lagos, Nigeria' } }] : [] });
    }
    if (String(url).includes('greenhouse')) {
      const g = (id: number, title: string, name: string) => ({
        id, title, absolute_url: `https://www.fastly.com/${id}`, company_name: 'Fastly', location: { name }, first_published: '2020-01-01T00:00:00Z',
      });
      return Response.json({
        jobs: String(url).includes('fastly')
          ? [g(1, 'Staff Data Engineer', 'Lagos'), g(2, 'Data Engineer, Ads', 'Remote - US'), g(3, 'Recruiter', 'Lagos')]
          : [],
      });
    }
    return Response.json({
      jobs: String(url).includes('jobicy')
        ? [jobicy('Data Engineer II', 'USA'), jobicy('Data Engineer III', 'Anywhere')]
        : String(url).includes('page=1')
          ? [h('Senior Data Engineer'), h('Data Engineer'), h('Office Assistant'), h('Data Engineer, Risk', { expiryDate: now - 1 })]
          : [],
    });
  });
  const res = await call('/api/search-jobs?q=Sr%20Data%20Engineer&country=NG', { headers: { Cookie } });
  const { jobs } = (await res.json()) as { jobs: { title: string; source: string }[] };
  expect(jobs.map((j) => j.title).sort()).toEqual(['Data Engineer III', 'Senior Data Engineer', 'Staff Data Engineer']);
  // The hotel job is neither remote nor sponsored, so it is left out.
  expect(asked.some((u) => u.includes('postings/s1'))).toBe(true);
  expect(jobs.find((j) => j.title.startsWith('Staff'))).toMatchObject({ remote: false, visa: 'stated' });
  expect(jobs.find((j) => j.title.startsWith('Staff'))?.source).toBe('Fastly careers');
  expect(asked.some((u) => u.includes('himalayas') && u.includes('q=Data+Engineer&'))).toBe(true);
  expect(asked.some((u) => u.includes('country=NG'))).toBe(true);
  expect(asked.some((u) => u.includes('nhs.uk'))).toBe(false); // Only for the UK.
  expect((await call('/api/search-jobs?q=x', { headers: { Cookie } })).status).toBe(400);
});

test('before email is set up, only the owner gets a code, and only through the server log', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  env.SMTP_PASSWORD = undefined;
  try {
    const from = { 'Fastly-Client-IP': '10.9.9.9' };
    expect((await post('/api/auth/request', { email: 'someone@example.com' }, from)).status).toBe(503);
    expect(log).not.toHaveBeenCalled();
    const res = await post('/api/auth/request', { email: 'Raphael@joinsslabs.com' }, from);
    const body = await res.text();
    const code = String(log.mock.calls[0][0]).match(/^\[owner sign-in\] (\d{8}) /)![1];
    expect(body).not.toContain(code);
    const { challenge } = JSON.parse(body) as { challenge: string };
    const wrong = code === '00000000' ? '00000001' : '00000000';
    expect((await post('/api/auth/verify', { challenge, code: wrong })).status).toBe(400);
    const ok = await post('/api/auth/verify', { challenge, code });
    expect((await me(ok.headers.get('Set-Cookie')!.split(';')[0]))?.role).toBe('owner');
  } finally {
    env.SMTP_PASSWORD = 'test';
    log.mockRestore();
  }
});

test('pages carry the chosen theme and stay on the main address', async () => {
  const html = await (await call('/app')).text();
  expect(html).toContain('<html data-theme="plum" lang="en">');
  expect(html).toContain('href="/icons/plum.svg"');
  expect(html).toContain('href="/icons/plum.png"');
  expect(html).not.toContain('content="#17153b"');
  // Link previews need full addresses on the site's own domain.
  expect(html).toContain(`property="og:image" content="${ORIGIN}/share-card.jpg"`);
  expect(html).toContain(`property="og:url" content="${ORIGIN}/"`);
  expect((await call('/assets/gone.js')).status).toBe(404);
  expect((await call('/no-such-page')).status).toBe(404);
  // An address that starts with two slashes must not send people to another site.
  expect((await call('//evil.test/')).headers.get('Location')).toBe(`${ORIGIN}//evil.test`);
  const other = await handle(new Request('https://old.test/app?x=1'), env);
  expect([other.status, other.headers.get('Location')]).toEqual([302, `${ORIGIN}/app?x=1`]);
});

test('pasted links cannot reach private networks', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '64:ff9b::a00:1']) {
    expect(isPublicAddress(ip), ip).toBe(false);
  }
  expect(isPublicAddress('8.8.8.8') && isPublicAddress('2606:4700::1111')).toBe(true);
  // A name that resolves to a private address is refused when connecting.
  await expect(
    publicFetch(new URL('http://localhost:8099/'), { signal: AbortSignal.timeout(3000), headers: {} })
  ).rejects.toMatchObject({ cause: { message: 'Not a public address' } });
});

test('parallel guesses cannot beat the attempt limit, and one address gets one account', async () => {
  const guessed = await requestCode('race@test.dev');
  const wrong = guessed.code === '00000000' ? '00000001' : '00000000';
  await Promise.all(Array.from({ length: 8 }, () => post('/api/auth/verify', { ...guessed, code: wrong })));
  expect((await post('/api/auth/verify', guessed)).status).toBe(400);

  const codes = [await requestCode('twin@test.dev'), await requestCode('twin@test.dev')];
  await Promise.all(codes.map((c) => post('/api/auth/verify', c)));
  expect((await env.db.collection('users').where('email', '==', 'twin@test.dev').get()).size).toBe(1);
}, 30_000);

test('the audit log pages without gaps, and clean-up removes only expired records', async () => {
  const batch = env.db.batch();
  // Equal times are the hard case for paging.
  for (let i = 0; i < 60; i++) {
    batch.create(env.db.collection('auditLog').doc(), { at: 5e12, kind: 'billing', actor: null, detail: `n${i}`, location: null });
  }
  batch.set(env.db.doc('rateLimits/old'), { count: 1, expires_at: 1 });
  batch.set(env.db.doc('rateLimits/new'), { count: 1, expires_at: 9e15 });
  await batch.commit();
  const owner = await signIn('raphael@joinsslabs.com');
  type Page = { entries: { id: string; detail: string }[]; more: boolean };
  const one = await get<Page>('/api/admin/audit?kind=billing', owner);
  const two = await get<Page>(`/api/admin/audit?kind=billing&before=${one.entries.at(-1)!.id}`, owner);
  const seen = [...one.entries, ...two.entries].map((e) => e.detail).filter((d) => /^n\d+$/.test(d));
  expect([one.entries.length, one.more, new Set(seen).size, seen.length]).toEqual([50, true, 60, 60]);

  expect(await purgeExpired(env)).toBe(1);
  expect((await env.db.doc('rateLimits/new').get()).exists).toBe(true);
  expect(await get('/api/admin/overview', owner)).toMatchObject({ owner: true, counts: { signIns: expect.any(Number) } });
});

test('employer locations are matched to countries', () => {
  for (const [place, country, yes] of [
    ['Sydney', 'AU', true], ['Remote - US', 'US', true], ['Austin, TX', 'US', true], ['Toronto, ON, CA', 'US', false],
    ['Toronto, ON, CA', 'CA', true], ['Vancouver, Washington, United States', 'CA', false], ['Santa Fe, New Mexico', 'MX', false],
    ['New York City, NY; London, UK', 'GB', true], ['Home based - Worldwide', 'NG', true], ['Remote', 'AU', false], ['Indiana', 'IN', false],
  ] as const) {
    expect([place, country, locationCovers(place, country)]).toEqual([place, country, yes]);
  }
  expect(broaden('Sr Staff Site Reliability Engineer')).toBe('Site Reliability Engineer');
  expect(broaden('Lead')).toBe('Lead');
});

test('NHS adverts lose their repeats and legal notices', () => {
  const part = 'Repair faults on electrical systems across the hospital.';
  expect(nhsAdvert(`Job Advert\n\nJob summary\n\n${part}\n\n${part}\n\nEssential\n\nCertificate of Sponsorship\n\nVisas`)).toBe(
    `Job summary\n\n${part}\n\nEssential`
  );
});

test('a friend’s link counts each new account once and never says who', async () => {
  const invite = async (Cookie: string) => (await (await post('/api/friends/invite', {}, { Cookie })).json()) as { code: string; joined: number };
  const join = async (email: string, via: unknown) => post('/api/auth/verify', { ...(await requestCode(email)), via });
  expect((await post('/api/friends/invite', {})).status).toBe(401);
  const host = await signIn('host@friends.test');
  const [first, second] = await Promise.all([invite(host), invite(host)]);
  expect(first.code).toMatch(/^[a-z2-9]{10}$/);
  expect(second).toEqual(first);
  expect((await invite(await signIn('other@friends.test'))).code).not.toBe(first.code);

  expect((await join('one@friends.test', first.code)).status).toBe(200);
  const waiting = [await requestCode('two@friends.test'), await requestCode('three@friends.test')];
  await Promise.all(waiting.map((w) => post('/api/auth/verify', { ...w, via: first.code })));
  await join('one@friends.test', first.code);
  await join('host@friends.test', first.code);
  expect(await invite(host)).toEqual({ code: first.code, joined: 3 });

  // A broken or made-up code never stops anyone joining.
  for (const [i, bad] of ['zzzzzzzzzz', '../users/x', { a: 1 }, null, 'x'.repeat(5000)].entries()) {
    expect((await join(`bad${i}@friends.test`, bad)).status).toBe(200);
  }
  expect(await invite(host)).toMatchObject({ joined: 3 });
  expect(Object.keys((await env.db.doc(`friendInvites/${first.code}`).get()).data()!).sort()).toEqual(['joined', 'user_id']);
  expect(await me(await signIn('one@friends.test'))).toMatchObject({ pro: false });
});
