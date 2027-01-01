import type { ApplicationStatus, SavedSession } from '../types';

export const STAGES: { id: ApplicationStatus; name: string; empty: string }[] = [
  { id: 'draft', name: 'Draft', empty: 'Jobs you’re still preparing' },
  { id: 'applied', name: 'Applied', empty: 'Sent, waiting to hear back' },
  { id: 'interviewing', name: 'Interviewing', empty: 'Interviews booked or done' },
  { id: 'offer', name: 'Offer', empty: 'The good news goes here' },
  { id: 'closed', name: 'Closed', empty: 'Move a job here when they say no, go quiet, or you change your mind' },
];

/** Whether it was ever sent. A draft closed without applying wasn't. */
export const wasSent = (s: SavedSession) => (s.status === 'closed' ? Boolean(s.appliedAt) : Boolean(s.status) && s.status !== 'draft');

/** Moves an application and remembers how far it got. Moving it back forgets, because that means it was a mistake. */
export function moveTo(s: SavedSession, status: ApplicationStatus, now: number): SavedSession {
  const next = { ...s, status, updatedAt: now };
  // A reminder isn't an interview date, and an interview that led to an offer is over.
  if (s.status !== status && (status === 'interviewing' || (status === 'offer' && s.status === 'interviewing'))) {
    next.nextDate = undefined;
    next.nextTime = undefined;
  }
  if (status === 'closed') {
    // Applications saved before these dates were kept still get credit for where they were.
    if (wasSent(s)) next.appliedAt ??= s.updatedAt;
    if (s.status === 'interviewing' || s.status === 'offer') next.interviewedAt ??= s.updatedAt;
    if (s.status === 'offer') next.offerAt ??= s.updatedAt;
    return next;
  }
  if (status === 'draft') return { ...next, appliedAt: undefined, interviewedAt: undefined, offerAt: undefined };
  next.appliedAt ??= now;
  if (status === 'applied') return { ...next, interviewedAt: undefined, offerAt: undefined };
  next.interviewedAt ??= now;
  next.offerAt = status === 'offer' ? (next.offerAt ?? now) : undefined;
  return next;
}

const DAY = 86_400_000;
export const FOLLOW_UP_DAYS = 7;

const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
/** A date input's value as a moment in the person's own time zone. */
export const dayOf = (date: string) => new Date(`${date}T00:00`).getTime();
/** When an interview starts, or null when only the day is known. */
export function timeOf(s: SavedSession): number | null {
  if (!s.nextDate || !/^\d\d:\d\d$/.test(s.nextTime ?? '')) return null;
  const at = new Date(`${s.nextDate}T${s.nextTime}`).getTime();
  return Number.isFinite(at) ? at : null;
}
const days = (n: number) => (n === 1 ? '1 day' : `${n} days`);

/** What to do next about an application, and whether it needs doing now. */
export function nextStep(s: SavedSession, now: number): { text: string; due: boolean; followUp: boolean } {
  const status = s.status || 'draft';
  if (status === 'closed') return { text: s.offerAt ? 'Got an offer' : s.interviewedAt ? 'Got an interview' : s.appliedAt ? 'Applied' : 'Not sent', due: false, followUp: false };
  if (status === 'offer' && s.offer?.replyBy && Number.isFinite(dayOf(s.offer.replyBy))) {
    const left = Math.round((dayOf(s.offer.replyBy) - midnight(now)) / DAY);
    if (left < 0) return { text: `Your answer was due ${days(-left)} ago`, due: true, followUp: false };
    return { text: left === 0 ? 'Answer them today' : left === 1 ? 'Answer them by tomorrow' : `${days(left)} left to answer`, due: left <= 3, followUp: false };
  }
  if (s.nextDate && Number.isFinite(dayOf(s.nextDate))) {
    const left = Math.round((dayOf(s.nextDate) - midnight(now)) / DAY);
    const what = status === 'interviewing' ? 'Interview' : 'Reminder';
    const time = status === 'interviewing' ? timeOf(s) : null;
    const at = time === null ? '' : ` at ${new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
    if (left >= 0) return { text: left === 0 ? `${what} today${at}` : left === 1 ? `${what} tomorrow${at}` : `${what} in ${days(left)}`, due: left <= 1, followUp: false };
    if (status === 'interviewing') return { text: 'Interview done. Send a thank-you note', due: left >= -3, followUp: false };
    return { text: `${what} was ${days(-left)} ago`, due: true, followUp: false };
  }
  if (status === 'applied') {
    const since = Math.round((midnight(now) - midnight(s.appliedAt ?? s.updatedAt)) / DAY);
    if (since >= FOLLOW_UP_DAYS) return { text: `Sent ${days(since)} ago. Time to follow up`, due: true, followUp: true };
    return { text: since < 1 ? 'Sent today' : `Sent ${days(since)} ago`, due: false, followUp: false };
  }
  if (status === 'draft' && s.untailored) return { text: 'Tailor your resume for it', due: false, followUp: false };
  if (status === 'draft') return { text: 'Finish it and apply', due: false, followUp: false };
  if (status === 'interviewing') return { text: 'Add the interview date', due: false, followUp: false };
  return { text: 'Reply before the offer expires', due: false, followUp: false };
}

/** Applications that need attention first, then the most recently changed. */
export const byUrgency = (now: number) => (a: SavedSession, b: SavedSession) =>
  Number(nextStep(b, now).due) - Number(nextStep(a, now).due) || b.updatedAt - a.updatedAt;

/** Splits "Nurse — Acme" when the company wasn't saved on its own. */
export function titleOf(s: SavedSession): { title: string; company: string } {
  const [title, rest = ''] = s.name.split(' — ');
  return { title, company: s.company || rest };
}

/** A short message that says only what the app knows is true. */
export function followUpMessage(s: SavedSession): string {
  const { title, company } = titleOf(s);
  const sent = new Date(s.appliedAt ?? s.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
  return `Hello,\n\nI applied for the ${title} role${company ? ` at ${company}` : ''} on ${sent} and I’m still very interested. Could you tell me where the process stands, or whether you need anything else from me?\n\nThank you,\n${s.resume.name}`;
}
