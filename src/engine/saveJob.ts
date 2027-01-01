import type { SavedSession } from '../types';
import { stripHtml } from './html';

export interface IncomingJob {
  title: string;
  company: string;
  url: string;
  description: string;
}

/**
 * The bookmark that sends the open job page here. It lives in people's browsers for years, so what it
 * sends has a version, and the tidying is done on this side, where it can be improved.
 *
 * It looks for, in order: text the person selected, the job data sites publish for search engines,
 * the job panel on a results page, then the main part of the page.
 */
export function saveJobBookmarklet(origin: string): string {
  const code = `(function(){
    var d=document,u=location.href,L=[];
    var q=function(s){var e=d.querySelector(s);return e?(e.innerText||'').trim():''};
    var walk=function(o){
      if(!o||typeof o!='object')return;
      if(Array.isArray(o)){o.forEach(walk);return}
      if([].concat(o['@type']).indexOf('JobPosting')>-1)L.push(o);
      if(o['@graph'])walk(o['@graph']);
    };
    d.querySelectorAll('script[type="application/ld+json"]').forEach(function(s){try{walk(JSON.parse(s.textContent))}catch(e){}});
    var j=!/[?&](currentJobId|vjk)=/.test(u)&&L.length==1?L[0]:{};
    var sel=String(getSelection()||'').trim();
    var panel=q('#job-details,.jobs-description,#jobDescriptionText,.show-more-less-html__markup,.job-description,[class*="jobDescription"],[data-testid*="job-description"]');
    var text=sel.length>200?sel:j.description?'':panel.length>200?panel:q('main,[role="main"],article')||d.body.innerText;
    var org=j.hiringOrganization||{};
    var data={
      v:1,u:u,
      n:String(j.title||''),
      h:q('.job-details-jobs-unified-top-card__job-title,[data-testid*="JobInfoHeader-title"],h1'),
      p:d.title||'',
      c:String(org.name||(typeof org=='string'?org:'')||q('.job-details-jobs-unified-top-card__company-name,.topcard__org-name-link,[data-testid="inlineHeader-companyName"],[data-company-name]')),
      d:text.slice(0,12000),
      m:text?'':String(j.description).slice(0,24000)
    };
    var to=${JSON.stringify(`${origin}/app#save=`)}+encodeURIComponent(JSON.stringify(data));
    var w=window.open(to,'_blank');
    if(!w)location.href=to;
  })();`;
  return `javascript:${encodeURIComponent(code.replace(/\n\s*/g, ''))}`;
}

const TRACKING = /^(utm_\w+|trk|trkInfo|trackingId|refId|ref|src|source|gclid|fbclid|msclkid|gh_src|lipi|position|pageNum|eBP|from|tk|advn|adid|xkcb|xpse|sjdu)$/i;

/** One address per job, so saving it twice is noticed. Empty for anything that isn't a web page. */
export function tidyJobUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return '';
  }
  if (!/^https?:$/.test(url.protocol)) return '';
  const on = (site: string) => new RegExp(`(^|\\.)${site}\\.`).test(url.hostname);
  const linkedIn = on('linkedin') && (url.searchParams.get('currentJobId') ?? url.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1]);
  if (linkedIn && /^\d+$/.test(linkedIn)) return `https://www.linkedin.com/jobs/view/${linkedIn}`;
  const indeed = on('indeed') && (url.searchParams.get('vjk') ?? url.searchParams.get('jk'));
  if (indeed && /^\w+$/.test(indeed)) return `${url.origin}/viewjob?jk=${indeed}`;
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  if (!/^#\/?\w*\//.test(url.hash)) url.hash = '';
  return url.toString().slice(0, 2000);
}

const SITES = /\s*[|–—-]\s*(linkedin|indeed(\.\w+)*|glassdoor(\.\w+)*|reed(\.co\.uk)?|totaljobs|monster(\.\w+)*|ziprecruiter|bayt(\.com)?|jobberman|stepstone(\.\w+)*|seek|jobs?|careers?|job search|job application)\s*$/i;
const NOT_A_TITLE = /^(careers?|jobs?|job (details|description|search)|search results|open(ings| positions)|vacanc(y|ies)|join us|home|apply( now)?|menu)$/i;
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 140);

/** Works out role and employer from a browser tab's title, as far as it says. */
export function fromPageTitle(raw: string): { title: string; company: string } {
  let text = oneLine(raw).replace(/^\(\d+\+?\)\s*/, '').replace(/^job application for\s+/i, '');
  while (SITES.test(text)) text = text.replace(SITES, '');
  const hiring = text.match(/^(.+?) (?:is )?hiring (?:an? )?(.+?)(?: in [^|]+)?$/i);
  if (hiring) return { title: hiring[2], company: hiring[1] };
  const at = text.match(/^(.+?)\s+(?:at|@)\s+(.+)$/);
  if (at) return { title: at[1], company: at[2] };
  const [title = '', company = ''] = text.split(/\s*[|–—]\s*|\s+-\s+/);
  return { title, company };
}

/** Reads what the bookmark put in the address. Anyone can make such a link, so nothing in it is trusted. */
export function readIncoming(hash: string): IncomingJob | null {
  const raw = hash.match(/^#save=(.+)$/s)?.[1];
  if (!raw) return null;
  try {
    const data = JSON.parse(decodeURIComponent(raw)) as Record<string, unknown>;
    const text = (key: string, max: number) => (typeof data[key] === 'string' ? (data[key] as string).slice(0, max) : '');
    const description = (text('d', 12_000) || stripHtml(text('m', 24_000)))
      .replace(/[ \t\u00a0]+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 12_000);
    const page = fromPageTitle(text('p', 400));
    const heading = oneLine(text('h', 400));
    const title = oneLine(stripHtml(text('n', 400))) || (heading && !NOT_A_TITLE.test(heading) ? heading : '') || (NOT_A_TITLE.test(page.title) ? '' : page.title);
    const url = tidyJobUrl(text('u', 4000));
    if (!description && !url) return null;
    return { title, company: oneLine(stripHtml(text('c', 400))) || (page.company !== title ? page.company : ''), url, description };
  } catch {
    return null;
  }
}

/** The same advert on the board already, by address or by its words. */
export const alreadySaved = (job: IncomingJob, sessions: SavedSession[]) =>
  sessions.find((s) => (job.url && s.jobUrl && tidyJobUrl(s.jobUrl) === job.url) || (job.description.length > 200 && s.jobDescription.trim() === job.description));

/** Too short to be a whole advert, so the match would mislead. */
export const looksPartial = (description: string) => description.trim().length < 400;
