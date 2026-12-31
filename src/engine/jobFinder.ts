import { api } from '../lib/api';
import type { ExtractedKeyword, ResumeData } from '../types';
import { analyzeResumeAgainstJD } from './analyzer';

export interface JobListing {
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
  /** "stated": the employer offers visa help. "possible": it can sponsor there, but the advert doesn't say. */
  visa?: 'stated' | 'possible';
  visaNote?: string;
  postedAt: number;
  relevance: number;
}

export interface DiscoveredJob extends JobListing {
  /** Null when the advert names too few skills for a score to mean anything. */
  matchScore: number | null;
  matched: string[];
  missing: string[];
  warnings: string[];
}

/** Where a search can look. */
export const COUNTRIES = (() => {
  const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
  const codes =
    'AE AR AT AU BE BG BR CA CH CL CO CR CY CZ DE DK EE EG ES FI FR GB GH GR HK HR HU ID IE IL IN IT JP KE KR LT LU LV MA MT MX MY NG NL NO NZ PE PH PK PL PT QA RO RS RW SA SE SG SI SK TH TN TR TW TZ UA UG US UY VN ZA ZM ZW';
  return codes
    .split(' ')
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name));
})();

const MIN_KEYWORDS = 3;

const terms = (keywords: ExtractedKeyword[], present: boolean) =>
  keywords.filter((k) => k.presentInResume === present && k.category !== 'action').map((k) => k.term);

/** The experience the advert asks for, in years, or null when it doesn't say. */
export function yearsRequired(description: string): number | null {
  const found = [
    ...description.matchAll(/(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:years|yrs)\b([^.\n]{0,60})/gi),
  ]
    .filter((m) => /experience|exp\b|working|professional|in\b|of\b|as\b|with\b/i.test(m[2]) && !/\bago\b|\bold\b|founded|history/i.test(m[2]))
    .map((m) => Number(m[1]))
    .filter((n) => n > 0 && n <= 20);
  return found.length ? Math.max(...found) : null;
}

/** Years covered by the dated jobs on the resume, counting overlaps once, or null without dates. */
export function yearsWorked(resume: ResumeData, now = new Date()): number | null {
  const point = (text: string, end: boolean): number | null => {
    if (/present|current|now|today/i.test(text)) return now.getFullYear() + now.getMonth() / 12;
    const year = text.match(/\b(19|20)\d{2}\b/)?.[0];
    if (!year) return null;
    const month = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').findIndex((m) => text.toLowerCase().includes(m));
    const numbered = Number(text.match(/^(\d{1,2})\s?[/.]/)?.[1] ?? 0) - 1; // "03/2017"
    if (numbered >= 0 && numbered < 12) return Number(year) + (numbered + (end ? 1 : 0)) / 12;
    return Number(year) + (month >= 0 ? (month + (end ? 1 : 0)) / 12 : end ? 0.5 : 0);
  };
  const spans = resume.experience
    .map((e) => [point(e.startDate, false), point(e.endDate, true)] as const)
    .filter((s): s is readonly [number, number] => s[0] !== null && s[1] !== null && s[1] >= s[0])
    .sort((a, b) => a[0] - b[0]);
  if (!spans.length) return null;
  let total = 0;
  let reached = -Infinity;
  for (const [start, end] of spans) {
    total += Math.max(0, end - Math.max(start, reached));
    reached = Math.max(reached, end);
  }
  return total;
}

export function assessJob(job: JobListing, resume: ResumeData, excludedSkills: string[]): DiscoveredJob {
  const { atsScore, keywords } = analyzeResumeAgainstJD(resume, job.description, new Map(), excludedSkills);
  const warnings: string[] = [];
  const wants = yearsRequired(job.description);
  const has = yearsWorked(resume);
  if (wants !== null && has !== null && wants > has + 1) {
    warnings.push(`Asks for ${wants}+ years. Your resume shows about ${Math.round(has)}.`);
  }
  if (/\b(security clearance|clearance required|ts\/sci)\b/i.test(job.description)) {
    warnings.push('Mentions a security clearance.');
  }
  const skills = keywords.filter((k) => k.category !== 'action');
  return {
    ...job,
    matchScore: skills.length >= MIN_KEYWORDS ? atsScore : null,
    matched: terms(keywords, true),
    missing: terms(keywords, false),
    warnings,
  };
}

/** Skills decide most of the order; how closely the title fits the search decides the rest. */
const rank = (job: DiscoveredJob) =>
  (job.matchScore ?? 15) * 0.6 + job.relevance * 40 - job.warnings.length * 8 - (job.visa === 'possible' && !job.remote ? 12 : 0);

/** Job titles worth searching for, from the resume's headline and its most recent jobs. */
export function suggestedSearches(resume: ResumeData): string[] {
  const titles = [resume.headline, ...resume.experience.map((e) => e.role)]
    .map((t) => t.split(/\s*[|•·,/(]\s*|\s+[-–—]\s+|\s+at\s+/)[0].trim())
    .filter((t) => t.length > 2 && t.length <= 40);
  return titles.filter((t, i) => titles.findIndex((o) => o.toLowerCase() === t.toLowerCase()) === i).slice(0, 4);
}

const US_STATES = new Set(
  'AL AK AZ AR CA CO CT DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA RI SC SD TN TX UT VA VT WA WI WV WY DC'.split(' ')
);

/** The country at the end of "Lagos, Nigeria" or "Austin, TX", when it is one we can search. */
export function countryOf(location: string): string {
  const last = location.split(',').pop()?.trim() ?? '';
  if (location.includes(',') && US_STATES.has(last)) return 'US';
  if (/^(usa|u\.s\.a?\.?|united states of america)$/i.test(last)) return 'US';
  if (/^(uk|u\.k\.|england|scotland|wales|northern ireland)$/i.test(last)) return 'GB';
  return COUNTRIES.find((c) => c.name.toLowerCase() === last.toLowerCase())?.code ?? '';
}

/** Cuts an advert into pieces so the skills found in it can be marked where they appear. */
export function markSkills(text: string, has: string[], lacks: string[]): { text: string; mark?: 'has' | 'lacks' }[] {
  const owned = new Set(has.map((t) => t.toLowerCase()));
  const terms = [...has, ...lacks].sort((a, b) => b.length - a.length);
  if (!terms.length) return [{ text }];
  const find = new RegExp(`(?<![\\w+#])(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w+#])`, 'gi');
  return text
    .split(find)
    .filter(Boolean)
    .map((part) => {
      const term = terms.find((t) => t.toLowerCase() === part.toLowerCase());
      return term ? { text: part, mark: owned.has(term.toLowerCase()) ? ('has' as const) : ('lacks' as const) } : { text: part };
    });
}

export async function searchSimilarRoles(
  query: string,
  country: string,
  resume: ResumeData,
  excludedSkills: string[]
): Promise<DiscoveredJob[]> {
  const { jobs } = await api<{ jobs: JobListing[] }>(
    `/api/search-jobs?${new URLSearchParams({ q: query, country })}`
  );
  return jobs.map((job) => assessJob(job, resume, excludedSkills)).sort((a, b) => rank(b) - rank(a));
}
