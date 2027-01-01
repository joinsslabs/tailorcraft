import type { SavedSession } from '../types';
import { nextStep, wasSent } from './tracker';

const DAY = 86_400_000;
/** Employers rarely answer sooner, so newer applications aren't counted as silence. */
export const TIME_TO_ANSWER = 14;
/** Silence this long usually means no. */
const GONE_QUIET = 30;
/** Fewer than this in a group says nothing about the group. */
export const ENOUGH = 5;
export const WEEKS = 8;

export const sentAt = (s: SavedSession) => s.appliedAt ?? s.updatedAt;
const interviewed = (s: SavedSession) => Boolean(s.interviewedAt) || s.status === 'interviewing' || s.status === 'offer';
const offered = (s: SavedSession) => Boolean(s.offerAt) || s.status === 'offer';

/** The Monday a moment falls in, in the person's own time zone. */
export function weekOf(at: number): number {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
}
const weeksBefore = (week: number, n: number) => {
  const d = new Date(week);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * n).getTime();
};

export interface Group {
  name: string;
  /** Applications sent long enough ago to have had an answer. */
  counted: number;
  interviews: number;
}

/** The chance of a gap at least this big if the two groups were really the same (Fisher's exact test, one side). */
export function chanceOfGap(a: Group, b: Group): number {
  const total = a.counted + b.counted;
  const wins = a.interviews + b.interviews;
  const log = [0];
  for (let i = 1; i <= total; i++) log[i] = log[i - 1] + Math.log(i);
  const choose = (n: number, k: number) => log[n] - log[k] - log[n - k];
  let sum = 0;
  for (let k = a.interviews; k <= Math.min(wins, a.counted); k++) {
    if (wins - k <= b.counted) sum += Math.exp(choose(a.counted, k) + choose(b.counted, wins - k) - choose(total, wins));
  }
  return Math.min(1, sum);
}

/** The group that is clearly ahead of every other, or null while it could be luck. */
export function clearLeader(groups: Group[]): Group | null {
  const able = groups.filter((g) => g.counted >= ENOUGH).sort((a, b) => b.interviews / b.counted - a.interviews / a.counted);
  if (able.length < 2) return null;
  return able.slice(1).every((g) => chanceOfGap(able[0], g) <= 0.05) ? able[0] : null;
}

function groupBy(sessions: SavedSession[], nameOf: (s: SavedSession) => string | null): Group[] {
  const groups = new Map<string, Group>();
  for (const s of sessions) {
    const name = nameOf(s)?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const g = groups.get(key) ?? { name, counted: 0, interviews: 0 };
    g.counted++;
    if (interviewed(s)) g.interviews++;
    groups.set(key, g);
  }
  return [...groups.values()];
}

export interface Todo {
  session: SavedSession;
  text: string;
  action: 'follow-up' | 'prepare' | 'open';
}

export interface Progress {
  sent: number;
  interviews: number;
  offers: number;
  counted: Group;
  weeks: { start: number; sent: number }[];
  thisWeek: number;
  /** Weeks in a row that reached the goal. This week counts once it gets there, and doesn't break the run before then. */
  streak: number;
  /** Typical days from applying to an interview, once there are a few to go on. */
  daysToInterview: number | null;
  byMatch: Group[];
  byHeadline: Group[];
  todo: Todo[];
  quiet: number;
}

const MATCHES = { high: 'Strong match, 60% or more', mid: 'Fair match, 35% to 59%', low: 'Weak match, under 35%' } as const;

export function progressOf(sessions: SavedSession[], scoreOf: (s: SavedSession) => number | null, goal: number, now: number): Progress {
  const sent = sessions.filter(wasSent);
  // Judged by age alone. Counting quick interviews but not recent silence would flatter the result.
  const counted = sent.filter((s) => now - sentAt(s) >= TIME_TO_ANSWER * DAY);
  const isQuiet = (s: SavedSession) => s.status === 'applied' && !s.nextDate && now - sentAt(s) >= GONE_QUIET * DAY;
  const current = weekOf(now);
  const perWeek = new Map<number, number>();
  for (const s of sent) perWeek.set(weekOf(sentAt(s)), (perWeek.get(weekOf(sentAt(s))) ?? 0) + 1);
  const inWeek = (n: number) => perWeek.get(weeksBefore(current, n)) ?? 0;

  let streak = inWeek(0) >= goal ? 1 : 0;
  for (let n = 1; inWeek(n) >= goal; n++) streak++;

  const waits = sent
    .filter((s) => s.appliedAt && s.interviewedAt && s.interviewedAt - s.appliedAt >= DAY)
    .map((s) => Math.round((s.interviewedAt! - s.appliedAt!) / DAY))
    .sort((a, b) => a - b);

  const match = (s: SavedSession) => {
    const score = scoreOf(s);
    return score === null ? null : score >= 60 ? MATCHES.high : score >= 35 ? MATCHES.mid : MATCHES.low;
  };
  const order = Object.values(MATCHES) as string[];

  const due = sessions.filter((s) => nextStep(s, now).due && !isQuiet(s));
  const urgent = (s: SavedSession) => (s.status === 'interviewing' ? 0 : 1);
  const todo: Todo[] = due
    .sort((a, b) => urgent(a) - urgent(b) || sentAt(b) - sentAt(a))
    .map((session) => {
      const step = nextStep(session, now);
      const coming = session.status === 'interviewing' && /^Interview (today|tomorrow)/.test(step.text);
      return { session, text: step.text, action: step.followUp ? 'follow-up' : coming && session.jobDescription.trim() ? 'prepare' : 'open' };
    });
  // Drafts worth finishing come after anything with a date on it.
  const drafts = sessions
    .filter((s) => (s.status || 'draft') === 'draft' && !due.includes(s) && (scoreOf(s) ?? 0) >= 35)
    .sort((a, b) => scoreOf(b)! - scoreOf(a)!)
    .map((session): Todo => ({ session, text: `A ${scoreOf(session)}% match. Finish it and apply`, action: 'open' }));

  return {
    sent: sent.length,
    interviews: sent.filter(interviewed).length,
    offers: sent.filter(offered).length,
    counted: { name: 'All', counted: counted.length, interviews: counted.filter(interviewed).length },
    weeks: Array.from({ length: WEEKS }, (_, i) => ({ start: weeksBefore(current, WEEKS - 1 - i), sent: inWeek(WEEKS - 1 - i) })),
    thisWeek: inWeek(0),
    streak,
    daysToInterview: waits.length >= 3 ? waits[Math.floor(waits.length / 2)] : null,
    byMatch: groupBy(counted, match).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)),
    byHeadline: groupBy(counted, (s) => s.resume.headline).sort((a, b) => b.counted - a.counted).slice(0, 5),
    todo: [...todo, ...drafts].slice(0, 5),
    quiet: sent.filter(isQuiet).length,
  };
}

/** Skills asked for by the most adverts among those given, leaving out one-offs. */
export function commonGaps(missingPerAdvert: string[][]): { skill: string; adverts: number }[] {
  const counts = new Map<string, number>();
  for (const missing of missingPerAdvert) for (const skill of new Set(missing)) counts.set(skill, (counts.get(skill) ?? 0) + 1);
  return [...counts]
    .filter(([, n]) => n >= 2)
    .map(([skill, adverts]) => ({ skill, adverts }))
    .sort((a, b) => b.adverts - a.adverts || a.skill.localeCompare(b.skill))
    .slice(0, 8);
}
