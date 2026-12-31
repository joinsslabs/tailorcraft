import { requirePro, requireUser } from './auth';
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
const MAX_RECENT = 60;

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
  postedAt: number;
  /** How well the job title matches the search, from 0 to 1. */
  relevance: number;
}

const SENIORITY = new Set(['senior', 'sr', 'junior', 'jr', 'mid', 'lead', 'staff', 'principal', 'entry', 'level', 'remote', 'and', 'the', 'for', 'of', 'in', 'a', 'to', 'at', 'with']);
const SAME: Record<string, string> = { developer: 'engineer', dev: 'engineer', engineering: 'engineer', programmer: 'engineer', accounting: 'accountant', nursing: 'nurse', admin: 'administrator', rep: 'representative' };

function titleWords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/\bfront[\s-]end\b/g, 'frontend')
    .replace(/\bback[\s-]end\b/g, 'backend')
    .replace(/\bfull[\s-]stack\b/g, 'fullstack')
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

const MIN_RELEVANCE = 0.6;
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

/** Jobicy names some places its own way, and lists regions we can't safely narrow to a country. */
function jobicyCovers(geo: string, country: string): boolean {
  if (/anywhere|worldwide/i.test(geo)) return true;
  const name = new Intl.DisplayNames('en', { type: 'region' }).of(country) ?? country;
  const names = [name, { US: 'USA', GB: 'UK' }[country]].filter(Boolean).map((n) => n!.toLowerCase());
  return geo.split(/,/).some((g) => names.includes(g.trim().toLowerCase()));
}

/**
 * Sources must allow use in a paid, signed-in app. Himalayas (terms, clause 113) and Jobicy (fair use) do,
 * provided the source is credited and Apply goes to their own link. Remotive and Arbeitnow don't.
 */
export async function searchJobs(req: Request, env: Env): Promise<Response> {
  const user = await requirePro(req, env);
  await rateLimit(env, `search:${user.id}`, 60, HOUR);
  const params = new URL(req.url).searchParams;
  const q = (params.get('q') || '').trim().slice(0, 100);
  const country = params.get('country') || '';
  if (q.length < 2) throw new HttpError(400, 'Enter a role to search for.');
  if (country && !/^[A-Z]{2}$/.test(country)) throw new HttpError(400, 'Choose a country from the list.');

  const himalayas = (page: number) =>
    getJson<{ jobs?: HimalayasJob[] }>(
      `https://himalayas.app/jobs/api/search?${new URLSearchParams({ q, page: String(page), ...(country && { country }) })}`,
      1800
    );
  const [first, second, jobicy] = await Promise.all([
    himalayas(1),
    himalayas(2),
    getJson<{ jobs?: JobicyJob[] }>(
      `https://jobicy.com/api/v2/remote-jobs?${new URLSearchParams({ count: '50', tag: q.slice(0, 50) })}`,
      1800
    ),
  ]);
  if (!first && !jobicy) {
    throw new HttpError(502, 'The job boards are not responding right now. Please try again shortly.');
  }

  const now = Date.now();
  const describe = (title: string, company: string, html: string) =>
    `${title} — ${company}\n\n${stripHtml(html).slice(0, 8000)}`;

  const found: (Listing & { expiresAt: number })[] = [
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
      postedAt: j.pubDate * 1000,
      relevance: titleRelevance(q, j.title),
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
        postedAt: Date.parse(j.pubDate),
        relevance: titleRelevance(q, j.jobTitle),
        expiresAt: j.expiryDate ? Date.parse(j.expiryDate) : Infinity,
      })),
  ];

  const seen = new Set<string>();
  const jobs = found
    .filter((j) => j.relevance >= MIN_RELEVANCE && j.expiresAt > now && now - j.postedAt < 60 * DAY)
    .filter((j) => /^https:\/\//i.test(j.url))
    .sort((a, b) => b.relevance - a.relevance || b.postedAt - a.postedAt)
    .filter((j) => {
      // The same role is often listed once per city or board.
      const key = `${titleWords(j.title).join(' ')}|${j.company.toLowerCase()}`;
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, 30);
  return json({ jobs });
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
