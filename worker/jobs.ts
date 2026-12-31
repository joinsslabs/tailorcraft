import { requirePro, requireUser } from './auth';
import { HttpError, json, rateLimit, type Env } from './http';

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
    const res = await fetch(url, {
      redirect: 'manual',
      signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; TailorCraft job importer)',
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

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    return res.ok ? ((await res.json()) as T) : null;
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

interface Listing {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  source: string;
}

const GENERIC = new Set(['senior', 'junior', 'lead', 'staff', 'principal', 'manager', 'engineer', 'and', 'the', 'for', 'of', 'remote']);

export async function searchJobs(req: Request, env: Env): Promise<Response> {
  const user = await requirePro(req, env);
  await rateLimit(env, `search:${user.id}`, 60, HOUR);
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 100);
  if (!q) throw new HttpError(400, 'Enter a role to search for.');

  const [remotive, arbeitnow] = await Promise.all([
    getJson<{
      jobs?: {
        id: number; title: string; company_name: string;
        candidate_required_location: string; url: string; description: string;
      }[];
    }>(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(q)}&limit=12`),
    getJson<{
      data?: { slug: string; title: string; company_name: string; location: string; url: string; description: string }[];
    }>('https://www.arbeitnow.com/api/job-board-api'),
  ]);
  if (!remotive && !arbeitnow) {
    throw new HttpError(502, 'The job boards are not responding right now. Please try again shortly.');
  }

  const words = q.toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w.length >= 2);
  const specific = words.filter((w) => !GENERIC.has(w));
  const terms = specific.length ? specific : words;
  const describe = (title: string, company: string, html: string) =>
    `${title} — ${company}\n\n${stripHtml(html).slice(0, 6000)}`;

  const jobs: Listing[] = [
    ...(remotive?.jobs ?? []).slice(0, 12).map((j) => ({
      id: `remotive-${j.id}`,
      title: j.title,
      company: j.company_name,
      location: j.candidate_required_location || 'Remote',
      url: j.url,
      description: describe(j.title, j.company_name, j.description),
      source: 'Remotive',
    })),
    ...(arbeitnow?.data ?? [])
      .filter((j) => terms.some((t) => j.title.toLowerCase().split(/[^a-z0-9+#.]+/).includes(t)))
      .slice(0, 8)
      .map((j) => ({
        id: `arbeitnow-${j.slug}`,
        title: j.title,
        company: j.company_name,
        location: j.location || 'Not stated',
        url: j.url,
        description: describe(j.title, j.company_name, j.description),
        source: 'Arbeitnow',
      })),
  ].filter((j) => /^https?:\/\//i.test(j.url));
  return json({ jobs });
}

/**
 * The Pro auto-fill bookmarklet. The browser replaces __PROFILE__ itself, so the
 * applicant's details never reach the server.
 */
const AUTOFILL = `(function(){
var d=__PROFILE__;
var parts=(d.name||'').trim().split(/\\s+/),first=parts[0]||'',last=parts.slice(1).join(' ');
var set=function(el,val){
if(!val||el.value)return;
var p=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
Object.getOwnPropertyDescriptor(p,'value').set.call(el,val);
el.dispatchEvent(new Event('input',{bubbles:true}));
el.dispatchEvent(new Event('change',{bubbles:true}));
if(el.value)filled++;
};
var filled=0;
document.querySelectorAll('input,textarea').forEach(function(el){
if(el.disabled||el.readOnly||/^(hidden|submit|button|file|checkbox|radio|password|date|range|color)$/.test(el.type))return;
var h=[el.name,el.id,el.placeholder,el.getAttribute('aria-label'),el.labels&&el.labels[0]&&el.labels[0].innerText].join(' ').toLowerCase();
if(/first.?name|fname|given.?name/.test(h))set(el,first);
else if(/last.?name|lname|family.?name|surname/.test(h))set(el,last);
else if(/e-?mail/.test(h))set(el,d.email);
else if(/phone|mobile|\\btel\\b/.test(h))set(el,d.phone);
else if(/linkedin/.test(h))set(el,d.linkedin);
else if(/github|portfolio|website/.test(h))set(el,d.github||d.linkedin);
else if(/salary|compensation/.test(h))set(el,d.salary);
else if(/notice|start.?date|availab/.test(h))set(el,d.noticePeriod);
else if(/sponsor|authoriz|authoris|visa|eligib/.test(h))set(el,d.workAuth);
else if(/full.?name|\\bname\\b/.test(h)&&!/company|user|employer|school/.test(h))set(el,d.name);
else if(/\\bcity\\b|\\blocation\\b/.test(h))set(el,d.location);
else if(el.tagName==='TEXTAREA'&&/cover|letter/.test(h))set(el,d.coverLetter);
});
alert('TailorCraft filled '+filled+' field(s). Check every answer and attach your resume before you submit.');
})();`;

export async function autofillScript(req: Request, env: Env): Promise<Response> {
  await requirePro(req, env);
  return json({ script: AUTOFILL });
}
