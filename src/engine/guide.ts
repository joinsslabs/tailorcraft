import { SAMPLE_PRESETS } from '../data/samples';
import type { ResumeData } from '../types';

export const STEPS = ['resume', 'job', 'edits', 'download', 'save'] as const;
export type Step = (typeof STEPS)[number];

/** Null until the guide has been opened once on this device. */
export interface GuideState {
  done: Step[];
  /** They closed the reminder bar, or finished it. */
  hidden: boolean;
}

/** Enough edits to get the idea, without making the whole list feel like homework. */
const ENOUGH_EDITS = 5;

/** True once it's the person's own resume, not a sample (even an edited one) or an empty page. */
export const isOwnResume = (r: ResumeData) =>
  Boolean(r.name.trim() || r.experience.length || r.summary.trim()) && !SAMPLE_PRESETS.some((p) => p.resume.name === r.name && p.resume.email === r.email);

export const isOwnJob = (text: string) => Boolean(text.trim()) && !SAMPLE_PRESETS.some((p) => p.jobDescription.trim() === text.trim());

export interface Work {
  resume: ResumeData;
  jobDescription: string;
  reviewed: number;
  pending: number;
  saved: number;
}

/** Steps that are finished now, added to those finished before. A new job doesn't undo what was learnt. */
export function stepsDone(before: Step[], w: Work): Step[] {
  const resume = isOwnResume(w.resume);
  const job = isOwnJob(w.jobDescription);
  const now: Record<Step, boolean> = {
    resume,
    job,
    edits: resume && job && w.reviewed + w.pending > 0 && (w.pending === 0 || w.reviewed >= ENOUGH_EDITS),
    download: false,
    save: w.saved > 0,
  };
  return STEPS.filter((s) => now[s] || before.includes(s));
}

export const editsLeft = (w: Pick<Work, 'reviewed' | 'pending'>) => Math.max(0, Math.min(ENOUGH_EDITS, w.reviewed + w.pending) - w.reviewed);

/** What to warn about when a resume was read badly, so it's fixed before it's tailored. */
export function readingProblem(r: ResumeData): string | null {
  const jobs = r.experience.length;
  const skills = r.skills.reduce((n, g) => n + g.items.length, 0);
  if (!jobs && !skills) return 'We couldn’t find any jobs or skills in it. Try a Word file, or paste the text instead.';
  if (!jobs) return 'We couldn’t find your jobs in it. You can add them under Your Resume.';
  if (!skills) return 'We couldn’t find a skills list in it. You can add one under Your Resume.';
  return null;
}
