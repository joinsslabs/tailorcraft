import { afterEach, expect, it, vi } from 'vitest';
import { rewordForField } from '../src/engine/aiEnhancer';
import { applyCareer, careerPlan, evidenceIn, fieldOf, FIELDS, GROUP, jargonIn, linesToReword, rankFields, staysTrue } from '../src/engine/career';
import { findPlaceholders, parseRawResumeText } from '../src/engine/resumeParser';

const teacher = parseRawResumeText(`Ada Obi
ada@example.com
EXPERIENCE
Maths Teacher — Hill School
Sep 2018 – Present
• Marked homework every week.
• Taught maths to 5 classes of 30 pupils in KS3.
• Organised a school trip for 60 pupils and liaised with parents and suppliers.
• Led a project to introduce tablets, cutting marking time by 20%.
• Mentored 3 trainees.
SKILLS
Excel, Maths`);

it('finds the field behind a job title', () => {
  const name = (t: string) => fieldOf(t)?.id;
  expect(name('Maths Teacher')).toBe('teaching');
  expect(name('Senior Full-Stack Software Engineer')).toBe('software');
  expect(name('Project Coordinator')).toBe('projects');
  expect(name('Staff Nurse')).toBe('care');
  expect(name('IT Support Technician')).toBe('it');
  expect(name('Accounts Assistant')).toBe('finance');
  expect(name('Astronaut')).toBeUndefined();
});

it('needs a real line behind every skill', () => {
  const have = evidenceIn(teacher);
  expect([...have.keys()]).toEqual(expect.arrayContaining(['people', 'training', 'planning', 'projects', 'stakeholders', 'improving']));
  expect(have.has('money')).toBe(false);
  expect(have.has('hiring')).toBe(false);
  const vague = parseRawResumeText('Jo Li\njo@example.com\nEXPERIENCE\nClerk — Acme\n2020 – 2021\n• Managed the workload.');
  expect(evidenceIn(vague).has('people')).toBe(false);
});

it('ranks by evidence, with the field they’re leaving last', () => {
  const ranked = rankFields(teacher);
  expect(ranked).toHaveLength(FIELDS.length);
  expect(ranked.at(-1)?.field.id).toBe('teaching');
  expect(ranked.slice(0, 6).map((r) => r.field.id)).toContain('projects');
});

it('plans without claiming anything new', () => {
  const plan = careerPlan(teacher, 'projects');
  expect(plan.headline).toBe('Maths Teacher moving into project management');
  expect(plan.summary).toMatch(/cutting marking time by 20%\. \[Say/);
  expect(plan.summary).not.toMatch(/PRINCE2|passionate/i);
  expect(plan.asks.every((a) => !a.has)).toBe(true);
  expect(careerPlan(teacher, 'data').asks.find((a) => a.name === 'Excel')?.has).toBe(true);
  expect(plan.missing.map((m) => m.id)).toContain('money');
  expect(plan.story).toContain('I led a project to introduce tablets');
  expect(new Set(linesToReword(plan).map((l) => l.bulletId)).size).toBe(linesToReword(plan).length);
});

it('spots abbreviations to explain', () => {
  expect(jargonIn(teacher, '')).toEqual(['KS3']);
  expect(jargonIn(teacher, 'Knowledge of KS3')).toEqual([]);
});

it('changes only what was chosen, and keeps every line', () => {
  const plan = careerPlan(teacher, 'projects');
  expect(applyCareer(teacher, plan, {})).toEqual(teacher);
  const next = applyCareer(teacher, plan, { summary: plan.summary, skills: ['projects', 'money'], reorder: true });
  expect(next.skills[0]).toMatchObject({ category: GROUP, items: ['Project delivery'] });
  expect(next.headline).toBe(teacher.headline);
  const texts = (r: typeof teacher) => r.experience[0].bullets.map((b) => b.text);
  expect([...texts(next)].sort()).toEqual([...texts(teacher)].sort());
  expect(texts(teacher)[0]).toMatch(/Marked homework/);
  expect(texts(next)[0]).toMatch(/Led a project|Organised a school trip/);
  expect(findPlaceholders(next)).toHaveLength(1);
  expect(applyCareer(next, plan, { skills: ['projects'] }).skills.filter((g) => g.category === GROUP)).toHaveLength(1);
});

it('rejects rewording that adds or drops a fact', () => {
  const f = FIELDS[0];
  const was = 'Taught maths to 5 classes of 30 pupils.';
  expect(staysTrue(was, 'Delivered maths sessions to 5 groups of 30 people.', f)).toBe(true);
  expect(staysTrue(was, 'Delivered sessions to 150 people.', f)).toBe(false);
  expect(staysTrue(was, 'Delivered maths sessions to groups.', f)).toBe(false);
  expect(staysTrue(was, 'Delivered 5 sessions to 30 people at Google.', f)).toBe(false);
  expect(staysTrue(was, 'Used agile to deliver sessions to 5 groups of 30.', f)).toBe(false);
});

afterEach(() => vi.unstubAllGlobals());
it('keeps only the AI’s honest versions', async () => {
  const plan = careerPlan(teacher, 'projects');
  const lines = linesToReword(plan).slice(0, 2);
  const reply = (out: string[]) => vi.stubGlobal('fetch', async () => Response.json({ choices: [{ message: { content: JSON.stringify({ lines: out }) } }] }));
  const ai = { provider: 'groq', apiKey: 'k', model: 'm' } as const;
  reply([lines[0].text.replace('Led', 'Ran'), 'Managed a budget of 9 million.']);
  expect(await rewordForField(lines, plan, '', ai)).toEqual([{ bulletId: lines[0].bulletId, text: lines[0].text.replace('Led', 'Ran') }]);
  reply(['one']);
  await expect(rewordForField(lines, plan, '', ai)).rejects.toThrow(/usable lines/);
});
