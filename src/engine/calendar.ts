import type { SavedSession } from '../types';
import { dayOf, FOLLOW_UP_DAYS, timeOf, titleOf } from './tracker';

export interface CalendarEvent {
  /** The same for the same date on the same job, so calendars that support it update rather than repeat. */
  uid: string;
  title: string;
  details: string;
  start: Date;
  /** Null when it lasts all day. */
  end: Date | null;
  /** When to remind them, in minutes after the start. Negative is before. */
  alarms: number[];
}

const HOUR = 60;
const MORNING = 9 * HOUR;

const plusDays = (at: Date, n: number) => new Date(at.getFullYear(), at.getMonth(), at.getDate() + n);

/** What's still to come for one application. Anything before today is left out. */
export function eventsFor(s: SavedSession, now: number): CalendarEvent[] {
  const status = s.status || 'draft';
  if (status === 'closed') return [];
  const { title, company } = titleOf(s);
  const job = company ? `${title} at ${company}` : title;
  // Notes stay out: they can hold pay or names, and calendars are often shared.
  const link = s.jobUrl && /^https?:/.test(s.jobUrl) ? `Advert: ${s.jobUrl}` : '';
  const details = (...lines: string[]) => [...lines, link].filter(Boolean).join('\n');
  const out: CalendarEvent[] = [];
  const allDay = (kind: string, name: string, at: Date, text: string, alarms = [MORNING]) =>
    out.push({ uid: `${s.id}-${kind}@tailorcraftedcv`, title: `${name}: ${job}`, details: details(text), start: at, end: null, alarms });

  const date = s.nextDate ? dayOf(s.nextDate) : NaN;
  if (Number.isFinite(date)) {
    const time = timeOf(s);
    if (status !== 'interviewing') allDay('reminder', 'Reminder', new Date(date), '');
    else if (time === null) allDay('interview', 'Interview', new Date(date), 'Add the time when you have it.', [MORNING - 24 * HOUR, 7 * HOUR]);
    else out.push({ uid: `${s.id}-interview@tailorcraftedcv`, title: `Interview: ${job}`, details: details('Set to one hour. Change it if yours is longer.'), start: new Date(time), end: new Date(time + HOUR * 60_000), alarms: [-24 * HOUR, -HOUR] });
  } else if (status === 'applied') {
    allDay('followup', 'Follow up', plusDays(new Date(s.appliedAt ?? s.updatedAt), FOLLOW_UP_DAYS), 'Ask where things stand, if you haven’t heard back.');
  }
  const reply = status === 'offer' && s.offer?.replyBy ? dayOf(s.offer.replyBy) : NaN;
  if (Number.isFinite(reply)) allDay('reply', 'Answer the offer', new Date(reply), 'The last day to reply.', [MORNING - 48 * HOUR, MORNING]);

  const today = plusDays(new Date(now), 0).getTime();
  return out.filter((e) => (e.end ? e.end.getTime() > now : e.start.getTime() >= today));
}

const two = (n: number) => String(n).padStart(2, '0');
const dayStamp = (d: Date) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`;
/** In UTC, so it lands at the right moment whatever zone the calendar is in. */
const timeStamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, '');

const escapeText = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\r|\n/g, '\\n');
const plain = (s: string) => Array.from(s, (c) => (c < ' ' && c !== '\n' ? ' ' : c)).join('');

/** Calendar files allow 75 bytes a line. A longer one carries on after a space, and never splits a character. */
function fold(line: string): string {
  const size = (c: string) => new TextEncoder().encode(c).length;
  let out = '';
  let used = 0;
  for (const c of line) {
    if (used + size(c) > 75) {
      out += '\r\n ';
      used = 1;
    }
    out += c;
    used += size(c);
  }
  return out;
}

const trigger = (minutes: number) => {
  const n = Math.abs(minutes);
  return `${minutes < 0 ? '-' : ''}PT${n % HOUR ? `${n}M` : `${n / HOUR}H`}`;
};

/** A calendar file that Apple, Outlook, Google and phone calendars can read. */
export function calendarFile(events: CalendarEvent[], now: number): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SSLABS//TailorCraftedCV//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  for (const e of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${plain(e.uid)}`,
      `DTSTAMP:${timeStamp(new Date(now))}`,
      // Newer files win when the same date is added again.
      `SEQUENCE:${Math.floor(now / 60_000)}`,
      e.end ? `DTSTART:${timeStamp(e.start)}` : `DTSTART;VALUE=DATE:${dayStamp(e.start)}`,
      e.end ? `DTEND:${timeStamp(e.end)}` : `DTEND;VALUE=DATE:${dayStamp(plusDays(e.start, 1))}`,
      `SUMMARY:${escapeText(plain(e.title).replace(/\n/g, ' '))}`
    );
    if (e.details) lines.push(`DESCRIPTION:${escapeText(plain(e.details))}`);
    lines.push('CLASS:PRIVATE', `TRANSP:${e.end ? 'OPAQUE' : 'TRANSPARENT'}`);
    for (const a of e.alarms) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(plain(e.title).replace(/\n/g, ' '))}`, `TRIGGER:${trigger(a)}`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

/** Opens Google Calendar with the event filled in. Nothing is added until they save it there. */
export function googleLink(e: CalendarEvent): string {
  const dates = e.end ? `${timeStamp(e.start)}/${timeStamp(e.end)}` : `${dayStamp(e.start)}/${dayStamp(plusDays(e.start, 1))}`;
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates, details: e.details })}`;
}
