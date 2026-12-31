import { expect, test } from 'vitest';
import { SAMPLE_PRESETS } from '../src/data/samples';
import { analyzeResumeAgainstJD, splitJobTitle } from '../src/engine/analyzer';
import { generateApplicationKit } from '../src/engine/kitGenerator';
import { normalizeResume, parseRawResumeText } from '../src/engine/resumeParser';

const resume = SAMPLE_PRESETS[0].resume;
const terms = (jd: string) => analyzeResumeAgainstJD(resume, jd).keywords.map((k) => k.term);

test('keywords at the end of a sentence are found', () => {
  expect(terms('Data role\nBacked by PostgreSQL and Redis.')).toContain('Redis');
  expect(terms('Role\nWe use Node.js.')).toContain('Node.js');
  expect(terms('Role\nWe use Node.js.')).not.toContain('JavaScript');
});

test('Go the language is not confused with the verb or go-to-market', () => {
  expect(terms('PM\nOwn Go-To-Market plans and go above and beyond.')).not.toContain('Go');
  expect(terms('Backend\nServices in Go, Python.')).toContain('Go');
});

test('hyphenated titles stay whole', () => {
  expect(splitJobTitle('Senior Full-Stack Engineer — Acme')).toEqual({
    role: 'Senior Full-Stack Engineer',
    company: 'Acme',
  });
  const analysis = analyzeResumeAgainstJD(resume, 'Senior Full-Stack Engineer\nReact');
  expect(generateApplicationKit(resume, analysis).coverLetter).toContain(
    'for the Senior Full-Stack Engineer position.'
  );
});

test('section headings and job titles are not keywords', () => {
  for (const p of SAMPLE_PRESETS) {
    for (const t of terms(p.jobDescription)) {
      expect(t).not.toMatch(/qualifications|senior|engineer$/i);
    }
  }
});

test('potential score counts each keyword once and stays in range', () => {
  const a = analyzeResumeAgainstJD(resume, SAMPLE_PRESETS[0].jobDescription);
  expect(a.potentialScore).toBeGreaterThan(a.atsScore);
  expect(a.potentialScore).toBeLessThanOrEqual(100);
});

test('parser keeps month names, wrapped bullets and split headers together', () => {
  const r = parseRawResumeText(`Ada Obi
Data Analyst
ada@example.com

EXPERIENCE
Data Analyst
Acme Ltd
October 2020 - Present
• Built dashboards used by the finance team
and the operations team
• Cut report time by 40%
Intern | Beta Co | Jan 2019 to Dec 2019
• Cleaned survey data`);
  expect(r.experience).toHaveLength(2);
  expect(r.experience[0]).toMatchObject({
    role: 'Data Analyst',
    company: 'Acme Ltd',
    startDate: 'October 2020',
    endDate: 'Present',
  });
  expect(r.experience[0].bullets.map((b) => b.text)).toEqual([
    'Built dashboards used by the finance team and the operations team',
    'Cut report time by 40%',
  ]);
  expect(r.experience[1]).toMatchObject({ role: 'Intern', company: 'Beta Co', endDate: 'Dec 2019' });
});

test('incomplete backups are filled in', () => {
  expect(normalizeResume({ experience: [{ role: 'X' }] })).toMatchObject({
    skills: [],
    links: [],
    experience: [{ role: 'X', bullets: [] }],
  });
});
