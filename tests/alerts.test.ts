import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import { nextMorning, sendDueAlerts, writeEmail } from '../server/alerts';
import { sha256, type Env } from '../server/http';
import { handle } from '../server/index';

const ORIGIN = 'https://app.test';
const DAY = 86_400_000;
const app = initializeApp({ projectId: `demo-alerts-${Date.now()}` }, 'alerts');
const env = {
  db: getFirestore(app), PAGE: '', SITE_URL: ORIGIN, PRO_EMAILS: '', OWNER_EMAIL: 'owner@test.dev', PAYSTACK_PLAN_CODE: '',
  SMTP_HOST: 'mail.test', SMTP_PORT: '465', SMTP_PASSWORD: 'test', EMAIL_FROM: 'Test <x@y.z>',
} as Env;

interface Mail { to: string; subject: string; text: string; html: string; headers: Record<string, string> }
const state = vi.hoisted(() => ({ mail: [] as unknown[], fail: false, jobs: [] as unknown[], searches: 0 }));
const mail = () => state.mail as Mail[];
vi.mock('nodemailer', () => ({
  createTransport: () => ({
    sendMail: async (m: unknown) => {
      if (state.fail) throw new Error('down');
      state.mail.push(m);
    },
  }),
}));
vi.mock('../server/jobs', async (original) => ({
  ...(await original<object>()),
  findJobs: async () => {
    state.searches++;
    return state.jobs;
  },
}));

const job = (id: string, over = {}) => ({
  id, title: `Nurse ${id}`, company: 'Trust', location: 'Leeds', url: `https://jobs.test/${id}`, description: 'long', source: 'NHS Jobs',
  sourceUrl: '', salary: '', remote: false, visa: 'stated', postedAt: Date.now(), relevance: 1, ...over,
});

/** A signed-in person, without going through an email code. */
async function person(name: string, pro = true) {
  const email = `${name}@test.dev`;
  const id = await sha256(email);
  await env.db.doc(`users/${id}`).set({
    email, created_at: 0, pro_until: pro ? Date.now() + 30 * DAY : 0, subscription_status: null, subscription_code: null, customer_code: null,
  });
  await env.db.doc(`sessions/${await sha256(name)}`).set({ user_id: id, expires_at: Date.now() + DAY });
  const call = (path: string, body?: unknown) =>
    handle(new Request(ORIGIN + path, { method: body ? 'POST' : 'GET', headers: { Cookie: `__session=${name}` }, body: body && JSON.stringify(body) }), env);
  const ref = env.db.doc(`alerts/${id}`);
  return { id, email, call, ref, due: () => ref.update({ next_at: Date.now() - 1 }), doc: async () => (await ref.get()).data()! };
}
const nurse = { q: 'Nurse', country: 'GB', place: 'any' };
const on = (searches: unknown[] = [nurse], over = {}) => ({ searches, every: 'day', on: true, zone: 'Europe/London', ...over });

beforeEach(async () => {
  Object.assign(state, { mail: [], fail: false, jobs: [], searches: 0 });
  for (const { ref } of (await env.db.collection('alerts').get()).docs) await ref.delete();
});
afterAll(() => deleteApp(app));

test('the next morning is 7am where the person lives', () => {
  const friday = Date.parse('2027-01-01T10:00:00Z');
  expect(new Date(nextMorning(friday, 'Africa/Lagos', 'day')).toISOString()).toBe('2027-01-02T06:00:00.000Z');
  expect(new Date(nextMorning(friday, 'America/New_York', 'day')).toISOString()).toBe('2027-01-01T12:00:00.000Z');
  expect(new Date(nextMorning(friday, 'Europe/London', 'week')).toISOString()).toBe('2027-01-04T07:00:00.000Z');
  // India is half an hour off the hour.
  expect(new Date(nextMorning(friday, 'Asia/Kolkata', 'day')).toISOString()).toBe('2027-01-02T02:00:00.000Z');
  const seven = Date.parse('2027-01-01T07:04:00Z');
  expect(new Date(nextMorning(seven, 'Europe/London', 'day')).toISOString()).toBe('2027-01-02T07:00:00.000Z');
});

test('only Pro accounts can turn alerts on, and input is checked', async () => {
  const free = await person('free', false);
  expect((await free.call('/api/alerts', on())).status).toBe(402);
  expect((await free.call('/api/alerts', on([nurse], { on: false }))).status).toBe(200);
  const pro = await person('checks');
  expect((await pro.call('/api/alerts', on([{ ...nurse, country: 'Britain' }]))).status).toBe(400);
  expect((await pro.call('/api/alerts', on([{ ...nurse, q: 'x' }]))).status).toBe(400);
  expect((await pro.call('/api/alerts', on('abcdef'.split('').map((q) => ({ ...nurse, q: q + q }))))).status).toBe(400);
  const saved = await (await pro.call('/api/alerts', on([nurse, { ...nurse, q: 'nurse' }], { zone: 'Not/AZone' }))).json();
  expect(saved).toMatchObject({ searches: [nurse], every: 'day', canEmail: true });
  expect(JSON.stringify(saved)).not.toMatch(/stop_key|seen/);
});

test('sends each new job once, and nothing when nothing is new', async () => {
  const p = await person('daily');
  await p.call('/api/alerts', on());
  state.jobs = [job('a'), job('old', { postedAt: Date.now() - 5 * DAY }), job('undated', { postedAt: 0 })];
  expect(await sendDueAlerts(env)).toBe(0); // not due yet
  await p.due();
  expect(await sendDueAlerts(env)).toBe(1);
  expect(mail()[0]).toMatchObject({ to: p.email, subject: '1 new job for Nurse' });
  expect(mail()[0].text).toContain('https://jobs.test/a');
  expect(mail()[0].text).not.toMatch(/Nurse old|Nurse undated/);
  expect((await p.doc()).next_at).toBeGreaterThan(Date.now());

  await p.due();
  expect(await sendDueAlerts(env)).toBe(0);
  state.jobs = [...state.jobs, job('b'), job('undated2', { postedAt: 0 })];
  await p.due();
  expect(await sendDueAlerts(env)).toBe(1);
  expect(mail()).toHaveLength(2);
  expect(mail()[1].text).toMatch(/Nurse b[\s\S]*Nurse undated2/);
  expect(mail()[1].text).not.toContain('Nurse a,');
});

test('follows the remote or visa choice, and shares one search between people', async () => {
  const [a, b] = [await person('one'), await person('two')];
  await a.call('/api/alerts', on([{ ...nurse, place: 'remote' }]));
  await b.call('/api/alerts', on());
  state.jobs = [job('v'), job('r', { remote: true, visa: undefined })];
  await Promise.all([a.due(), b.due()]);
  expect(await sendDueAlerts(env)).toBe(2);
  expect(state.searches).toBe(1);
  expect(mail().find((m) => m.to === a.email)?.text).not.toContain('Nurse v');
  expect(mail().find((m) => m.to === b.email)?.subject).toBe('2 new jobs for Nurse');
});

test('a failed email is tried again with the same jobs', async () => {
  const p = await person('retry');
  await p.call('/api/alerts', on());
  state.jobs = [job('a')];
  state.fail = true;
  await p.due();
  expect(await sendDueAlerts(env)).toBe(0);
  const { next_at, seen } = await p.doc();
  expect(next_at - Date.now()).toBeLessThan(3_600_000);
  expect(seen).toEqual([]);
  state.fail = false;
  await p.due();
  expect(await sendDueAlerts(env)).toBe(1);
});

test('two runs at once send one email', async () => {
  const p = await person('race');
  await p.call('/api/alerts', on());
  state.jobs = [job('a')];
  await p.due();
  await Promise.all([sendDueAlerts(env), sendDueAlerts(env)]);
  expect(mail()).toHaveLength(1);
});

test('nothing is sent after Pro ends or during maintenance', async () => {
  const p = await person('lapsed');
  await p.call('/api/alerts', on());
  state.jobs = [job('a')];
  await env.db.doc(`users/${p.id}`).update({ pro_until: 0 });
  await p.due();
  expect(await sendDueAlerts(env)).toBe(0);
  await env.db.doc(`users/${p.id}`).update({ pro_until: Date.now() + DAY });
  await env.db.doc('settings/site').set({ maintenance: 'Back soon' });
  await p.due();
  expect(await sendDueAlerts(env)).toBe(0);
  await env.db.doc('settings/site').delete();
  expect(await sendDueAlerts(env)).toBe(1);
});

test('the stop link asks first, then works without signing in', async () => {
  const p = await person('stop');
  await p.call('/api/alerts', on());
  state.jobs = [job('a')];
  await p.due();
  await sendDueAlerts(env);
  const link = mail()[0].headers['List-Unsubscribe'].slice(1, -1);
  expect(mail()[0].headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  expect(mail()[0].text).toContain(link);
  const visit = (url: string, method = 'GET') => handle(new Request(url, { method }), env);
  expect(await (await visit(link)).text()).toContain('Turn off job alerts?');
  expect((await p.doc()).next_at).not.toBeNull();
  expect((await visit(link.replace(/key=.*/, 'key=wrong'), 'POST')).status).toBe(404);
  expect((await visit(link, 'POST')).status).toBe(200);
  expect(await p.doc()).toMatchObject({ next_at: null, searches: [{ q: 'Nurse' }] });
});

test('a sample sends now and doesn’t use up new jobs', async () => {
  const p = await person('sample');
  expect((await p.call('/api/alerts/sample', {})).status).toBe(400);
  await p.call('/api/alerts', on());
  state.jobs = [job('a', { postedAt: Date.now() - 20 * DAY })];
  expect((await p.call('/api/alerts/sample', {})).status).toBe(200);
  expect(mail()[0].subject).toMatch(/^Sample: /);
  expect((await p.doc()).seen).toEqual([]);
});

test('advert text can’t add its own markup to an email', () => {
  const evil = job('x', { title: '<img src=x onerror=alert(1)>', url: 'https://a.test/"onclick="x' });
  const { html } = writeEmail(env, [{ search: { q: '<b>Chef</b>', country: '', place: 'any', added: 0 }, jobs: [evil as never] }], `${ORIGIN}/stop`, false);
  expect(html).not.toMatch(/<img|<b>|"onclick/);
});
