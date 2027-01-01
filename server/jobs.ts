import { requirePro, requireUser } from './auth';
import { ASHBY_EMPLOYERS, DUTCH_SPONSORS, EMPLOYERS, SMART_EMPLOYERS, VISA_BOARDS, locationCovers } from './employers';
import { fullyRemote, visaStance } from './visa';
import { HttpError, json, rateLimit, type Env } from './http';
import { publicFetch } from './public-fetch';

const HOUR = 60 * 60_000;
const MAX_BYTES = 2_000_000;

interface FetchedJob {
  title: string;
  description: string;
  originalUrl?: string;
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = {
    nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—',
    rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', bull: '•', hellip: '…', amp: '&',
  };
  return text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (whole, ent: string) => {
    if (ent[0] !== '#') return named[ent.toLowerCase()] ?? whole;
    const code = /^#x/i.test(ent) ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });
}

export function stripHtml(html: string): string {
  // Greenhouse returns its HTML entity-escaped, so unescape it before looking for tags.
  const source = /<[a-z]/i.test(html) ? html : decodeEntities(html);
  return decodeEntities(
    source
      .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<li[^>]*>/gi, '\n- ')
      .replace(/<\/(p|div|li|ul|ol|h[1-6]|tr|section)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Accepts only ordinary public web addresses. */
export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, 'Please provide a valid job link.');
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const isIp = /^[\d.]+$/.test(host) || host.startsWith('[');
  if (
    !/^https?:$/.test(url.protocol) ||
    url.port ||
    url.username ||
    url.password ||
    isIp ||
    !host.includes('.') ||
    /\.(localhost|local|internal|lan|home|corp|arpa)$/.test(host)
  ) {
    throw new HttpError(400, 'Please provide a public http(s) job link.');
  }
  return url;
}

async function readCapped(res: Response): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + decoder.decode();
    size += value.byteLength;
    out += decoder.decode(value, { stream: true });
    if (size > MAX_BYTES) {
      await reader.cancel();
      return out;
    }
  }
}

async function fetchPage(start: URL): Promise<Response> {
  let url = start;
  const signal = AbortSignal.timeout(12_000);
  for (let hop = 0; hop < 5; hop++) {
    const res = await publicFetch(url, {
      signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; TailorCraftedCV job importer)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
        'Accept-Language': 'en',
      },
    });
    const next = res.headers.get('Location');
    if (res.status < 300 || res.status >= 400 || !next) return res;
    url = assertPublicUrl(new URL(next, url).href);
  }
  throw new HttpError(502, 'That link redirects too many times. Paste the description instead.');
}

/** Recent job board answers, so popular searches don't ask the boards again and again. */
const recent = new Map<string, { data: unknown; expires: number }>();
const MAX_RECENT = 600;

async function getJson<T>(url: string, cacheSeconds = 0): Promise<T | null> {
  const hit = recent.get(url);
  if (hit && hit.expires > Date.now()) return hit.data as T;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    if (cacheSeconds) {
      recent.delete(url);
      recent.set(url, { data, expires: Date.now() + cacheSeconds * 1000 });
      if (recent.size > MAX_RECENT) recent.delete(recent.keys().next().value!);
    }
    return data;
  } catch {
    return null;
  }
}

const asJob = (title: string, body: string): FetchedJob | null =>
  body.trim() ? { title, description: `${title}\n\n${body}`.trim().slice(0, 20_000) } : null;

/** Uses the public posting APIs of the common applicant tracking systems. */
async function fromAts(url: URL): Promise<FetchedJob | null> {
  const [a, b, c] = url.pathname.split('/').filter(Boolean);
  const e = encodeURIComponent;
  switch (url.hostname) {
    case 'boards.greenhouse.io':
    case 'job-boards.greenhouse.io': {
      if (b !== 'jobs' || !c) return null;
      const d = await getJson<{ title?: string; content?: string; company_name?: string }>(
        `https://boards-api.greenhouse.io/v1/boards/${e(a)}/jobs/${e(c)}`
      );
      return d && asJob([d.title, d.company_name || a].filter(Boolean).join(' — '), stripHtml(d.content || ''));
    }
    case 'jobs.lever.co': {
      if (!b) return null;
      const d = await getJson<{
        text?: string;
        descriptionPlain?: string;
        lists?: { text?: string; content?: string }[];
      }>(`https://api.lever.co/v0/postings/${e(a)}/${e(b)}`);
      return (
        d &&
        asJob(
          `${d.text || 'Role'} — ${a}`,
          [d.descriptionPlain, ...(d.lists || []).map((l) => `${l.text || ''}\n${stripHtml(l.content || '')}`)]
            .filter(Boolean)
            .join('\n\n')
        )
      );
    }
    case 'jobs.ashbyhq.com': {
      if (!b) return null;
      const d = await getJson<{
        jobs?: { id: string; title: string; descriptionPlain?: string; descriptionHtml?: string }[];
      }>(`https://api.ashbyhq.com/posting-api/job-board/${e(decodeURIComponent(a))}`);
      const job = d?.jobs?.find((j) => j.id === b);
      return job
        ? asJob(`${job.title} — ${decodeURIComponent(a)}`, job.descriptionPlain || stripHtml(job.descriptionHtml || ''))
        : null;
    }
    case 'jobs.smartrecruiters.com': {
      if (!b) return null;
      const d = await getJson<{
        name?: string;
        company?: { name?: string };
        jobAd?: { sections?: Record<string, { title?: string; text?: string }> };
      }>(`https://api.smartrecruiters.com/v1/companies/${e(a)}/postings/${e(b.split('-')[0])}`);
      return (
        d &&
        asJob(
          `${d.name || 'Role'} — ${d.company?.name || a}`,
          Object.values(d.jobAd?.sections || {})
            .map((s) => `${s.title || ''}\n${stripHtml(s.text || '')}`)
            .join('\n\n')
        )
      );
    }
    default:
      return null;
  }
}

type LdNode = {
  '@type'?: string | string[];
  '@graph'?: LdNode[];
  title?: string;
  description?: string;
  hiringOrganization?: { name?: string };
};

export function fromHtml(html: string): FetchedJob | null {
  const ats = html.match(
    /https?:\/\/(?:boards\.greenhouse\.io|job-boards\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|jobs\.smartrecruiters\.com)\/[^\s"'<>\\]+/i
  )?.[0];

  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]) as LdNode | LdNode[];
      const nodes = (Array.isArray(data) ? data : [data]).flatMap((n) => [n, ...(n?.['@graph'] ?? [])]);
      const job = nodes.find((n) => n && [n['@type']].flat().includes('JobPosting'));
      const found =
        job?.description &&
        asJob([job.title, job.hiringOrganization?.name].filter(Boolean).join(' — '), stripHtml(job.description));
      if (found) return { ...found, originalUrl: ats };
    } catch {
      // Malformed block; try the next one.
    }
  }

  const title = stripHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const main =
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ??
    html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ??
    html.match(/<body[^>]*>([\s\S]*?)(?:<\/body>|$)/i);
  const text = stripHtml(main?.[1] ?? '');
  if (text.length < 80) return null;
  return { ...asJob(title, text.slice(0, 8000))!, originalUrl: ats };
}

export async function fetchJob(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  const target = assertPublicUrl((new URL(req.url).searchParams.get('url') || '').trim());
  await rateLimit(env, `fetch:${user.id}`, 60, HOUR);

  const direct = await fromAts(target);
  if (direct) return json(direct);

  let res: Response;
  try {
    res = await fetchPage(target);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(502, 'We could not reach that site. Paste the description instead.');
  }
  if (!res.ok) {
    throw new HttpError(
      502,
      res.status === 401 || res.status === 403 || res.status === 429
        ? 'That site blocks automated access. Use the "Grab JD" bookmark or paste the description.'
        : `That site answered with an error (${res.status}). Paste the description instead.`
    );
  }
  const job = fromHtml(await readCapped(res));
  if (!job) {
    throw new HttpError(
      422,
      'That page needs a login or a browser to display. Use the "Grab JD" bookmark or paste the description.'
    );
  }
  return json(job);
}

export interface Listing {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  source: string;
  sourceUrl: string;
  salary: string;
  remote: boolean;
  visa?: 'stated' | 'possible';
  visaNote?: string;
  postedAt: number;
  /** How well the job title matches the search, from 0 to 1. */
  relevance: number;
}

const SENIORITY = new Set(['senior', 'sr', 'junior', 'jr', 'mid', 'lead', 'staff', 'principal', 'entry', 'level', 'remote', 'and', 'the', 'for', 'of', 'in', 'a', 'to', 'at', 'with']);
const SAME: Record<string, string> = { developer: 'engineer', dev: 'engineer', engineering: 'engineer', programmer: 'engineer', accounting: 'accountant', nursing: 'nurse', admin: 'administrator', rep: 'representative', teaching: 'teacher', physician: 'doctor', waitress: 'waiter' };

function titleWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/\bfront[\s-]end\b/g, 'frontend')
    .replace(/\bback[\s-]end\b/g, 'backend')
    .replace(/\bfull[\s-]stack\b/g, 'fullstack')
    .replace(/\brn\b/g, 'registered nurse')
    .replace(/\bhr\b/g, 'human resources')
    .replace(/\bsre\b/g, 'site reliability engineer')
    .replace(/\bswe\b/g, 'software engineer')
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter((w) => w && !SENIORITY.has(w))
    .map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w))
    .map((w) => SAME[w] ?? w);
  return [...new Set(words)];
}

/** The share of the searched words found in a job title. Seniority words don't count. */
export function titleRelevance(query: string, title: string): number {
  const wanted = titleWords(query);
  if (!wanted.length) return 0;
  const found = new Set(titleWords(title));
  return wanted.filter((w) => found.has(w)).length / wanted.length;
}

/** For ordering: the searched words side by side beat the same words scattered through a title. */
const titleFit = (query: string, title: string) =>
  titleRelevance(query, title) * (` ${titleWords(title).join(' ')} `.includes(` ${titleWords(query).join(' ')} `) ? 1 : 0.75);

/** The search without its seniority words, because the boards want every word to match. */
export function broaden(query: string): string {
  const words = query.split(/[\s,/|()]+/).filter((w) => w && !SENIORITY.has(w.toLowerCase().replace(/\.$/, '')));
  return words.join(' ') || query;
}

const levelOf = (title: string) =>
  /\b(junior|jr|entry|intern|graduate)\b/i.test(title) ? 0 : /\b(staff|principal|distinguished)\b/i.test(title) ? 3 : /\b(senior|sr|lead)\b/i.test(title) ? 2 : 1;

/** Some employers don't date their adverts. Those sort as a month old rather than last. */
const datedAt = (j: { postedAt: number }) => j.postedAt || Date.now() - 30 * 24 * HOUR;

const MIN_RELEVANCE = 0.6;
const MAX_PER_EMPLOYER = 8;
/** Adverts read per search: likely ones first, then a few from employers that rarely sponsor. */
const MAX_LIKELY = 90;
const MAX_UNLIKELY = 30;
/** NHS adverts read per search. Only those that welcome sponsored applicants are kept. */
const MAX_FROM_NHS = 48;
const DAY = 24 * HOUR;

function salaryText(min?: number | null, max?: number | null, currency?: string | null, period?: string | null) {
  if (!currency || !(min || max)) return '';
  const fmt = (n: number) => `${currency} ${Math.round(n).toLocaleString('en')}`;
  const range = min && max && min !== max ? `${fmt(min)} to ${fmt(max)}` : fmt((min || max)!);
  return period ? `${range}, ${period.toLowerCase()}` : range;
}

interface HimalayasJob {
  title: string; companyName: string; description: string; applicationLink: string; guid: string;
  locationRestrictions?: string[]; pubDate: number; expiryDate?: number;
  minSalary?: number | null; maxSalary?: number | null; currency?: string | null; salaryPeriod?: string | null;
}
interface JobicyJob {
  id: number | string; url: string; jobTitle: string; companyName: string; jobGeo?: string; jobDescription: string;
  pubDate: string; expiryDate?: string;
  salaryMin?: number; salaryMax?: number; salaryCurrency?: string; salaryPeriod?: string;
}

interface GreenhouseJob {
  id: number; title: string; absolute_url: string; company_name?: string; first_published?: string; updated_at?: string;
  location?: { name?: string };
}
interface Opening {
  id: string; employer: string; title: string; company: string; location: string; url: string; postedAt: number;
  remote: boolean;
  /** What the employer says about visas outside the advert. */
  visaNote?: string;
  /** The employer states visa help outright, rather than only relocation or help for some roles. */
  visaStated?: boolean;
  /** Fetches the full advert, which is only worth doing for the openings that are shown. */
  advert: () => Promise<string>;
}
interface AshbyJob {
  id: string; title: string; location?: string; secondaryLocations?: { location?: string }[]; publishedAt?: string;
  isListed?: boolean; isRemote?: boolean; workplaceType?: string | null; jobUrl: string; descriptionPlain?: string;
}
interface SmartJob {
  id: string; name: string; releasedDate?: string; company?: { name?: string };
  location?: { fullLocation?: string; city?: string; country?: string; remote?: boolean };
}

/** Every opening on the employers' boards, trimmed to what a search needs and shared by all searches for an hour. */
let openings: { list: Promise<Opening[]>; expires: number } | null = null;

function employerOpenings(): Promise<Opening[]> {
  if (openings && openings.expires > Date.now()) return openings.list;
  const greenhouse = Promise.all(
    EMPLOYERS.map(async (board) => {
      const data = await getJson<{ jobs?: GreenhouseJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs`);
      return (data?.jobs ?? [])
        .filter((j) => j.id && j.absolute_url)
        .map((j) => ({
          id: `gh-${j.id}`,
          employer: board,
          title: j.title.trim(),
          company: j.company_name?.replace(/\s+(job board|careers|jobs)$/i, '').trim() || board,
          location: j.location?.name?.trim() || 'Not stated',
          url: j.absolute_url,
          postedAt: Date.parse(j.first_published || j.updated_at || '') || Date.now(),
          remote: /remote|home.based|distributed|anywhere|worldwide/i.test(j.location?.name ?? ''),
          advert: async () =>
            (await getJson<{ content?: string }>(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${j.id}`, 3600))?.content ?? '',
        }));
    })
  );
  const list = Promise.all([greenhouse, ashbyOpenings()]).then(([all, ashby]) => {
    const flat = [...all.flat(), ...ashby];
    if (!flat.length) openings = null; // Nothing answered, so ask again next time.
    return flat;
  });
  openings = { list, expires: Date.now() + HOUR };
  return list;
}

async function ashbyOpenings(): Promise<Opening[]> {
  const all = await Promise.all(
    ASHBY_EMPLOYERS.map(async (employer) => {
      const data = await getJson<{ jobs?: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${employer}`);
      return (data?.jobs ?? [])
        .filter((j) => j.isListed !== false && j.jobUrl)
        .map((j) => ({
          id: `as-${j.id}`,
          employer,
          title: j.title.trim(),
          company: employer[0].toUpperCase() + employer.slice(1),
          location: [j.location, ...(j.secondaryLocations ?? []).map((l) => l.location)].filter(Boolean).slice(0, 4).join('; ') || 'Not stated',
          url: j.jobUrl,
          postedAt: Date.parse(j.publishedAt || '') || Date.now(),
          remote: Boolean(j.isRemote) && j.workplaceType !== 'Hybrid' && j.workplaceType !== 'OnSite',
          advert: async () => j.descriptionPlain || '',
        }));
    })
  );
  return all.flat();
}

const pages = new Map<string, { value: Promise<unknown>; expires: number }>();
/** What was read from a page, kept for a while so that searches don't ask for it again. Only the result is held, not the page. */
function fromPage<T>(url: string, minutes: number, read: (html: string) => T): Promise<T | null> {
  const held = pages.get(url);
  if (held && held.expires > Date.now()) return held.value as Promise<T | null>;
  if (pages.size >= 600) pages.delete(pages.keys().next().value!);
  const value = fetchPage(new URL(url))
    .then(async (res) => (res.ok ? read(await readCapped(res)) : null))
    .catch(() => null);
  pages.set(url, { value, expires: Date.now() + minutes * 60_000 });
  void value.then((v) => v ?? pages.delete(url));
  return value;
}

/** Luxoft marks the roles it will relocate people for. */
export function readLuxoft(html: string): Omit<Opening, 'advert'>[] {
  return html
    .split(/<a href="(?=\/jobs\/[a-z0-9-]+-\d+" class="jobs__list__job")/)
    .slice(1)
    .map((block) => {
      const path = block.slice(0, block.indexOf('"'));
      const lines = stripHtml(block.slice(block.indexOf('>') + 1).split('jobs__list__job__buttons')[0]).split('\n').map((l) => l.trim()).filter(Boolean);
      const tags = [...block.matchAll(/class="body-s-regular[^"]*">\s*([^<]*?)\s*</g)].map((m) => decodeEntities(m[1]));
      const [city = '', country = ''] = tags;
      return {
        id: `lx-${path.match(/\d+$/)}`,
        employer: 'luxoft',
        title: lines[0] ?? '',
        company: 'Luxoft',
        location: city.includes(country) ? city : `${city}, ${country}`,
        url: `https://career.luxoft.com${path}`,
        postedAt: 0, // Luxoft doesn't say.
        remote: /^remote/i.test(city),
        visaNote: tags.some((t) => /relocation friendly/i.test(t))
          ? 'Luxoft marks this role “Relocation friendly”. Ask if that includes a visa.'
          : /poland/i.test(country)
            ? 'Luxoft says it gives visa and travel support to people moving to its offices in Poland. Ask if this role qualifies.'
            : undefined,
      };
    })
    .filter((j) => j.title);
}

async function luxoftOpenings(words: string): Promise<Opening[]> {
  const page = async (n: number) =>
    (await fromPage(
      `https://career.luxoft.com/jobs?${new URLSearchParams({ perPage: '60', ...(words && { keyword: words }), ...(n > 1 && { page: String(n) }) })}`,
      60,
      readLuxoft
    )) ?? [];
  const first = await page(1);
  // Luxoft lists the same role once per city, so one full page can hold only a few different roles.
  const more = first.length < 60 ? [] : await Promise.all((words ? [2, 3] : [2, 3, 4, 5]).map(page));
  const ids = new Set<string>();
  const list = [first, ...more].flat().filter((j) => !ids.has(j.id) && ids.add(j.id));
  return list.map((j) => ({
    ...j,
    advert: async () => (await fromPage(j.url, 360, (page) => fromHtml(page)?.description ?? '')) ?? '',
  }));
}

/** Dynatrace's own pages say it helps people move to Austria, so its Austrian openings count. */
async function dynatraceOpenings(): Promise<Opening[]> {
  const urls = await fromPage('https://apply.careers.dynatrace.com/sitemap.xml', 360, (map) =>
    [...map.matchAll(/<loc>(https:\/\/apply\.careers\.dynatrace\.com\/job\/[^<]*(?:Linz|Vienna|Graz|Klagenfurt|Innsbruck|Hagenberg)[^<]*)<\/loc>/g)]
      .slice(0, 40)
      .map((m) => decodeEntities(m[1]))
  );
  const found = await Promise.all(
    (urls ?? []).map((url) => fromPage(url, 360, (page) => {
      const title = stripHtml(page.match(/itemprop="title"[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '').trim();
      const text = page.split('class="jobdescription">')[1]?.split(/class="(?:applylink|jobfooter|btn-social)/i)[0] ?? '';
      if (!title || !text) return [];
      return [{
        id: `dt-${url.match(/(\d+)\/?$/)?.[1]}`,
        employer: 'dynatrace',
        title,
        company: 'Dynatrace',
        location: `${page.match(/itemprop="addressLocality" content="([^"]+)"/)?.[1] ?? 'Linz'}, Austria`,
        url,
        postedAt: Date.parse(page.match(/itemprop="datePosted" content="([^"]+)"/)?.[1] ?? '') || Date.now(),
        remote: false,
        visaNote: 'Dynatrace says it helps people move to Austria, including the visa. Check that it covers this role.',
        visaStated: true,
        advert: async () => text,
      }];
    }))
  );
  return found.flatMap((f) => f ?? []);
}

async function smartOpenings(words: string, country: string, employers = SMART_EMPLOYERS): Promise<Opening[]> {
  const query = new URLSearchParams({ ...(words && { q: words }), limit: '50', ...(country && { country: country.toLowerCase() }) });
  const all = await Promise.all(
    employers.map(async (employer) => {
      const base = `https://api.smartrecruiters.com/v1/companies/${employer}/postings`;
      const data = await getJson<{ content?: SmartJob[] }>(`${base}?${query}`, 1800);
      return (data?.content ?? []).map((j) => ({
        id: `sr-${j.id}`,
        employer,
        title: j.name.trim(),
        company: (j.company?.name || employer).replace(/^AccorHotel$/, 'Accor'),
        location: (j.location?.fullLocation || j.location?.city || 'Not stated').replace(/(?:\s*,)+\s*/g, ', '),
        url: `https://jobs.smartrecruiters.com/${employer}/${j.id}`,
        postedAt: Date.parse(j.releasedDate || '') || Date.now(),
        remote: Boolean(j.location?.remote),
        advert: async () => {
          const full = await getJson<{ jobAd?: { sections?: Record<string, { title?: string; text?: string }> } }>(`${base}/${j.id}`, 3600);
          return Object.entries(full?.jobAd?.sections ?? {})
            .filter(([name]) => name !== 'companyDescription')
            .map(([, part]) => `<p>${part.title || ''}</p>${part.text || ''}`)
            .join('');
        },
      }));
    })
  );
  return all.flat();
}

/** NHS adverts print most sections twice, between a contents list and pages of legal notices. */
export function nhsAdvert(text: string): string {
  const start = text.search(/^Job summary\s*$/m);
  const body = (start < 0 ? text : text.slice(start)).split(/^(?:Disclosure and Barring Service Check|Certificate of Sponsorship|Employer details)\s*$/m)[0];
  const seen = new Set<string>();
  return body
    .split(/\n{2,}/)
    .filter((part) => part.trim().length < 25 || (!seen.has(part) && seen.add(part)))
    .join('\n\n')
    .trim();
}

/** NHS Jobs publishes this feed for showing its vacancies on other sites. It shortens each advert, so the page is read too. */
async function nhsJobs(q: string, words: string): Promise<(Listing & { expiresAt: number })[]> {
  let xml = '';
  try {
    const res = await fetch(`https://www.jobs.nhs.uk/api/v1/search_xml?${new URLSearchParams({ keyword: words, page: '1', limit: '100' })}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) xml = await readCapped(res);
  } catch {
    return [];
  }
  const jobs = [...xml.matchAll(/<vacancyDetails>([\s\S]*?)<\/vacancyDetails>/g)].map(([, item]) => {
    const get = (tag: string) => decodeEntities(item.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))?.[1] ?? '').trim();
    return {
      id: `nhs-${get('id')}`,
      title: get('title'),
      company: get('employer'),
      location: get('location') || 'United Kingdom',
      url: get('url'),
      description: get('description'),
      source: 'NHS Jobs',
      sourceUrl: 'https://www.jobs.nhs.uk',
      salary: get('salary').replace(/\.00\b/g, ''),
      remote: false,
      postedAt: Date.parse(get('postDate').slice(0, 19)) || Date.now(),
      relevance: titleFit(q, get('title')),
      expiresAt: Date.parse(get('closeDate')) + DAY || Infinity,
    };
  });
  const best = jobs
    .filter((j) => /^https:\/\/(?:[\w-]+\.)?jobs\.nhs\.uk\//.test(j.url) && titleRelevance(q, j.title) >= MIN_RELEVANCE)
    .sort((a, b) => b.relevance - a.relevance || datedAt(b) - datedAt(a))
    .slice(0, MAX_FROM_NHS);
  return Promise.all(
    best.map(async (j) => {
      const page = await fromPage(j.url, 360, (html) => ({
        text: nhsAdvert(fromHtml(html)?.description || '').slice(0, 9000),
        // Read before the legal notices are cut, because that is where sponsorship is offered or refused.
        offered: visaStance(stripHtml(html)) === 'offers',
      }));
      const text = page?.text || j.description;
      const offered = page?.offered;
      return {
        ...j,
        ...(offered && { visa: 'stated' as const, visaNote: 'The advert welcomes people who need Skilled Worker sponsorship.' }), description: `${j.title} — ${j.company}\n\n${text}`.slice(0, 9000),
      };
    })
  );
}

/** Employers whose names are also ordinary words in job titles. */
const WORD_NAMES = new Set('linear notion elastic canonical remote relativity block toast square stripe gusto continental twitch indeed'.split(' '));
const plain = (name: string) => name.toLowerCase().replace(/\d+$/, '').replace(/[^a-z0-9]/g, '');

/** Splits "Luxoft", "java developer at Luxoft" or "Luxoft java developer" into an employer and a role. */
export function namedEmployer(q: string, names: string[]): { employer: string; role: string } | null {
  const known = new Map(names.map((n) => [plain(n), n]));
  const find = (text: string) => {
    const key = plain(text);
    return key.length < 3 ? undefined : (known.get(key) ?? (key.length > 4 ? names.find((n) => plain(n).startsWith(key)) : undefined));
  };
  const all = find(q);
  if (all) return { employer: all, role: '' };
  const at = q.match(/^(.+?)\s+at\s+(.+)$/i);
  const named = at && find(at[2]);
  if (named) return { employer: named, role: at[1] };
  const words = q.split(/\s+/);
  for (const i of [0, words.length - 1]) {
    const key = plain(words[i]);
    if (key.length > 5 && known.has(key) && !WORD_NAMES.has(key)) {
      return { employer: known.get(key)!, role: words.filter((_, n) => n !== i).join(' ') };
    }
  }
  return null;
}

/**
 * Each employer's best opening, then each one's second best, so that no single employer fills the list.
 * Openings with a visa route are scarcer, so an employer may place three of those per turn.
 */
export function takeTurns<T>(sorted: T[], employer: (item: T) => string, scarce: (item: T) => boolean = () => false): T[] {
  const counts = new Map<string, number>();
  return sorted
    .map((item) => {
      const used = counts.get(employer(item)) ?? 0;
      counts.set(employer(item), used + (scarce(item) ? 1 / 3 : 1));
      return { item, turn: Math.floor(used + 0.01) };
    })
    .sort((a, b) => a.turn - b.turn)
    .map((x) => x.item);
}

/** Everything one employer has open, for people who search by company name. */
async function fromOneEmployer(employer: string, role: string, country: string) {
  const all =
    employer === 'luxoft'
      ? await luxoftOpenings(role)
      : employer === 'dynatrace'
        ? await dynatraceOpenings()
        : SMART_EMPLOYERS.includes(employer)
          ? await smartOpenings(role, country, [employer])
          : (await employerOpenings()).filter((j) => j.employer === employer);
  const seen = new Set<string>();
  const fits = all
    .filter((j) => !country || locationCovers(j.location, country))
    .filter((j) => !role || titleRelevance(role, j.title) >= MIN_RELEVANCE)
    .sort((a, b) => Number(Boolean(b.remote || b.visaNote)) - Number(Boolean(a.remote || a.visaNote)) || datedAt(b) - datedAt(a))
    .filter((j) => !seen.has(`${j.title}|${j.location}`.toLowerCase()) && seen.add(`${j.title}|${j.location}`.toLowerCase()))
    .slice(0, MAX_LIKELY);
  const read = await Promise.all(fits.map(async (j) => ({ ...j, content: stripHtml(await j.advert()) })));
  return read.filter((j) => j.content).map((j) => ({ ...j, ...terms(j) }));
}

/** The openings that fit a search best, with their full adverts. */
async function fromEmployers(q: string, words: string, country: string) {
  const level = levelOf(q);
  const each = new Map<string, number>();
  const seen = new Set<string>();
  const [boards, luxoft, dynatrace, smart] = await Promise.all([
    employerOpenings(),
    luxoftOpenings(words),
    dynatraceOpenings(),
    smartOpenings(words, country),
  ]);
  const promising = (j: Opening) => Boolean(j.remote || j.visaNote || VISA_BOARDS.has(j.employer) || sponsorNote(j));
  const inReach = [...boards, ...luxoft, ...dynatrace].filter((j) => !country || locationCovers(j.location, country));
  const best = [...inReach, ...smart]
    .filter((j) => titleRelevance(q, j.title) >= MIN_RELEVANCE)
    .sort(
      (a, b) =>
        titleFit(q, b.title) - titleFit(q, a.title) ||
        Number(promising(b)) - Number(promising(a)) ||
        Math.abs(levelOf(a.title) - level) - Math.abs(levelOf(b.title) - level) ||
        datedAt(b) - datedAt(a)
    )
    .filter((j) => {
      const key = `${j.employer}|${j.title.toLowerCase()}`;
      const count = each.get(j.employer) ?? 0;
      if (seen.has(key) || count >= MAX_PER_EMPLOYER) return false;
      seen.add(key);
      each.set(j.employer, count + 1);
      return true;
    });
  const turns = takeTurns(best, (j) => j.employer, (j) => Boolean(j.visaNote) || VISA_BOARDS.has(j.employer));
  const likely = turns.filter(promising);
  const rest = turns.filter((j) => !promising(j));
  const read = await Promise.all(
    [...likely.slice(0, MAX_LIKELY), ...rest.slice(0, MAX_UNLIKELY)].map(async (j) => ({ ...j, content: stripHtml(await j.advert()) }))
  );
  return read.filter((j) => j.content).map((j) => ({ ...j, ...terms(j) }));
}

/** Where an employer can sponsor someone even though its advert is silent. */
function sponsorNote(j: Pick<Opening, 'employer' | 'company' | 'location'>): string {
  if (locationCovers(j.location, 'NL') && !/worldwide|anywhere|global/i.test(j.location) && DUTCH_SPONSORS.has(j.employer)) {
    return `${j.company} is on the Dutch government’s list of recognised visa sponsors. The advert doesn’t mention visas, so ask if this job qualifies.`;
  }
  if (locationCovers(j.location, 'AE') && !/worldwide|anywhere|global/i.test(j.location)) {
    return 'In the UAE the employer applies for your work permit. The advert doesn’t mention visas, so ask if they hire from abroad.';
  }
  return '';
}

/** Whether a job is fully remote, and what is known about a visa for it. */
function terms(j: Pick<Opening, 'employer' | 'company' | 'location' | 'remote' | 'visaNote' | 'visaStated'> & { content: string }) {
  const remote = fullyRemote(j.remote, j.content, j.location);
  const stance = visaStance(j.content, j.location);
  if (stance === 'refuses') return { remote, visa: undefined, visaNote: undefined };
  if (stance === 'offers') return { remote, visa: 'stated' as const, visaNote: 'The advert offers help with a visa or work permit.' };
  if (j.visaNote && j.visaStated) return { remote, visa: 'stated' as const, visaNote: j.visaNote };
  const note = j.visaNote || sponsorNote(j);
  return note ? { remote, visa: 'possible' as const, visaNote: note } : { remote, visa: undefined, visaNote: undefined };
}

/** Jobicy names some places its own way, and lists regions we can't safely narrow to a country. */
function jobicyCovers(geo: string, country: string): boolean {
  if (/anywhere|worldwide/i.test(geo)) return true;
  const name = new Intl.DisplayNames('en', { type: 'region' }).of(country) ?? country;
  const names = [name, { US: 'USA', GB: 'UK' }[country]].filter(Boolean).map((n) => n!.toLowerCase());
  return geo.split(/,/).some((g) => names.includes(g.trim().toLowerCase()));
}

/**
 * Sources must allow use in a paid, signed-in app. Greenhouse, SmartRecruiters
 * and NHS Jobs publish theirs for reuse, and Himalayas (terms, clause 113) and Jobicy (fair use) do,
 * provided the source is credited and Apply goes to their own link. Remotive, Arbeitnow and
 * Adzuna (without a commercial licence) don't.
 */
export async function searchJobs(req: Request, env: Env): Promise<Response> {
  const user = await requirePro(req, env);
  await rateLimit(env, `search:${user.id}`, 60, HOUR);
  const params = new URL(req.url).searchParams;
  const q = (params.get('q') || '').trim().slice(0, 100);
  const country = params.get('country') || '';
  if (q.length < 2) throw new HttpError(400, 'Enter a role to search for.');
  if (country && !/^[A-Z]{2}$/.test(country)) throw new HttpError(400, 'Choose a country from the list.');
  return json({ jobs: await findJobs(q, country) });
}

/** Live jobs for a role, best title match first. Also used by job alerts. */
export async function findJobs(q: string, country: string): Promise<Listing[]> {
  const broad = broaden(q);
  const himalayas = (page: number, words = broad) =>
    getJson<{ jobs?: HimalayasJob[] }>(
      `https://himalayas.app/jobs/api/search?${new URLSearchParams({ q: words, page: String(page), ...(country && { country }) })}`,
      1800
    );
  const named = namedEmployer(q, ['luxoft', 'dynatrace', ...EMPLOYERS, ...SMART_EMPLOYERS, ...ASHBY_EMPLOYERS]);
  const [[first, second], jobicy, employers, nhs] = await Promise.all([
    // Himalayas limits how often it can be asked: the second page waits until the first is full,
    // and a refused search is tried once more with the words as typed.
    named ? [null, null] : himalayas(1).then(async (broadPage) => {
      const page = broadPage ?? (broad === q ? null : await himalayas(1, q));
      return [page, (page?.jobs?.length ?? 0) >= 20 ? await himalayas(2) : null];
    }),
    named ? null : getJson<{ jobs?: JobicyJob[] }>(
      `https://jobicy.com/api/v2/remote-jobs?${new URLSearchParams({ count: '50', tag: broad.slice(0, 50) })}`,
      1800
    ),
    named ? fromOneEmployer(named.employer, named.role && broaden(named.role), country) : fromEmployers(q, broad, country),
    named || (country && country !== 'GB') ? [] : nhsJobs(q, broad),
  ]);
  if (!named && !first && !jobicy && !employers.length && !nhs.length) {
    throw new HttpError(502, 'The job boards are not responding right now. Please try again shortly.');
  }

  const now = Date.now();
  const describe = (title: string, company: string, html: string) =>
    `${title} — ${company}\n\n${stripHtml(html).slice(0, 8000)}`;

  const found: (Listing & { expiresAt: number })[] = [
    ...nhs,
    ...employers
      .map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        location: j.location,
        url: j.url,
        description: describe(j.title, j.company, j.content),
        source: `${j.company} careers`,
        sourceUrl: j.url,
        salary: '',
        remote: j.remote,
        visa: j.visa,
        visaNote: j.visaNote,
        postedAt: j.postedAt,
        relevance: !named ? titleFit(q, j.title) : named.role ? titleFit(named.role, j.title) : 1,
        expiresAt: Infinity,
      })),
    ...[...(first?.jobs ?? []), ...(second?.jobs ?? [])].map((j) => ({
      id: j.guid,
      title: j.title,
      company: j.companyName,
      location: !j.locationRestrictions?.length
        ? 'Anywhere'
        : j.locationRestrictions.length > 3
          ? `${j.locationRestrictions.slice(0, 3).join(', ')} and ${j.locationRestrictions.length - 3} more`
          : j.locationRestrictions.join(', '),
      url: j.applicationLink,
      description: describe(j.title, j.companyName, j.description),
      source: 'Himalayas',
      sourceUrl: 'https://himalayas.app',
      salary: salaryText(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod),
      remote: true,
      postedAt: j.pubDate * 1000,
      relevance: titleFit(q, j.title),
      expiresAt: j.expiryDate ? j.expiryDate * 1000 : Infinity,
    })),
    ...(jobicy?.jobs ?? [])
      .filter((j) => !country || jobicyCovers(j.jobGeo || '', country))
      .map((j) => ({
        id: `jobicy-${j.id}`,
        title: decodeEntities(j.jobTitle),
        company: decodeEntities(j.companyName),
        location: j.jobGeo || 'Not stated',
        url: j.url,
        description: describe(decodeEntities(j.jobTitle), decodeEntities(j.companyName), j.jobDescription),
        source: 'Jobicy',
        sourceUrl: 'https://jobicy.com',
        salary: salaryText(j.salaryMin, j.salaryMax, j.salaryCurrency, j.salaryPeriod),
        remote: true,
        postedAt: Date.parse(j.pubDate),
        relevance: titleFit(q, j.jobTitle),
        expiresAt: j.expiryDate ? Date.parse(j.expiryDate) : Infinity,
      })),
  ];

  const seen = new Set<string>();
  const sorted = found
    .filter((j) => (named || titleRelevance(q, j.title) >= MIN_RELEVANCE) && j.expiresAt > now)
    // Only work people can take from where they are, or move for.
    .filter((j) => j.visa || fullyRemote(j.remote, j.description, j.location))
    // An employer's own board only lists open roles, so only the other boards need an age limit.
    .filter((j) => /^(gh|sr|nhs|as|lx|dt)-/.test(j.id) || now - j.postedAt < 60 * DAY)
    .filter((j) => /^https:\/\//i.test(j.url))
    .sort((a, b) => b.relevance - a.relevance || Number(b.visa === 'stated') - Number(a.visa === 'stated') || datedAt(b) - datedAt(a))
    .filter((j) => {
      // The same role is often listed once per city or board.
      const key = `${titleWords(j.title).join(' ')}|${j.company.toLowerCase()}${named ? j.location : ''}`;
      return !seen.has(key) && seen.add(key);
    });
  return takeTurns(sorted, (j) => j.company, (j) => Boolean(j.visa)).slice(0, 80);
}

/**
 * The Pro auto-fill bookmarklet. It carries no personal details: it reads the ones the person just
 * copied, fills what it recognises, outlines it, and never submits or touches consent or diversity questions.
 */
const AUTOFILL = String.raw`(async function(){
var d=null,parse=function(t){try{var v=JSON.parse(t);return v&&v.tailorcraftedcv?v:null}catch(e){return null}};
try{d=parse(await navigator.clipboard.readText())}catch(e){}
if(!d)d=parse(prompt('Paste the details you copied in TailorCraftedCV (Ctrl+V or Cmd+V):')||'');
if(!d){alert('TailorCraftedCV: no details found. Click "Copy details and open the job" in TailorCraftedCV first, then try again.');return}
var docs=[document],framed=false;
document.querySelectorAll('iframe').forEach(function(f){try{if(f.contentDocument&&f.contentDocument.querySelector('input,textarea'))docs.push(f.contentDocument)}catch(e){framed=true}
if(/greenhouse|lever|ashby|workable|smartrecruiters/.test(f.src||'')&&!f.contentDocument)framed=true});
var parts=(d.name||'').trim().split(/\s+/),first=parts[0]||'',last=parts.slice(1).join(' '),filled=0,todo=[];
var clean=function(t){return (t||'').toLowerCase().replace(/[*:?]/g,' ').replace(/\s+/g,' ').trim()};
var text=function(el){var o=el.ownerDocument,l=(el.getAttribute('aria-labelledby')||'').split(/\s+/).map(function(i){var n=i&&o.getElementById(i);return n?n.innerText:''}).join(' ');
return clean([el.labels&&el.labels[0]&&el.labels[0].innerText,el.getAttribute('aria-label'),l,el.placeholder].filter(Boolean).join(' '))};
var mark=function(el){filled++;el.style.outline='2px solid #1d3fbb';el.style.outlineOffset='2px'};
var fire=function(el){el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};
var set=function(el,val){if(!val)return false;var w=el.ownerDocument.defaultView;
if(el.tagName==='SELECT'){var o=[].find.call(el.options,function(x){return clean(x.text)===clean(val)})||[].find.call(el.options,function(x){return clean(x.text).split(/[ ,.]/)[0]===clean(val)});if(!o)return false;el.value=o.value}
else{var p=el.tagName==='TEXTAREA'?w.HTMLTextAreaElement.prototype:w.HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(el,el.type==='number'?val.replace(/[^\d.]/g,''):val)}
fire(el);if(el.value){mark(el);return true}return false};
var words=function(t){return clean(t).split(/[^a-z0-9]+/).filter(function(w){return w.length>2&&!/^(the|and|you|your|are|for|with|this|that|have|what|please|our)$/.test(w)})};
var answer=function(h){var hw=words(h),best=null,score=0;(d.answers||[]).forEach(function(a){var aw=words(a.question);if(!aw.length||!hw.length)return;var n=aw.filter(function(w){return hw.indexOf(w)>=0}).length/Math.max(aw.length,Math.min(hw.length,aw.length*2));if(n>score){score=n;best=a.answer}});return score>=.65?best:''};
var skip=/gender|\bsex\b|race|ethnic|veteran|disab|pronoun|orientation|religio|date of birth|consent|privacy|agree|signature|criminal|convict|social security|password/;
var yesNo=function(h){if(/sponsor/.test(h))return /without[^.]*sponsor/.test(h)?'':d.sponsorship;
if(/authori[sz]ed|right to work|legally (able|allowed|permitted|eligible)|eligible to work/.test(h))return d.authorized;return ''};
var value=function(el,h,key){
if(/refer|emergency|supervisor|manager.?s? name|recruiter/.test(h))return answer(h);
var a=yesNo(h);if(a)return a;
if(el.tagName==='SELECT')return '';
if(el.tagName==='TEXTAREA'){if(/cover.?letter/.test(h+' '+key))return d.coverLetter;return answer(h)}
var k=h||key,t=el.type;
if(t==='email'||/\be-?mail\b/.test(k))return d.email;
if(t==='tel'||/\b(phone|mobile)\b/.test(k))return d.phone;
if(/first.?name|given.?name|\bfname\b/.test(k))return first;
if(/last.?name|family.?name|surname|\blname\b/.test(k))return last;
if(/linkedin/.test(k))return d.linkedin;
if(/github/.test(k))return d.github;
if(/portfolio|website|personal (site|url)/.test(k))return d.website;
if(/salary|compensation expect|expected (pay|compensation)/.test(k))return d.salary;
if(/notice period|(earliest|available|preferred|your|possible) start|start date|when can you start/.test(k))return d.notice;
if(/^(your )?(current )?(city|location|address)\b|where are you (based|located)|\blocation \(city\)/.test(k))return d.location;
if(/^(your |full |legal |preferred )*name\b/.test(k)&&!/company|user|employer|school/.test(k))return d.name;
return answer(h)};
docs.forEach(function(doc){
doc.querySelectorAll('input,textarea,select').forEach(function(el){
if(el.disabled||el.readOnly||/^(hidden|submit|button|file|checkbox|radio|password|date|range|color|search|image|reset)$/.test(el.type)||!el.getClientRects().length)return;
var h=text(el),key=clean((el.name||'')+' '+(el.id||'')).replace(/[_\-\[\].]+/g,' ');
if(skip.test(h+' '+key))return;
var empty=!el.value||(el.tagName==='SELECT'&&el.selectedIndex<=0);
if(!empty)return;
if(!set(el,value(el,h,key))&&(el.required||el.getAttribute('aria-required')==='true'))todo.push(h||key)});
doc.querySelectorAll('fieldset,[role=radiogroup]').forEach(function(g){
var r=[].slice.call(g.querySelectorAll('input[type=radio]'));if(!r.length||r.some(function(x){return x.checked}))return;
var lg=g.querySelector('legend'),h=clean((lg&&lg.innerText)||g.getAttribute('aria-label')||(g.getAttribute('aria-labelledby')&&(doc.getElementById(g.getAttribute('aria-labelledby').split(' ')[0])||{}).innerText)||'');
if(!h||skip.test(h))return;var a=yesNo(h);
var hit=a&&r.find(function(x){return clean(x.labels&&x.labels[0]&&x.labels[0].innerText)===clean(a)});
if(hit){hit.click();mark(hit)}else todo.push(h)})});
var msg=filled?'TailorCraftedCV filled '+filled+' field'+(filled===1?'':'s')+', outlined in blue. Check each one, attach your resume, then submit it yourself.':framed?'TailorCraftedCV could not reach this form because it sits inside a frame. Open the form in its own tab and click the bookmark again.':'TailorCraftedCV found nothing to fill here. Go to the page with the application form and click the bookmark again.';
if(todo.length)msg+='\n\nStill needs you:\n- '+todo.slice(0,8).map(function(t){return t.slice(0,70)}).join('\n- ');
alert(msg);
})();`;

export async function autofillScript(req: Request, env: Env): Promise<Response> {
  await requirePro(req, env);
  return json({ script: AUTOFILL });
}
