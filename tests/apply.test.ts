import { expect, test } from 'vitest';
import { SAMPLE_PRESETS } from '../src/data/samples';
import { analyzeResumeAgainstJD, splitJobTitle } from '../src/engine/analyzer';
import { autoFillPayload, draftAnswer, tailoredResume } from '../src/engine/applyAssistant';
import { assessJob, countryOf, markSkills, suggestedSearches, yearsRequired, yearsWorked, type JobListing } from '../src/engine/jobFinder';
import { titleRelevance } from '../server/jobs';

const resume = SAMPLE_PRESETS[0].resume;
const details = { authorized: 'Yes', sponsorship: 'No', notice: '4 weeks', salary: '' } as const;
const listing = (description: string): JobListing => ({
  id: '1', title: 'Engineer', company: 'Acme', location: 'Anywhere', url: 'https://x.test', description,
  source: 'Himalayas', sourceUrl: '', salary: '', remote: true, postedAt: 0, relevance: 1,
});

test('job titles are matched on the role, not on seniority or stray words', () => {
  expect(titleRelevance('Data Engineer', 'Senior Data Engineer (Remote)')).toBe(1);
  expect(titleRelevance('Full-Stack Developer', 'Fullstack Engineer')).toBe(1);
  expect(titleRelevance('Data Engineer', 'Vice President, Data Center Markets')).toBe(0.5);
  expect(titleRelevance('Registered Nurse', 'Payments Operations Specialist')).toBe(0);
});

test('company names, places and benefits are not treated as missing skills', () => {
  const jd = `Registered Nurse — Sunrise Care

Sunrise Care is growing across the United States. These roles are remote.
Requirements
- Active BLS and ACLS, with triage and patient education experience
- Charting in Epic systems, and confident with ICU handovers
Benefits
- Dental Insurance, Paid Vacation and Wellness Wednesday, plus 401K Matching`;
  const terms = analyzeResumeAgainstJD(resume, jd).keywords.map((k) => k.term);
  expect(terms).toEqual(expect.arrayContaining(['BLS', 'ACLS', 'Triage', 'Patient Education', 'Intensive Care']));
  expect(terms.join(' ')).not.toMatch(/Sunrise|United|These|Dental|Wellness|Matching|401K/);
});

test('a dash inside a role does not become the company', () => {
  expect(splitJobTitle('Engineer - Remote — Acme')).toEqual({ role: 'Engineer - Remote', company: 'Acme' });
});

test('years of experience are read from the advert and the resume', () => {
  expect(yearsRequired('You have 5+ years of experience. Founded 20 years ago.')).toBe(5);
  expect(yearsRequired('3-5 years experience in sales')).toBe(3);
  expect(yearsRequired('A 401k and 4 weeks off')).toBeNull();
  const job = (startDate: string, endDate: string) => ({ ...resume.experience[0], startDate, endDate });
  const at = new Date(2026, 0, 1);
  const overlapping = { ...resume, experience: [job('Jan 2022', 'Present'), job('Jan 2020', 'Dec 2022')] };
  expect(yearsWorked(overlapping, at)).toBeCloseTo(6);
  expect(yearsWorked({ ...resume, experience: [job('', '')] }, at)).toBeNull();
});

test('adverts with too little detail get no score', () => {
  expect(assessJob(listing('Engineer — Acme\n\nJoin us.'), resume, []).matchScore).toBeNull();
});

test('only confirmed skills are added, and the original resume is untouched', () => {
  const before = JSON.stringify(resume);
  const copy = tailoredResume(resume, ['Redis', 'react']);
  expect(copy.skills[0].items).toContain('Redis');
  expect(copy.skills.flatMap((g) => g.items).filter((s) => /^react$/i.test(s))).toHaveLength(1);
  expect(JSON.stringify(resume)).toBe(before);
});

test('drafts never invent, and unfinished text is not sent to forms', () => {
  const job = assessJob(listing('Engineer — Acme\n\nReact, TypeScript, AWS and Docker.'), resume, []);
  expect(draftAnswer('Will you need visa sponsorship?', resume, job, details)).toBe('No');
  expect(draftAnswer('Are you authorized to work?', resume, job, details)).toBe('Yes');
  const why = draftAnswer('Why do you want to join us?', resume, job, details);
  expect(why).toContain('[what appeals to you');
  const experience = draftAnswer('Describe your React experience', resume, job, details);
  expect(resume.experience.flatMap((e) => e.bullets).some((b) => experience.includes(b.text.replace(/\.$/, '')))).toBe(true);
  const sent = JSON.parse(autoFillPayload(resume, details, 'Dear [name]', [
    { question: 'Why us?', answer: why },
    { question: 'React?', answer: experience },
  ]));
  expect(sent.coverLetter).toBe('');
  expect(sent.answers).toHaveLength(1);
});

test('searches start from the resume’s own titles and country', () => {
  const r = { ...SAMPLE_PRESETS[0].resume, headline: 'Senior Nurse | Wound care', experience: [{ ...SAMPLE_PRESETS[0].resume.experience[0], role: 'Senior nurse' }, { ...SAMPLE_PRESETS[0].resume.experience[0], role: 'Ward Manager, Surgery' }] };
  expect(suggestedSearches(r)).toEqual(['Senior Nurse', 'Ward Manager']);
  expect(['San Francisco, CA', 'Lagos, Nigeria', 'London, UK', 'Toronto, Canada', 'Remote', ''].map(countryOf)).toEqual(['US', 'NG', 'GB', 'CA', '', '']);
});

test('skills are marked inside the advert, longest first', () => {
  expect(markSkills('C++ and Food Safety, not food.', ['Food Safety'], ['C++', 'Food'])).toEqual([
    { text: 'C++', mark: 'lacks' },
    { text: ' and ' },
    { text: 'Food Safety', mark: 'has' },
    { text: ', not ' },
    { text: 'food', mark: 'lacks' },
    { text: '.' },
  ]);
});
