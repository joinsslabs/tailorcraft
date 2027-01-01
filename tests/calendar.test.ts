import { expect, it } from 'vitest';
import { calendarFile, eventsFor, googleLink } from '../src/engine/calendar';
import { moveTo, nextStep } from '../src/engine/tracker';
import type { SavedSession } from '../src/types';

const now = new Date(2026, 4, 20, 10).getTime();
const s = (o: Partial<SavedSession>) => ({ id: 'a', name: 'Nurse — City Clinic', updatedAt: now, ...o }) as SavedSession;
const unfold = (f: string) => f.replace(/\r\n /g, '');

it('follows up a week after applying, until that has passed or a date is set', () => {
  const [e] = eventsFor(s({ status: 'applied', appliedAt: new Date(2026, 4, 28, 23, 30).getTime() }), now);
  expect(e).toMatchObject({ title: 'Follow up: Nurse at City Clinic', end: null, start: new Date(2026, 5, 4) });
  expect(eventsFor(s({ status: 'applied', appliedAt: now - 8 * 864e5 }), now)).toEqual([]);
  expect(eventsFor(s({ status: 'applied', appliedAt: now, nextDate: '2026-05-22' }), now).map((x) => x.title)).toEqual(['Reminder: Nurse at City Clinic']);
});

it('covers interviews and offers, and leaves out what is over', () => {
  const timed = eventsFor(s({ status: 'interviewing', nextDate: '2026-05-21', nextTime: '14:30' }), now)[0];
  expect(timed.start).toEqual(new Date(2026, 4, 21, 14, 30));
  expect(timed.end).toEqual(new Date(2026, 4, 21, 15, 30));
  expect(eventsFor(s({ status: 'interviewing', nextDate: '2026-05-20', nextTime: '08:00' }), now)).toEqual([]);
  expect(eventsFor(s({ status: 'interviewing', nextDate: '2026-05-20' }), now)).toHaveLength(1);
  expect(eventsFor(s({ status: 'interviewing', nextDate: 'soon' }), now)).toEqual([]);
  expect(eventsFor(s({ status: 'offer', offer: { replyBy: '2026-05-30' } as SavedSession['offer'] }), now)[0].title).toMatch(/^Answer the offer/);
  expect(eventsFor(s({ status: 'closed', nextDate: '2026-05-30' }), now)).toEqual([]);
  expect(eventsFor(s({ status: 'draft' }), now)).toEqual([]);
});

it('writes a file calendars can read', () => {
  const events = [
    ...eventsFor(s({ status: 'interviewing', nextDate: '2026-05-21', nextTime: '14:30', note: 'asked for 90k', jobUrl: 'https://a.co/1' }), now),
    ...eventsFor(s({ id: 'b', name: `Chef; Head, ${'é'.repeat(80)}\r\nBEGIN:VEVENT — Café`, status: 'draft', nextDate: '2026-05-31' }), now),
  ];
  const file = calendarFile(events, now);
  for (const line of file.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  expect(file.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  const text = unfold(file);
  expect(text.match(/^BEGIN:VEVENT$/gm)).toHaveLength(2);
  expect(text).toContain(`DTSTART:${new Date(2026, 4, 21, 14, 30).toISOString().replace(/[-:]|\.000/g, '')}`);
  expect(text).toContain('DTSTART;VALUE=DATE:20260531\r\nDTEND;VALUE=DATE:20260601');
  expect(text).toContain('SUMMARY:Reminder: Chef\\; Head\\, é');
  expect(text).toMatch(/TRIGGER:-PT24H[\s\S]*TRIGGER:-PT1H[\s\S]*TRIGGER:PT9H/);
  expect(text).not.toContain('90k');
  expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
});

it('fills in Google Calendar', () => {
  const url = new URL(googleLink(eventsFor(s({ status: 'draft', nextDate: '2026-12-31' }), now)[0]));
  expect(url.host).toBe('calendar.google.com');
  expect(url.searchParams.get('dates')).toBe('20261231/20270101');
  expect(url.searchParams.get('text')).toBe('Reminder: Nurse at City Clinic');
});

it('doesn’t take a reminder for an interview date', () => {
  const moved = moveTo(s({ status: 'applied', nextDate: '2026-05-22' }), 'interviewing', now);
  expect(nextStep(moved, now).text).toBe('Add the interview date');
  const booked = { ...moved, nextDate: '2026-05-21', nextTime: '14:30' };
  expect(nextStep(booked, now).text).toMatch(/^Interview tomorrow at .*30/);
  expect(moveTo(booked, 'interviewing', now).nextDate).toBe('2026-05-21');
  expect(moveTo(booked, 'offer', now).nextDate).toBeUndefined();
});
