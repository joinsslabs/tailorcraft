import { describe, expect, it } from 'vitest';
import { namedEmployer, takeTurns } from '../server/jobs';
import { bestFit, compare, fromAdvert, skillRows, suggestColumns, type Candidate } from '../src/engine/compareJobs';
import { followUpMessage, nextStep } from '../src/engine/tracker';
import type { ResumeData, SavedSession } from '../src/types';

describe('searching by employer', () => {
  const names = ['luxoft', 'AccorHotel', 'AECOM2', 'linear', 'stripe'];
  it.each([
    ['Luxoft', 'luxoft', ''],
    ['accor', 'AccorHotel', ''],
    ['AECOM', 'AECOM2', ''],
    ['java developer at Luxoft', 'luxoft', 'java developer'],
    ['Luxoft Java Developer', 'luxoft', 'Java Developer'],
  ])('%s', (q, employer, role) => expect(namedEmployer(q, names)).toEqual({ employer, role }));
  it.each(['Java Developer', 'Linear Motion Engineer', 'Nurse at night'])('%s is a job title', (q) => expect(namedEmployer(q, names)).toBeNull());
});

it('gives every employer a turn before anyone gets a second', () => {
  expect(takeTurns(['a1', 'a2', 'a3', 'b1', 'c1', 'b2'], (x) => x[0])).toEqual(['a1', 'b1', 'c1', 'a2', 'b2', 'a3']);
  expect(takeTurns(['a1', 'a2', 'a3', 'a4', 'b1', 'b2'], (x) => x[0], (x) => x[0] === 'a')).toEqual(['a1', 'a2', 'a3', 'b1', 'a4', 'b2']);
});

const resume = {
  name: 'A', headline: 'Developer', email: '', phone: '', location: '', links: [], summary: '',
  skills: [{ id: 's', category: 'Skills', items: ['React', 'SQL', 'Python', 'Docker'] }],
  experience: [], projects: [], education: [],
} as unknown as ResumeData;
const job = (key: string, from: Candidate['from'], text: string): Candidate => ({ key, from, job: fromAdvert(key, key, '', `https://x.test/${key}`, text) });

it('compares the active job with the best of the rest', () => {
  const all = compare(
    [
      job('active', 'active', 'Requirements: Java, Kubernetes, Kafka, React and SQL.'),
      job('weak', 'saved', 'Requirements: Java, Kubernetes, Terraform, Scala and Kafka.'),
      job('good', 'found', 'Requirements: React, SQL, Python and Docker. 3+ years of experience.'),
      job('copy', 'found', 'Requirements: React, SQL, Python and Docker. 3+ years of experience.'),
    ],
    resume,
    []
  );
  expect(all.map((c) => c.key)).toEqual(['active', 'weak', 'good']);
  expect(suggestColumns(all, 2)).toEqual(['active', 'good']);
  expect(bestFit(all)?.key).toBe('good');
  expect(all[2].years).toBe(3);
  const rows = skillRows(all);
  expect(rows[0]).toMatchObject({ has: false, asked: [true, true, false] });
  expect(rows.find((r) => r.skill === 'Python')).toMatchObject({ has: true, asked: [false, false, true] });
  expect(bestFit([all[0]])).toBeNull();
});

it('says what each application needs next', () => {
  const now = new Date(2026, 4, 20, 15).getTime();
  const s = (over: Partial<SavedSession>) => ({ id: 'x', name: 'Nurse — Acme', status: 'draft', updatedAt: now, jobDescription: '', resume: { ...resume, name: 'Ada' }, ...over }) as SavedSession;
  const ago = (d: number) => now - d * 86_400_000;
  expect(nextStep(s({ status: 'applied', appliedAt: ago(2) }), now)).toEqual({ text: 'Sent 2 days ago', due: false, followUp: false });
  expect(nextStep(s({ status: 'applied', appliedAt: ago(9) }), now)).toMatchObject({ due: true, followUp: true });
  expect(nextStep(s({ status: 'interviewing', nextDate: '2026-05-21' }), now)).toMatchObject({ text: 'Interview tomorrow', due: true });
  expect(nextStep(s({ status: 'interviewing', nextDate: '2026-05-30' }), now)).toMatchObject({ text: 'Interview in 10 days', due: false });
  expect(nextStep(s({ status: 'interviewing', nextDate: '2026-05-19' }), now).text).toMatch(/thank-you/);
  expect(followUpMessage(s({ status: 'applied', appliedAt: ago(9) }))).toMatch(/Nurse role at Acme on .*11[\s\S]*Ada$/);
});
