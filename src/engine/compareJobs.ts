import { assessJob, yearsRequired, type DiscoveredJob, type JobListing } from './jobFinder';
import type { ResumeData } from '../types';

/** A job that can be compared, wherever in the app it came from. */
export interface Candidate {
  key: string;
  from: 'active' | 'saved' | 'found';
  job: JobListing;
}

export interface Compared extends Candidate {
  fit: DiscoveredJob;
  years: number | null;
}

/** A job known only by its advert, such as one pasted into the editor. */
export const fromAdvert = (key: string, title: string, company: string, url: string, description: string): JobListing => ({
  id: key, title, company, location: '', url, description, source: '', sourceUrl: url, salary: '', remote: false, postedAt: 0, relevance: 1,
});

export function compare(candidates: Candidate[], resume: ResumeData, excludedSkills: string[]): Compared[] {
  const seen = new Set<string>();
  return candidates
    .filter(({ job }) => {
      const keys = [job.url, job.description.trim().slice(0, 400)].filter(Boolean);
      if (!job.description.trim() || keys.some((k) => seen.has(k))) return false;
      keys.forEach((k) => seen.add(k));
      return true;
    })
    .map((c) => ({ ...c, fit: assessJob(c.job, resume, excludedSkills), years: yearsRequired(c.job.description) }));
}

const order = (a: Compared, b: Compared) =>
  (b.fit.matchScore ?? -1) - (a.fit.matchScore ?? -1) || a.fit.warnings.length - b.fit.warnings.length;

/** Below this many skills, one match more or less swings the score too far to lead with it. */
export const FEW_SKILLS = 6;
export const skillCount = (c: Compared) => c.fit.matched.length + c.fit.missing.length;

/** The active job, then the jobs that fit the resume best. */
export function suggestColumns(all: Compared[], count: number): string[] {
  const active = all.find((c) => c.from === 'active');
  const rest = all.filter((c) => c !== active && c.fit.matchScore !== null).sort((a, b) => Number(skillCount(b) >= FEW_SKILLS) - Number(skillCount(a) >= FEW_SKILLS) || order(a, b));
  return [...(active ? [active] : []), ...rest].slice(0, count).map((c) => c.key);
}

/** The best fit among the jobs shown, or null when two are too close to call. */
export function bestFit(columns: Compared[]): Compared | null {
  const [first, second] = columns.filter((c) => c.fit.matchScore !== null).sort(order);
  if (!first || !second) return null;
  return first.fit.matchScore! - second.fit.matchScore! >= 3 ? first : null;
}

export interface SkillRow {
  skill: string;
  has: boolean;
  /** For each job, whether its advert asks for this skill. */
  asked: boolean[];
}

/** Every skill the jobs ask for: gaps first, and within those the skills most of the jobs want. */
export function skillRows(columns: Compared[]): SkillRow[] {
  const rows = new Map<string, SkillRow>();
  columns.forEach((c, i) => {
    for (const [terms, has] of [[c.fit.matched, true], [c.fit.missing, false]] as const) {
      for (const skill of terms) {
        const row = rows.get(skill.toLowerCase()) ?? { skill, has, asked: columns.map(() => false) };
        row.asked[i] = true;
        rows.set(skill.toLowerCase(), row);
      }
    }
  });
  const count = (r: SkillRow) => r.asked.filter(Boolean).length;
  return [...rows.values()].sort((a, b) => Number(a.has) - Number(b.has) || count(b) - count(a) || a.skill.localeCompare(b.skill));
}
