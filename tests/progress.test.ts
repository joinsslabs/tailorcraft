import { expect, it } from 'vitest';
import { chanceOfGap, clearLeader, commonGaps, progressOf, weekOf } from '../src/engine/progress';
import { moveTo, nextStep, wasSent } from '../src/engine/tracker';
import type { SavedSession } from '../src/types';

const DAY = 86_400_000;
const now = new Date(2027, 0, 14, 12).getTime(); // a Thursday
let n = 0;
const app = (over: Partial<SavedSession> = {}, headline = 'Nurse'): SavedSession =>
  ({ id: `s${++n}`, name: 'Nurse — Trust', status: 'applied', updatedAt: now, jobDescription: 'x', resume: { headline }, template: 'modern', accentColor: '', ...over }) as SavedSession;
const sent = (days: number, over: Partial<SavedSession> = {}, headline?: string) => app({ appliedAt: now - days * DAY, ...over }, headline);
const of = (sessions: SavedSession[], goal = 2, score: number | null = 50) => progressOf(sessions, () => score, goal, now);

it('remembers how far an application got after it closes', () => {
  const draft = app({ status: 'draft' });
  const interview = moveTo(moveTo(draft, 'applied', now - 9 * DAY), 'interviewing', now);
  const closed = moveTo(interview, 'closed', now + DAY);
  expect(closed).toMatchObject({ appliedAt: now - 9 * DAY, interviewedAt: now });
  expect(nextStep(closed, now).text).toBe('Got an interview');
  expect(of([closed])).toMatchObject({ sent: 1, interviews: 1, offers: 0 });
  // Moving back means the earlier move was a mistake.
  expect(of([moveTo(interview, 'applied', now)]).interviews).toBe(0);
  expect(wasSent(moveTo(interview, 'draft', now))).toBe(false);
  expect(wasSent(moveTo(draft, 'closed', now))).toBe(false);
  // Saved before interview dates were kept.
  expect(of([moveTo(app({ status: 'offer' }), 'closed', now)])).toMatchObject({ interviews: 1, offers: 1 });
});

it('doesn’t count silence until there’s been time to answer', () => {
  expect(of([sent(3), sent(20), sent(2, { status: 'interviewing' }), sent(1, { status: 'closed' }), sent(30, { status: 'interviewing' })]).counted).toMatchObject({ counted: 2, interviews: 1 });
});

it('counts weeks from Monday and keeps a streak alive until the week is over', () => {
  expect(new Date(weekOf(now)).getDate()).toBe(11);
  const two = (days: number) => [sent(days), sent(days)];
  const p = of([sent(1), ...two(7), ...two(14), ...two(28)]);
  expect(p.weeks.map((w) => w.sent)).toEqual([0, 0, 0, 2, 0, 2, 2, 1]);
  expect(p).toMatchObject({ thisWeek: 1, streak: 2 });
  expect(of([...two(1), ...two(7)]).streak).toBe(2);
});

it('only names a leader when luck is unlikely', () => {
  const g = (name: string, interviews: number, counted: number) => ({ name, interviews, counted });
  expect(chanceOfGap(g('a', 3, 3), g('b', 0, 3))).toBeCloseTo(0.05);
  expect(chanceOfGap(g('a', 1, 5), g('b', 1, 5))).toBeCloseTo(0.778, 2);
  expect(clearLeader([g('a', 2, 6), g('b', 1, 6)])).toBeNull();
  expect(clearLeader([g('a', 4, 4), g('b', 0, 20)])).toBeNull();
  expect(clearLeader([g('b', 1, 12), g('a', 6, 8)])?.name).toBe('a');
});

it('puts dated things first, then the best drafts', () => {
  const day = (d: number) => new Date(now + d * DAY).toLocaleDateString('en-CA');
  const p = of([app({ status: 'draft', id: 'draft' }), sent(9, { id: 'late' }), sent(9, { id: 'soon', status: 'interviewing', nextDate: day(1) }), sent(40, { id: 'old' })]);
  expect(p.todo.map((t) => [t.session.id, t.action])).toEqual([['soon', 'prepare'], ['late', 'follow-up'], ['draft', 'open']]);
  expect(p.quiet).toBe(1);
});

it('finds skills several adverts ask for', () => {
  expect(commonGaps([['SQL', 'Go'], ['SQL', 'Java', 'SQL'], ['Java', 'SQL']])).toEqual([{ skill: 'SQL', adverts: 3 }, { skill: 'Java', adverts: 2 }]);
});
