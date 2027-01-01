import { expect, test } from 'vitest';
import { SAMPLE_PRESETS } from '../src/data/samples';
import { analyzeResumeAgainstJD, splitJobTitle } from '../src/engine/analyzer';
import { generateApplicationKit } from '../src/engine/kitGenerator';
import { layoutPage, type TextPiece } from '../src/engine/fileUploadParser';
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

const jobsOf = (text: string) =>
  parseRawResumeText(text).experience.map((e) => [e.role, e.company, e.startDate, e.endDate, e.bullets.length]);

test('duties without bullet marks are not mistaken for jobs', () => {
  const r = parseRawResumeText(`Kwame Mensah
Accra | kwame@example.com | 024 555 0101
Employment History
Senior Accountant | Volta Foods Ltd | Accra | 2019 - Present
Prepared monthly management accounts and VAT returns
Reconciled 14 bank accounts using QuickBooks and Excel
Accounts Clerk | Gold Coast Traders | 2015 - 2019
Processed invoices and payroll for 60 staff
Education
HND Accountancy | Accra Technical University | 2012 - 2015
Key Skills
Payroll • Excel
Languages
English, Twi
References
Available on request`);
  expect(r.experience.map((e) => [e.role, e.company, e.bullets.length])).toEqual([
    ['Senior Accountant', 'Volta Foods Ltd', 2],
    ['Accounts Clerk', 'Gold Coast Traders', 1],
  ]);
  expect(r).toMatchObject({ location: 'Accra', phone: '024 555 0101' });
  expect(r.education).toMatchObject([{ degree: 'HND Accountancy', school: 'Accra Technical University', year: '2015' }]);
  expect(r.skills.map((g) => [g.category, g.items])).toEqual([
    ['Core Skills', ['Payroll', 'Excel']],
    ['Languages', ['English', 'Twi']],
  ]);
});

test('job dates are read in the ways people write them', () => {
  expect(
    jobsOf(`Jo Ade
Experience
Nurse, General Clinic, Abuja
03/2017 - 12/2019
- Kept records
2014 to 2016: Driver, Swift Couriers
Delivered 90 parcels a day.
First Bank Plc    2012 till date
Position: Relationship Officer
Responsibilities:
Handling of complaints
Tester, Beta LLC (Sept '10 - May '12)
- Handled 2000 calls`)
  ).toEqual([
    ['Nurse', 'General Clinic, Abuja', '03/2017', '12/2019', 1],
    ['Driver', 'Swift Couriers', '2014', '2016', 1],
    ['Relationship Officer', 'First Bank Plc', '2012', 'Present', 1],
    ['Tester', 'Beta LLC', 'Sept 2010', 'May 2012', 1],
  ]);
});

test('words inside a section are not mistaken for its heading', () => {
  const r = parseRawResumeText(`Jane Doe
Skills: Python, Excel (Pivot tables, VBA)
Experience
Research Assistant, University of Ghana
2016 – 2017
• Improved user experience
• Built design tools
• Managed project portfolio`);
  expect(r.skills[0].items).toEqual(['Python', 'Excel (Pivot tables, VBA)']);
  expect(r.experience).toHaveLength(1);
  expect(r.experience[0].bullets).toHaveLength(3);
});

test('a degree, its school and its dates on separate lines are one entry', () => {
  const { education } = parseRawResumeText(`Fatima Bello
Education
M.Ed. Mathematics Education
Bayero University Kano
2014 – 2015
B.Sc. Physics
KNUST
2010 - 2013`);
  expect(education).toMatchObject([
    { degree: 'M.Ed. Mathematics Education', school: 'Bayero University Kano', year: '2015' },
    { degree: 'B.Sc. Physics', school: 'KNUST', year: '2013' },
  ]);
});

test('a two-column page is read one column at a time, and right-aligned dates are not a column', () => {
  const piece = (str: string, x: number, y: number, size = 10): TextPiece => ({ str, x, y, size, width: str.length * size * 0.5 });
  const side = ['CONTACT', 'a@b.co', 'SKILLS', 'Excel', 'Sales', 'Stock', 'LANGUAGES', 'English', 'Yoruba', 'Hausa'];
  const main = ['EXPERIENCE', 'Store Manager', 'Bright Shoes', 'Led a team of fourteen', 'Grew sales every year', 'Sales Assistant', 'Corner Books', 'Served customers daily', 'Counted stock weekly', 'EDUCATION'];
  const columns = layoutPage(
    [piece('Lola Adams', 220, 800, 28), ...side.map((t, i) => piece(t, 30, 760 - i * 20)), ...main.map((t, i) => piece(t, 220, 760 - i * 20))],
    true
  );
  expect(columns).toEqual(['Lola Adams', ...side, ...main]);
  const dated = layoutPage(
    Array.from({ length: 12 }, (_, i) => [piece(`Job number ${i}`, 30, 700 - i * 20), piece(`20${10 + i} - Present`, 450, 700 - i * 20)]).flat(),
    true
  );
  expect(dated[0]).toBe('Job number 0   2010 - Present');
});

const nurse = parseRawResumeText(`Amara Okeke
Summary
Registered nurse.
Experience
Nurse, City Clinic
2020 - Present
- Administered medication for 12 beds
- Provided bedside patient care and wound dressing
Certifications
Advanced Cardiac Life Support, 2023`);

test('skills count when written another way, or listed under education', () => {
  const a = analyzeResumeAgainstJD(
    nurse,
    `Ward Nurse
Requirements
- Medication administration
- Advanced Cardiac Life Support (ACLS)
- Wound care
- Manual handling
- Pediatric care is a plus`
  );
  const found = Object.fromEntries(a.keywords.map((k) => [k.term, k.presentInResume]));
  expect(found).toEqual({
    'Medication Administration': true,
    ACLS: true,
    'Wound Care': true,
    'Manual Handling': false,
    'Pediatric Care': false,
  });
  expect(a.keywords.find((k) => k.term === 'Pediatric Care')?.importance).toBe('preferred');
});

test('suggested edits never put a licence or an unrelated skill in a sentence', () => {
  const a = analyzeResumeAgainstJD(nurse, 'Nurse\nRequirements\n- CPR certified\n- Manual handling\n- Pediatric care');
  const edits = a.suggestions.filter((s) => s.type !== 'add_skill').map((s) => s.afterText);
  expect(edits.join(' ')).not.toMatch(/CPR/);
  expect(edits).toContain('Provided bedside patient care and wound dressing, covering pediatric care.');
  expect(edits.filter((t) => /, covering manual handling/.test(t))).toEqual([]);
});

test('having one of two alternatives is enough', () => {
  const r = parseRawResumeText('Ada Obi\nSkills\nQuickBooks');
  const a = analyzeResumeAgainstJD(r, 'Accountant\nYou must know SAP or QuickBooks, and payroll.');
  expect(a.keywords.find((k) => k.term === 'SAP')?.importance).toBe('bonus');
  expect(a.keywords.find((k) => k.term === 'Payroll')?.importance).toBe('required');
});

test('legal notices, perks and the employer\u2019s own name are not skills', () => {
  const found = terms(`Maintenance Electrician — Greater Manchester Mental Health Trust

Main duties of the job
Repair of faults on fire detection and CCTV. You must react quickly and will excel in a team.

Staff benefits
- Excellent pension
- Travel Loans and Private Health

Person Specification
Essential
- Ability to read electrical drawings and schematics
- Uniform provided
- Frequent standing

Additional information
Rehabilitation of Offenders Act. Employer details: Prestwich Hospital, Payroll team.`);
  expect(found.sort()).toEqual(['CCTV', 'Fire Alarm Systems', 'Technical Drawings']);
});

test('people outside tech get the skills their adverts really ask for', () => {
  expect(terms('Demi Chef — Novotel\nMaintain food safety and hygiene standards, monitor food cost control and minimise wastage in our Birdie Bar.').sort()).toEqual(
    ['Cost Control', 'Food Hygiene', 'Food Safety', 'Waste Control']
  );
  expect(terms('Security Officer — CUH\nRegular patrols, conflict management and physical intervention.').sort()).toEqual(
    ['Conflict Management', 'Patrols', 'Physical Intervention']
  );
});

test('reads back the layout of its own Word download', () => {
  const r = parseRawResumeText(`Test Person
test@example.com  •  github.com/tperson
EXPERIENCE
Software Engineer II — Veloce Cloud   (San Francisco, CA | Mar 2023 – Present)
• Built dashboards for 120K users.
Nurse — City Clinic   (Remote | Jun 2020 – Feb 2023)
• Cared for patients on two wards.
PROJECTS
StreamPulse (github.com/tperson/streampulse): Event dashboard built with React.
EDUCATION
B.S. in Computer Science — University of California, Davis (2020)`);
  expect(r.experience.map((e) => [e.role, e.company, e.location, e.startDate, e.endDate])).toEqual([
    ['Software Engineer II', 'Veloce Cloud', 'San Francisco, CA', 'Mar 2023', 'Present'],
    ['Nurse', 'City Clinic', 'Remote', 'Jun 2020', 'Feb 2023'],
  ]);
  expect(r.projects?.[0]).toMatchObject({ name: 'StreamPulse', link: 'github.com/tperson/streampulse', description: 'Event dashboard built with React.' });
  expect(r.links).toEqual(['github.com/tperson']);
});
