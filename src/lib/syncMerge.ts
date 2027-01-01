import type { ApplicantDetails, InterviewPrep, MasterBullet, Preparation, ResumeData, SavedSession, TemplateId } from '../types';
import type { JobListing } from '../engine/jobFinder';

export interface Draft {
  jobUrl: string;
  jobDescription: string;
  resume: ResumeData;
  template: TemplateId;
  accentColor: string;
}

/** Everything that follows a person between devices. AI settings are left out because they hold a private key. */
export interface SyncData {
  draft: Draft | null;
  details: ApplicantDetails | null;
  sessions: SavedSession[];
  excluded: string[];
  master: MasterBullet[];
  preps: Preparation[];
  interviews: InterviewPrep[];
  keptJobs: JobListing[];
}

type ListName = 'sessions' | 'excluded' | 'master' | 'preps' | 'interviews' | 'keptJobs';
const ID: { [K in ListName]: (item: SyncData[K][number]) => string } = {
  sessions: (s) => s.id,
  excluded: (s) => s.toLowerCase(),
  master: (b) => b.id,
  preps: (p) => p.jobId,
  interviews: (p) => p.key,
  keptJobs: (j) => j.id,
};
const LISTS = Object.keys(ID) as ListName[];

/** Hash of each item as it was when this device last matched the server. */
export type Base = Record<string, string>;

/** The same text whatever order the fields are in, and with empty fields left out. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join()}]`;
  if (value && typeof value === 'object') {
    const fields = Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${fields.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join()}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** cyrb53: quick, and only used to notice change. */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const mark = (value: unknown) => hash(canonical(value));

export function baseOf(data: SyncData): Base {
  const base: Base = {};
  if (data.draft) base.draft = mark(data.draft);
  if (data.details) base.details = mark(data.details);
  for (const name of LISTS) for (const item of data[name]) base[`${name}/${ID[name](item as never)}`] = mark(item);
  return base;
}

export const sameData = (a: SyncData, b: SyncData) => canonical(baseOf(a)) === canonical(baseOf(b));

const time = (item: unknown) => {
  const { updatedAt = 0, editedAt = 0 } = item as { updatedAt?: number; editedAt?: number };
  return Math.max(updatedAt, editedAt);
};

/** Whether this resume and job are already among the saved applications. */
export function isSaved(draft: Draft, sessions: SavedSession[]): boolean {
  const work = (d: { jobDescription: string; resume: ResumeData }) => mark([d.jobDescription, d.resume]);
  const key = work(draft);
  return sessions.some((s) => work(s) === key);
}

/** Undefined stands for an item that isn't there. */
function pick<T>(key: string, here: T | undefined, there: T | undefined, base: Base): T | undefined {
  const was = base[key];
  const mine = here === undefined ? undefined : mark(here);
  const theirs = there === undefined ? undefined : mark(there);
  if (mine === theirs || theirs === was) return here;
  if (mine === was) return there;
  // Changed in both places. An edit beats a deletion, then the later edit wins.
  if (here === undefined) return there;
  if (there === undefined) return here;
  return time(there) > time(here) ? there : here;
}

/**
 * Brings two devices together. `base` is how things stood when this device last matched the server, which is
 * what tells an item deleted here from one added there. With no base, this device is joining for the first time.
 */
export function merge(here: SyncData, there: SyncData, base: Base): { data: SyncData; rescued: Draft | null } {
  const joining = !Object.keys(base).length;
  const data = {} as SyncData;
  for (const name of LISTS) {
    const id = ID[name] as (item: unknown) => string;
    const mine = new Map((here[name] as unknown[]).map((i) => [id(i), i]));
    const theirs = new Map((there[name] as unknown[]).map((i) => [id(i), i]));
    // Lists run newest first, so what the other device added goes on top.
    const order = [...[...theirs.keys()].filter((k) => !mine.has(k)), ...mine.keys()];
    (data as unknown as Record<string, unknown[]>)[name] = order
      .map((k) => pick(`${name}/${k}`, mine.get(k), theirs.get(k), base))
      .filter((i) => i !== undefined);
  }
  // A new device takes on the details and the open resume already being used elsewhere.
  data.details = (joining && there.details) || (pick('details', here.details ?? undefined, there.details ?? undefined, base) ?? null);
  data.draft = (joining && there.draft) || (pick('draft', here.draft ?? undefined, there.draft ?? undefined, base) ?? null);

  // Two different open resumes can't both stay open, so the one that gives way is kept as an application.
  let rescued: Draft | null = null;
  if (here.draft && there.draft && mark(here.draft) !== mark(there.draft)) {
    const changedHere = mark(here.draft) !== base.draft;
    const changedThere = mark(there.draft) !== base.draft;
    if (changedHere && changedThere) rescued = mark(data.draft) === mark(here.draft) ? there.draft : here.draft;
  }
  if (rescued && isSaved(rescued, data.sessions)) rescued = null;
  return { data, rescued };
}
