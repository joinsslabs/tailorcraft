import { isPro, requirePro, requireUser, userById, type User } from './auth';
import { auditError } from './audit';
import { canEmail, sendEmail } from './email';
import { HttpError, json, rateLimit, readJson, safeEqual, sha256, type Env } from './http';
import { findJobs, type Listing } from './jobs';
import { readSettings } from './settings';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const MAX_SEARCHES = 5;
const MAX_IN_EMAIL = 12;
/** The local hour emails go out. */
const MORNING = 7;
/** Jobs posted longer ago than this aren't news, even if a search shows them for the first time. */
const FRESH = 14 * DAY;
const MAX_SEEN = 1500;
const PLACES = ['any', 'remote', 'stated', 'possible'] as const;

export interface AlertSearch {
  q: string;
  country: string;
  place: (typeof PLACES)[number];
  added: number;
}

interface AlertsDoc {
  searches: AlertSearch[];
  every: 'day' | 'week';
  zone: string;
  /** When the next email is due, or null while alerts are off. */
  next_at: number | null;
  /** Lets the link in an email turn alerts off without signing in. */
  stop_key: string;
  /** Short hashes of recent jobs already sent or passed over. */
  seen: string[];
  /** Searches that have run at least once. */
  ran: string[];
}

const alertsDoc = (env: Env, userId: string) => env.db.doc(`alerts/${userId}`);
const searchKey = (s: Pick<AlertSearch, 'q' | 'country' | 'place'>) => `${s.q.toLowerCase()}|${s.country}|${s.place}`;
const shortHash = async (id: string) => (await sha256(id)).slice(0, 16);

/** The next 7am in the person's own time zone. Weekly alerts wait for Monday. */
export function nextMorning(after: number, zone: string, every: 'day' | 'week'): number {
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: 'numeric', hourCycle: 'h23', weekday: 'short' });
  for (let at = Math.floor(after / HOUR + 1) * HOUR; ; at += HOUR) {
    const parts = clock.formatToParts(at);
    const part = (type: string) => parts.find((p) => p.type === type)?.value;
    if (Number(part('hour')) === MORNING && (every === 'day' || part('weekday') === 'Mon')) return at;
  }
}

function parseZone(value: unknown): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: String(value) }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

function parseSearches(value: unknown, before: AlertSearch[]): AlertSearch[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'Invalid request body.');
  if (value.length > MAX_SEARCHES) throw new HttpError(400, `You can have up to ${MAX_SEARCHES} alerts. Remove one first.`);
  const searches = value.map((raw): AlertSearch => {
    const item = (raw ?? {}) as Record<string, unknown>;
    const q = String(item.q ?? '').replace(/\s+/g, ' ').trim().slice(0, 100);
    const country = String(item.country ?? '');
    const place = PLACES.find((p) => p === item.place) ?? 'any';
    if (q.length < 2) throw new HttpError(400, 'Enter a role to search for.');
    if (country && !/^[A-Z]{2}$/.test(country)) throw new HttpError(400, 'Choose a country from the list.');
    const same = before.find((b) => searchKey(b) === searchKey({ q, country, place }));
    return { q, country, place, added: same?.added ?? Date.now() };
  });
  return searches.filter((s, i) => searches.findIndex((o) => searchKey(o) === searchKey(s)) === i);
}

const shown = (env: Env, doc?: AlertsDoc) =>
  json({
    searches: (doc?.searches ?? []).map(({ q, country, place }) => ({ q, country, place })),
    every: doc?.every ?? 'day',
    next: doc?.next_at ?? null,
    canEmail: canEmail(env),
  });

export async function getAlerts(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  return shown(env, (await alertsDoc(env, user.id).get()).data() as AlertsDoc | undefined);
}

export async function saveAlerts(req: Request, env: Env): Promise<Response> {
  const body = await readJson(req);
  const on = body.on === true;
  // Someone whose Pro has ended can still turn their alerts off.
  const user = on ? await requirePro(req, env) : await requireUser(req, env);
  await rateLimit(env, `alerts:${user.id}`, 60, HOUR);
  const ref = alertsDoc(env, user.id);
  const saved = await env.db.runTransaction(async (tx) => {
    const old = (await tx.get(ref)).data() as AlertsDoc | undefined;
    const searches = parseSearches(body.searches, old?.searches ?? []);
    const every = body.every === 'week' ? 'week' : 'day';
    const zone = parseZone(body.zone);
    const keys = searches.map(searchKey);
    const next: AlertsDoc = {
      searches,
      every,
      zone,
      next_at: on && searches.length ? nextMorning(Date.now(), zone, every) : null,
      stop_key: old?.stop_key ?? crypto.randomUUID(),
      seen: old?.seen ?? [],
      ran: (old?.ran ?? []).filter((k) => keys.includes(k)),
    };
    tx.set(ref, next);
    return next;
  });
  return shown(env, saved);
}

/** What an email needs to know about a job. Adverts are long, so they aren't kept while alerts are sent. */
type Found = Pick<Listing, 'id' | 'title' | 'company' | 'location' | 'url' | 'source' | 'salary' | 'remote' | 'visa' | 'postedAt'>;
type Finder = (q: string, country: string) => Promise<Found[]>;

/** Runs each different search once, however many people asked for it. */
function sharedFinder(): Finder {
  const done = new Map<string, Promise<Found[]>>();
  return (q, country) => {
    const key = `${q.toLowerCase()}|${country}`;
    let found = done.get(key);
    if (!found) {
      found = findJobs(q, country).then((jobs) =>
        jobs.map(({ id, title, company, location, url, source, salary, remote, visa, postedAt }) => ({ id, title, company, location, url, source, salary, remote, visa, postedAt }))
      );
      done.set(key, found);
    }
    return found;
  };
}

const fits = (job: Found, place: AlertSearch['place']) => place === 'any' || (place === 'remote' ? job.remote : job.visa === place);

interface Section {
  search: AlertSearch;
  jobs: Found[];
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const countryName = (code: string) => (code ? ` in ${new Intl.DisplayNames('en', { type: 'region' }).of(code)}` : '');
const siteOf = (env: Env) => env.SITE_URL || 'http://localhost:4173';
const facts = (j: Found) =>
  [j.location, j.salary, j.remote && 'Fully remote', j.visa === 'stated' && 'Visa help offered', j.visa === 'possible' && 'Visa possible, ask']
    .filter(Boolean)
    .join(' · ');

export function writeEmail(env: Env, sections: Section[], stopUrl: string, sample: boolean) {
  const total = sections.reduce((n, s) => n + s.jobs.length, 0);
  const jobs = total === 1 ? 'job' : 'jobs';
  const subject =
    (sample ? 'Sample: ' : '') + (sections.length === 1 ? `${total} new ${jobs} for ${sections[0].search.q}` : `${total} new ${jobs} from your alerts`);
  const each = Math.max(3, Math.floor(MAX_IN_EMAIL / sections.length));
  const parts = sections.map(({ search, jobs: all }) => ({
    heading: `${search.q}${countryName(search.country)}`,
    link: `${siteOf(env)}/app?${new URLSearchParams({ find: search.q, in: search.country, place: search.place })}`,
    jobs: all.slice(0, each),
    more: Math.max(0, all.length - each),
  }));
  const intro = sample ? 'This is what your job alerts will look like.' : 'These are new since your last alert.';
  const text = [
    intro,
    ...parts.map((p) =>
      [
        p.heading.toUpperCase(),
        ...p.jobs.map((j) => `${j.title}, ${j.company}\n${facts(j)}\n${j.url}\nFrom ${j.source}`),
        `${p.more ? `And ${p.more} more. ` : ''}See how you match: ${p.link}`,
      ].join('\n\n')
    ),
    `You get this because you set up job alerts on TailorCraftedCV. Turn them off: ${stopUrl}`,
  ].join('\n\n\n');

  const font = "font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#eef1f8;${font};color:#1a2238">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px">
<tr><td style="padding:24px 28px;background:#17143a;border-radius:16px 16px 0 0;color:#ffffff"><div style="font-size:15px">TailorCraftedCV</div>
<h1 style="margin:10px 0 4px;font-size:25px;line-height:1.2">${total} new ${jobs}</h1><div style="font-size:15px;color:#cfd3ea">${intro}</div></td></tr>
${parts
  .map(
    (p) => `<tr><td style="padding:24px 28px 8px"><h2 style="margin:0 0 6px;font-size:19px">${escape(p.heading)}</h2>
${p.jobs
  .map(
    (j) => `<div style="padding:14px 0;border-bottom:1px solid #dfe4ef"><a href="${escape(j.url)}" style="font-size:16px;font-weight:600;color:#1d3fbb">${escape(j.title)}</a>
<div style="margin-top:3px;font-size:15px">${escape(j.company)}</div><div style="margin-top:3px;font-size:14px;color:#4d556b">${escape(facts(j))}</div>
<div style="margin-top:3px;font-size:13px;color:#4d556b">From ${escape(j.source)}</div></div>`
  )
  .join('\n')}
<p style="margin:18px 0 12px"><a href="${escape(p.link)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#ffd046;color:#17143a;font-size:15px;font-weight:600;text-decoration:none">See how you match</a>${p.more ? `<span style="font-size:14px;color:#4d556b">&nbsp; and ${p.more} more</span>` : ''}</p></td></tr>`
  )
  .join('\n')}
<tr><td style="padding:14px 28px 26px;font-size:13px;line-height:1.5;color:#4d556b">You get this because you set up job alerts on TailorCraftedCV. <a href="${escape(stopUrl)}" style="color:#4d556b">Turn them off</a></td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

async function send(env: Env, user: User, doc: AlertsDoc, sections: Section[], sample = false) {
  const stopUrl = `${siteOf(env)}/api/alerts/stop?${new URLSearchParams({ id: user.id, key: doc.stop_key })}`;
  const { subject, text, html } = writeEmail(env, sections, stopUrl, sample);
  await sendEmail(env, user.email, subject, text, {
    html,
    // Mail apps show their own unsubscribe button for these.
    headers: { 'List-Unsubscribe': `<${stopUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}

/** Emails the newest jobs straight away, so people can see what they'll get. Changes nothing else. */
export async function sendSample(req: Request, env: Env): Promise<Response> {
  const user = await requirePro(req, env);
  const doc = (await alertsDoc(env, user.id).get()).data() as AlertsDoc | undefined;
  if (!doc?.searches.length) throw new HttpError(400, 'Add an alert first.');
  if (!canEmail(env)) throw new HttpError(503, 'Email isn’t set up on this site yet, so nothing was sent.', 'no_email');
  await rateLimit(env, `alert-sample:${user.id}`, 5, DAY);
  const find = sharedFinder();
  const sections: Section[] = [];
  for (const search of doc.searches) {
    const jobs = (await find(search.q, search.country)).filter((j) => fits(j, search.place)).sort((a, b) => b.postedAt - a.postedAt).slice(0, 5);
    if (jobs.length) sections.push({ search, jobs });
  }
  if (!sections.length) throw new HttpError(404, 'There are no jobs for your alerts right now, so there’s nothing to show. We’ll email you when one appears.');
  await send(env, user, doc, sections, true);
  return json({ ok: true });
}

const page = (title: string, body: string, status = 200) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} | TailorCraftedCV</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;padding:24px;box-sizing:border-box;text-align:center;background:#eef1f8;color:#1a2238;font:17px/1.5 system-ui,sans-serif}h1{margin:0;font-size:28px}p{margin:0;max-width:44ch}button{padding:14px 24px;border:0;border-radius:8px;background:#17143a;color:#fff;font:600 16px system-ui,sans-serif;cursor:pointer}a{color:#1d3fbb}</style></head><body><h1>${title}</h1>${body}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' } }
  );

/** The link only asks, because mail scanners open links by themselves. The button, or a mail app's own, turns alerts off. */
export async function stopAlerts(req: Request, env: Env): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const id = params.get('id') ?? '';
  const ref = /^[0-9a-f]{64}$/.test(id) ? alertsDoc(env, id) : null;
  const doc = (await ref?.get())?.data() as AlertsDoc | undefined;
  if (!ref || !doc || !safeEqual(doc.stop_key, params.get('key') ?? '')) {
    return page('This link doesn’t work', '<p>Open Find & Apply in the app and choose Alerts to turn them off there.</p><a href="/app">Open the app</a>', 404);
  }
  if (req.method === 'POST') {
    await ref.update({ next_at: null });
    return page('Job alerts are off', '<p>You won’t get any more of these emails. Your alerts are still saved, so you can turn them back on in Find & Apply.</p><a href="/app">Open the app</a>');
  }
  if (doc.next_at === null) return page('Job alerts are already off', '<a href="/app">Open the app</a>');
  return page('Turn off job alerts?', '<p>You’ll stop getting emails about new jobs.</p><form method="post"><button>Turn them off</button></form>');
}

/** Finds what's new for one person, emails it, then records it. Throws if the email couldn't be sent. */
async function runFor(env: Env, userId: string, find: Finder): Promise<'sent' | 'nothing'> {
  const ref = alertsDoc(env, userId);
  // Moving the time on first means two runs at once can't both send. If this one fails, the next hour tries again.
  const doc = await env.db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data() as AlertsDoc | undefined;
    if (!data || data.next_at === null || data.next_at > Date.now()) return null;
    tx.update(ref, { next_at: Date.now() + HOUR / 2 });
    return data;
  });
  if (!doc) return 'nothing';
  const user = await userById(env, userId);
  if (!user) {
    await ref.delete();
    return 'nothing';
  }

  const now = Date.now();
  const seen = new Set(doc.seen);
  const passed: string[] = [];
  const sections: Section[] = [];
  // Without Pro nothing is sent, and alerts carry on by themselves if the person subscribes again.
  const pro = isPro(env, user);
  for (const search of pro ? doc.searches : []) {
    const since = Math.max(search.added - DAY, now - FRESH);
    const first = !doc.ran.includes(searchKey(search));
    const jobs: Found[] = [];
    for (const job of await find(search.q, search.country)) {
      if (!fits(job, search.place) || (job.postedAt && job.postedAt < since)) continue;
      const hash = await shortHash(job.id);
      if (seen.has(hash)) continue;
      seen.add(hash);
      passed.push(hash);
      // Without a date, a job is only known to be new once the search has run before.
      if (job.postedAt || !first) jobs.push(job);
    }
    if (jobs.length) sections.push({ search, jobs });
  }
  if (sections.length) await send(env, user, doc, sections);

  await env.db.runTransaction(async (tx) => {
    const latest = (await tx.get(ref)).data() as AlertsDoc | undefined;
    if (!latest) return;
    const keys = latest.searches.map(searchKey);
    tx.update(ref, {
      // Alerts may have been turned off while this ran.
      next_at: latest.next_at === null ? null : nextMorning(Date.now(), latest.zone, latest.every),
      ...(pro && {
        seen: [...latest.seen, ...passed].slice(-MAX_SEEN),
        ran: [...new Set([...latest.ran, ...doc.searches.map(searchKey)])].filter((k) => keys.includes(k)),
      }),
    });
  });
  return sections.length ? 'sent' : 'nothing';
}

/** Runs every hour. Anyone not reached before time runs out is still due, so the next run starts with them. */
export async function sendDueAlerts(env: Env, until = Date.now() + 7 * 60_000): Promise<number> {
  if (!canEmail(env) || (await readSettings(env)).maintenance) return 0;
  const due = await env.db.collection('alerts').where('next_at', '<=', Date.now()).orderBy('next_at').limit(1000).select().get();
  const find = sharedFinder();
  let sent = 0;
  let failures = 0;
  for (const { id } of due.docs) {
    if (Date.now() > until) break;
    try {
      if ((await runFor(env, id, find)) === 'sent') sent++;
      failures = 0;
    } catch (err) {
      await auditError(env, `Job alert: ${err instanceof Error ? err.message : String(err)}`);
      // Three in a row means the mailbox or the job boards are down, not one person's alert.
      if (++failures === 3) break;
    }
  }
  return sent;
}
