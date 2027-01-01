import { expect, it } from 'vitest';
import { SAMPLE_PRESETS } from '../src/data/samples';
import { editsLeft, isOwnJob, isOwnResume, readingProblem, stepsDone, type Work } from '../src/engine/guide';
import { normalizeResume, parseRawResumeText } from '../src/engine/resumeParser';

const sample = SAMPLE_PRESETS[0];
const blank = normalizeResume({});
const mine = { ...sample.resume, name: 'Ada Obi', email: 'ada@example.com' };
const work = (w: Partial<Work> = {}): Work => ({ resume: sample.resume, jobDescription: sample.jobDescription, reviewed: 0, pending: 20, saved: 0, ...w });

it('tells someone’s own work from the samples', () => {
  expect(isOwnResume(sample.resume)).toBe(false);
  expect(isOwnResume({ ...sample.resume, summary: 'edited' })).toBe(false);
  expect(isOwnResume(blank)).toBe(false);
  expect(isOwnResume(mine)).toBe(true);
  expect(isOwnJob(` ${sample.jobDescription}\n`)).toBe(false);
  expect(isOwnJob('  ')).toBe(false);
  expect(isOwnJob('Nurse wanted')).toBe(true);
});

it('counts edits only on their own resume and job', () => {
  expect(stepsDone([], work({ reviewed: 9 }))).toEqual([]);
  const own = { resume: mine, jobDescription: 'Nurse wanted' };
  expect(stepsDone([], work({ ...own, reviewed: 4 }))).toEqual(['resume', 'job']);
  expect(stepsDone([], work({ ...own, reviewed: 5 }))).toEqual(['resume', 'job', 'edits']);
  expect(stepsDone([], work({ ...own, reviewed: 2, pending: 0 }))).toContain('edits');
  expect(stepsDone([], work({ ...own, pending: 0 }))).not.toContain('edits');
  expect(stepsDone(['edits', 'download'], work({ saved: 1 }))).toEqual(['edits', 'download', 'save']);
});

it('says how many edits are left', () => {
  expect(editsLeft({ reviewed: 2, pending: 20 })).toBe(3);
  expect(editsLeft({ reviewed: 1, pending: 2 })).toBe(2);
  expect(editsLeft({ reviewed: 8, pending: 20 })).toBe(0);
});

it('warns when a resume was read badly', () => {
  expect(readingProblem(parseRawResumeText('hello'))).toMatch(/jobs or skills/);
  expect(readingProblem({ ...mine, experience: [] })).toMatch(/your jobs/);
  expect(readingProblem(mine)).toBeNull();
});
