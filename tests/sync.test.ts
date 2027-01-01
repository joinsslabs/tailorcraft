import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { afterAll, describe, expect, it, test } from 'vitest';
import { sha256, type Env } from '../server/http';
import { handle } from '../server/index';
import { lock, newCode, readCode, unlock } from '../src/lib/syncCrypto';
import { baseOf, merge, sameData, type SyncData } from '../src/lib/syncMerge';

const session = (id: string, over = {}) => ({ id, name: id, status: 'draft', updatedAt: 1, jobDescription: id, resume: { name: id }, template: 'modern', accentColor: '' , ...over });
const draft = (name: string) => ({ jobUrl: '', jobDescription: `job ${name}`, resume: { name }, template: 'modern', accentColor: '' });
const data = (over: object = {}) =>
  ({ draft: draft('me'), details: null, sessions: [], excluded: [], master: [], preps: [], interviews: [], keptJobs: [], ...over }) as unknown as SyncData;
const ids = (d: SyncData) => d.sessions.map((s) => s.id);

describe('merge', () => {
  it('joins two devices without dropping anything', () => {
    const { data: out, rescued } = merge(data({ draft: draft('laptop'), sessions: [session('a')] }), data({ draft: draft('phone'), sessions: [session('b')] }), {});
    expect(ids(out)).toEqual(['b', 'a']);
    expect(out.draft?.resume.name).toBe('phone');
    expect(rescued?.resume.name).toBe('laptop');
  });
  it('tells a deletion from an addition', () => {
    const before = data({ sessions: [session('a'), session('b')] });
    const base = baseOf(before);
    const here = data({ sessions: [session('b'), session('new')] });
    const there = data({ sessions: [session('a'), session('b'), session('theirs')] });
    expect(ids(merge(here, there, base).data).sort()).toEqual(['b', 'new', 'theirs']);
    expect(ids(merge(there, here, base).data).sort()).toEqual(['b', 'new', 'theirs']);
  });
  it('keeps an edit over a deletion, and the later of two edits', () => {
    const base = baseOf(data({ sessions: [session('a'), session('b')] }));
    const edited = data({ sessions: [session('a', { note: 'x', editedAt: 5 }), session('b', { status: 'applied', updatedAt: 9 })] });
    const other = data({ sessions: [session('b', { note: 'y', editedAt: 7 })] });
    for (const out of [merge(edited, other, base).data, merge(other, edited, base).data]) {
      expect(ids(out).sort()).toEqual(['a', 'b']);
      expect(out.sessions.find((s) => s.id === 'b')?.status).toBe('applied');
    }
  });
  it('takes a resume edited only on the other device, with nothing to rescue', () => {
    const base = baseOf(data());
    expect(merge(data(), data({ draft: draft('edited') }), base)).toMatchObject({ data: { draft: { resume: { name: 'edited' } } }, rescued: null });
    expect(merge(data({ draft: draft('edited') }), data(), base)).toMatchObject({ data: { draft: { resume: { name: 'edited' } } }, rescued: null });
  });
  it('keeps the open resume and saves the other when both changed, unless it’s saved already', () => {
    const base = baseOf(data());
    const there = data({ draft: draft('there') });
    expect(merge(data({ draft: draft('here') }), there, base)).toMatchObject({ data: { draft: { resume: { name: 'here' } } }, rescued: { resume: { name: 'there' } } });
    const saved = session('s', { jobDescription: 'job there', resume: { name: 'there' } });
    expect(merge(data({ draft: draft('here'), sessions: [saved] }), there, base).rescued).toBeNull();
  });
  it('ignores field order and empty fields', () => {
    expect(sameData(data({ sessions: [{ id: 'a', b: 1, c: undefined }] }), data({ sessions: [{ b: 1, id: 'a' }] }))).toBe(true);
  });
});

describe('sync code', () => {
  it('opens only with the right code', async () => {
    const code = newCode();
    const locked = await lock({ resume: 'Ada Lovelace' }, code, 'v1');
    expect(atob(locked)).not.toContain('Ada');
    expect(await unlock(locked, code, 'v1')).toEqual({ resume: 'Ada Lovelace' });
    expect(await unlock(locked, newCode(), 'v1')).toBeNull();
    expect(await unlock(locked, code, 'v2')).toBeNull();
  });
  it('forgives how it’s typed', () => {
    const code = newCode();
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){3}[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(readCode(` ${code.toLowerCase().replace(/-/g, ' ')} `)).toBe(code);
    expect(readCode('oil00-00000-00000-00000')).toBe('01100-00000-00000-00000');
    expect(readCode('12345')).toBeNull();
  });
});

const app = initializeApp({ projectId: `demo-sync-${Date.now()}` }, 'sync');
afterAll(() => deleteApp(app));
const env = { db: getFirestore(app), PAGE: '', SITE_URL: 'https://app.test', PRO_EMAILS: '', OWNER_EMAIL: '', EMAIL_FROM: '' } as unknown as Env;
async function person(name: string, pro = true) {
  const id = await sha256(name);
  await env.db.doc(`users/${id}`).set({ email: `${name}@test.dev`, created_at: 0, pro_until: pro ? Date.now() + 1e9 : 0, subscription_code: null });
  await env.db.doc(`sessions/${await sha256(name)}`).set({ user_id: id, expires_at: Date.now() + 1e9 });
  return async (path: string, body?: unknown) => {
    const res = await handle(new Request(`https://app.test${path}`, { method: body ? 'POST' : 'GET', headers: { Cookie: `__session=${name}` }, body: body && JSON.stringify(body) }), env);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
}

test('the server never lets one device overwrite what it hasn’t seen', async () => {
  const call = await person('ada');
  const vault = crypto.randomUUID();
  const save = (rev: number, text: string, v = vault) => call('/api/sync', { vault: v, rev, data: btoa(text) });
  expect((await call('/api/sync')).body).toEqual({ vault: null, rev: 0 });
  expect((await save(3, 'x')).status).toBe(409);
  expect((await save(0, 'one')).body).toEqual({ vault, rev: 1 });
  expect((await save(0, 'again')).body.code).toBe('sync_conflict');
  const both = await Promise.all([save(1, 'two'), save(1, 'three')]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await save(2, 'x', crypto.randomUUID())).status).toBe(409);
  expect((await call(`/api/sync?vault=${vault}&rev=2`)).body).toEqual({ vault, rev: 2 });
  expect((await call(`/api/sync?vault=${vault}&rev=1`)).body.data).toBeTruthy();
  expect((await call('/api/sync?peek=1')).body).toEqual({ vault, rev: 2 });
});

test('sync is Pro, private to each account, size limited, and anyone can delete theirs', async () => {
  const [pro, free] = [await person('pro'), await person('free', false)];
  const body = { vault: crypto.randomUUID(), rev: 0, data: btoa('x') };
  expect((await free('/api/sync', body)).status).toBe(402);
  expect((await pro('/api/sync', { ...body, data: 'A'.repeat(1_400_000) })).body.code).toBe('sync_full');
  expect((await pro('/api/sync', body)).status).toBe(200);
  expect((await free('/api/sync')).body.vault).toBeNull();
  await free('/api/sync/delete', {});
  expect((await pro('/api/sync')).body.vault).toBe(body.vault);
  await pro('/api/sync/delete', {});
  expect((await pro('/api/sync')).body.vault).toBeNull();
});
