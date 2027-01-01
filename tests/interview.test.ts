import { describe, expect, it } from 'vitest';
import { checkAnswer, dutiesIn, firstPerson, likelyQuestions, prepNotes, emptyPrep, questionsToAsk } from '../src/engine/interviewPrep';
import { fromAdvert } from '../src/engine/compareJobs';
import type { ResumeData } from '../src/types';

const resume = {
  name: 'Ada', headline: 'Nurse', email: '', phone: '', location: '', links: [], summary: '', education: [], projects: [],
  skills: [{ id: '1', category: 'Skills', items: ['Wound Care', 'Triage'] }],
  experience: [
    { id: '1', role: 'Staff Nurse', company: 'St Mary’s', location: '', startDate: 'Jan 2024', endDate: 'Present', bullets: [
      { id: 'a', text: 'Trained 4 new nurses in wound care.' }, { id: 'b', text: 'Responsible for triage at night' }] },
  ],
} as unknown as ResumeData;
const advert = `Registered Nurse — Leeds Trust

Main duties of the job
- Assess patients and write care plans with the wider team

Responsibilities
- Administer medication safely and keep accurate records
- You will love it here and we will love having you with us

Requirements
- NMC registration
- Wound care
- Triage
- Phlebotomy
- 8+ years of experience`;
const job = { ...fromAdvert('1', 'Registered Nurse', 'Leeds Trust', '', advert), visa: 'stated' as const, remote: true };
const none = { authorized: '', sponsorship: '', notice: '', salary: '' } as const;

describe('likelyQuestions', () => {
  const all = likelyQuestions(job, resume, [], { ...none });
  const ask = (re: RegExp) => all.find((q) => re.test(q.question));

  it('covers skills, gaps, duties, pay, visa and remote work', () => {
    expect(new Set(all.map((q) => q.group))).toEqual(new Set(['opening', 'skills', 'gaps', 'work', 'practical']));
    expect(ask(/Phlebotomy/)?.group).toBe('gaps');
    expect(ask(/^Do you have NMC/)?.group).toBe('gaps');
    expect(ask(/8\+ years/)).toBeTruthy();
    expect(ask(/Administer medication safely/)).toBeTruthy();
    expect(ask(/visa/)).toBeTruthy();
    expect(ask(/fully remote/)).toBeTruthy();
    expect(ask(/Registered Nurse/)).toBeUndefined();
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
  });

  it('uses only facts from the resume and brackets the rest', () => {
    expect(ask(/yourself/)?.draft).toContain('I’m a Staff Nurse at St Mary’s. I trained 4 new nurses in wound care.');
    expect(ask(/Phlebotomy/)?.draft).toMatch(/haven’t worked with Phlebotomy yet.*\[/);
    const outside = all.map((q) => q.draft.replace(/\[[^\]]*\]/g, '')).join(' ');
    expect(outside.match(/\d+/g)?.every((n) => n === '4')).toBe(true);
  });

  it('follows the person’s own details', () => {
    const mine = likelyQuestions(job, resume, [], { ...none, sponsorship: 'Yes', notice: '4 weeks', salary: '£35,000' });
    expect(mine.find((q) => /salary/.test(q.question))?.draft).toBe('I’m looking for £35,000.');
    expect(mine.find((q) => /visa/.test(q.question))?.draft).toMatch(/^Yes, I’d need sponsorship\. I saw that you offer visa help/);
  });
});

it('turns bullets into speech without changing them', () => {
  expect(firstPerson('Built dashboards for 120 users.')).toBe('I built dashboards for 120 users');
  expect(firstPerson('Responsible for triage')).toBe('I was responsible for triage');
  expect(firstPerson('Python and SQL reporting')).toBeNull();
});

it('reads duties but not slogans or requirements', () => {
  expect(dutiesIn(advert)).toEqual(['Assess patients and write care plans with the wider team', 'Administer medication safely and keep accurate records']);
});

it('checks an answer', () => {
  expect(checkAnswer('')).toEqual([]);
  expect(checkAnswer('I did it. [Say what changed.]')[0]).toMatchObject({ good: false });
  expect(checkAnswer('Yes, I have.')[1]).toMatchObject({ good: false });
  expect(checkAnswer('word '.repeat(400)).some((c) => /two minutes at most/.test(c.text))).toBe(true);
  expect(checkAnswer('We planned it and we shipped it, and I helped.').some((c) => /“we”/.test(c.text))).toBe(true);
});

it('puts edited answers and questions for them in the notes', () => {
  const all = likelyQuestions(job, resume, [], { ...none });
  const notes = prepNotes(job, all, { ...emptyPrep('k'), answers: { [all[0].id]: 'My own words' } });
  expect(notes).toContain('Tell me about yourself.\nMy own words');
  expect(questionsToAsk(job).join(' ')).toMatch(/visa costs/);
});
