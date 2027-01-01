import type { ResumeData } from '../types';
import { firstPerson } from './interviewPrep';
import { listOf } from './kitGenerator';

/**
 * Skills that count in almost any field. Each one needs something specific in a line of the resume
 * before it's shown as evidence: "managed" alone isn't managing people. `label` is how it reads on a resume.
 */
const SKILLS = {
  people: {
    name: 'Leading people',
    label: 'Team leadership',
    re: /\b(led|managed|supervised|mentored|coached|oversaw|line[- ]managed)\b.{0,45}\b(teams?|staff|people|colleagues|engineers|nurses|assistants|employees|volunteers|starters|juniors?|members|interns|trainees|apprentices|waiters|cashiers)\b|\bteam (lead|leader|manager)\b/i,
    ask: 'Have you ever been in charge of other people, even for one shift or one task?',
  },
  training: {
    name: 'Training others',
    label: 'Training and mentoring',
    re: /\b(taught|trained|tutored|mentored|coached|instructed|onboarded)\b|\b(lessons?|workshops?|training sessions?)\b/i,
    ask: 'Have you shown a new colleague how to do the job?',
  },
  planning: {
    name: 'Planning and organising',
    label: 'Planning and coordination',
    re: /\b(planned|organi[sz]ed|coordinated|co-ordinated|scheduled|arranged|prioriti[sz]ed)\b|\b(rotas?|timetables?|schedules)\b/i,
    ask: 'Have you planned a rota, an event or a schedule that other people relied on?',
  },
  projects: {
    name: 'Running projects',
    label: 'Project delivery',
    re: /\b(led|managed|delivered|ran|launched|coordinated|set up|introduced|rolled out)\b.{0,50}\b(projects?|programmes?|programs?|rollout|launch|migration|events?|campaigns?|initiatives?|trips?)\b/i,
    ask: 'Have you taken something from an idea to finished, with a deadline?',
  },
  stakeholders: {
    name: 'Working with different groups',
    label: 'Stakeholder engagement',
    re: /\b(liaised|partnered|collaborated|negotiated)\b|\b(stakeholders?|cross-functional|parents|suppliers|vendors|governors|multidisciplinary)\b|\bworked (closely )?with\b/i,
    ask: 'Have you had to bring together people who wanted different things?',
  },
  service: {
    name: 'Customer service',
    label: 'Customer service',
    re: /\b(customers?|guests?|patients?|clients?|enquiries|inquiries|complaints?|service users?|residents)\b/i,
    ask: 'Have you dealt with customers, patients or the public directly?',
  },
  support: {
    name: 'Supporting people',
    label: 'Support and guidance',
    re: /\b(cared for|counselled|advised|advocated|safeguarded|pastoral)\b|\bsupported\b.{0,40}\b(people|children|pupils|students|patients|residents|families|clients|users?|adults)\b/i,
    ask: 'Have you helped someone through a difficult situation at work?',
  },
  writing: {
    name: 'Writing and documentation',
    label: 'Report writing and documentation',
    re: /\b(wrote|written|drafted|documented|edited|authored)\b|\b(reports?|newsletters?|documentation|proposals?|guides?|policies)\b/i,
    ask: 'Have you written reports, guides or instructions others used?',
  },
  presenting: {
    name: 'Presenting',
    label: 'Presentations',
    re: /\b(presented|presentations?|demonstrated|briefed|briefings?|public speaking|taught|assembl(y|ies))\b/i,
    ask: 'Have you spoken to a room, or explained something to managers?',
  },
  data: {
    name: 'Working with data',
    label: 'Data analysis',
    re: /\b(analy[sz]ed|analysis|data|dashboards?|metrics|spreadsheets?|excel|sql|forecast(s|ed|ing)?|tracked)\b/i,
    ask: 'Have you used figures or a spreadsheet to spot a problem or make a decision?',
  },
  money: {
    name: 'Handling budgets and money',
    label: 'Budgets and financial administration',
    re: /\b(budgets?|invoices?|invoicing|payroll|cash|expenses|reconcil\w+|bookkeeping|accounts payable|accounts receivable|p&l)\b/i,
    ask: 'Have you looked after a budget, orders or cash?',
  },
  selling: {
    name: 'Selling and persuading',
    label: 'Sales and negotiation',
    re: /\b(sold|sales|upsold|negotiated|pitched|fundrais\w+|revenue|targets?)\b/i,
    ask: 'Have you persuaded someone to buy, join or change their mind?',
  },
  improving: {
    name: 'Improving how things work',
    label: 'Process improvement',
    re: /\b(improved|improving|reduced|reducing|streamlined|automated|redesigned|simplified|cut|cutting|increased|increasing|saved|saving|sped up|boosted)\b/i,
    ask: 'Have you made something quicker, cheaper or easier, and by how much?',
  },
  rules: {
    name: 'Following rules and standards',
    label: 'Compliance and standards',
    re: /\b(safety|safeguarding|compliance|compliant|audits?|audited|inspections?|regulations?|regulatory|gdpr|haccp|risk assessments?|quality (control|assurance|standards?)|infection control)\b/i,
    ask: 'Have you been responsible for safety checks, audits or following regulations?',
  },
  records: {
    name: 'Keeping accurate records',
    label: 'Record keeping',
    re: /\b(records?|data entry|inventory|stock|filing|logs?|charting|registers?|case notes)\b/i,
    ask: 'Have you kept records that had to be right?',
  },
  tech: {
    name: 'Using and setting up technology',
    label: 'Technical systems',
    re: /\b(software|systems?|databases?|crm|configured|installed|deployed|website|apps?|applications|platforms?|aws|python|javascript|react)\b/i,
    ask: 'Have you set up a tool or system, or been the one others asked about it?',
  },
  hiring: {
    name: 'Hiring',
    label: 'Recruitment',
    re: /\b(recruited|recruitment|interviewed|hired|hiring|shortlisted|selection panel)\b/i,
    ask: 'Have you helped choose who to hire?',
  },
  creating: {
    name: 'Designing and creating',
    label: 'Design and content creation',
    re: /\b(designed|illustrated|photographed|filmed|produced|content|branding|layouts?|prototypes?|curriculum|displays?)\b/i,
    ask: 'Have you designed or made something other people used or saw?',
  },
} as const;
export type SkillId = keyof typeof SKILLS;

interface Field {
  id: string;
  name: string;
  /** Job titles in this field. */
  title: RegExp;
  /** What the work leans on most, in order. */
  uses: SkillId[];
  /** Tools and certificates adverts often name. General knowledge, so it's shown as something to check. */
  asks: string[];
  /** Roles that more often take people from other fields. */
  ways: string[];
}

export const FIELDS: Field[] = [
  { id: 'projects', name: 'Project management', title: /\b(project|programme|program|delivery) (manager|coordinator|co-ordinator|officer|lead|assistant|administrator|support)|scrum master|\bpmo\b/i, uses: ['projects', 'planning', 'stakeholders', 'people', 'money', 'writing', 'improving'], asks: ['PRINCE2', 'CAPM or PMP', 'Agile', 'Jira', 'Microsoft Project'], ways: ['Project coordinator', 'Project support officer', 'Project administrator'] },
  { id: 'product', name: 'Product management', title: /\bproduct (manager|owner|lead|analyst)\b/i, uses: ['stakeholders', 'data', 'projects', 'improving', 'tech', 'presenting', 'writing'], asks: ['Agile', 'Jira', 'User research', 'SQL', 'Roadmaps'], ways: ['Associate product manager', 'Product analyst', 'Product operations'] },
  { id: 'success', name: 'Customer success and support', title: /\b(customer|client) (success|support|service|experience|care|relations)|account manager|help ?desk|call cent(re|er)\b/i, uses: ['service', 'stakeholders', 'support', 'training', 'writing', 'tech', 'improving'], asks: ['CRM software', 'Zendesk', 'Salesforce', 'Microsoft Office'], ways: ['Customer support adviser', 'Onboarding specialist', 'Customer success associate'] },
  { id: 'sales', name: 'Sales', title: /\b(sales|business development|account executive|estate agent)\b/i, uses: ['selling', 'service', 'stakeholders', 'presenting', 'data', 'planning'], asks: ['CRM software', 'Salesforce', 'HubSpot', 'Cold calling'], ways: ['Sales development representative', 'Sales support', 'Account coordinator'] },
  { id: 'hr', name: 'HR and recruitment', title: /\b(hr|human resources|people (partner|officer|operations|manager)|recruit(er|ment)|talent|resourcer)\b/i, uses: ['hiring', 'support', 'people', 'rules', 'stakeholders', 'records', 'writing'], asks: ['CIPD', 'Employment law', 'HR software', 'Applicant tracking systems'], ways: ['HR assistant', 'Recruitment resourcer', 'People coordinator'] },
  { id: 'learning', name: 'Learning and development', title: /\b(learning (and|&) development|l&d|trainer|training (officer|coordinator|specialist)|instructional designer|learning designer)\b/i, uses: ['training', 'presenting', 'creating', 'planning', 'stakeholders', 'writing', 'data'], asks: ['Learning management systems', 'Articulate Storyline', 'CIPD', 'Course design'], ways: ['Training coordinator', 'Learning designer', 'Onboarding trainer'] },
  { id: 'teaching', name: 'Teaching', title: /\b(teacher|teaching|tutor|lecturer|classroom|school)\b/i, uses: ['training', 'presenting', 'planning', 'support', 'rules', 'stakeholders', 'records'], asks: ['A teaching qualification', 'Safeguarding training', 'A background check', 'Classroom experience'], ways: ['Teaching assistant', 'Cover supervisor', 'Tutor'] },
  { id: 'marketing', name: 'Marketing and communications', title: /\b(marketing|communications|content|social media|seo|brand|copywriter|public relations)\b/i, uses: ['writing', 'creating', 'data', 'projects', 'presenting', 'selling'], asks: ['Google Analytics', 'SEO', 'Canva', 'Email marketing tools', 'A portfolio'], ways: ['Marketing assistant', 'Content coordinator', 'Social media assistant'] },
  { id: 'data', name: 'Data analysis', title: /\b(data|business intelligence|insights?|reporting|bi) (analyst|scientist|engineer|specialist)|\bbusiness analyst\b/i, uses: ['data', 'improving', 'presenting', 'tech', 'stakeholders', 'records'], asks: ['SQL', 'Excel', 'Power BI or Tableau', 'Python', 'Statistics'], ways: ['Junior data analyst', 'Reporting analyst', 'Operations analyst'] },
  { id: 'software', name: 'Software development', title: /\b(software|web|front-?end|back-?end|full-?stack|mobile|devops|cloud|platform|site reliability) (engineer|developer)|\bprogrammer\b|\bdeveloper\b/i, uses: ['tech', 'improving', 'projects', 'stakeholders', 'data', 'writing'], asks: ['A programming language', 'Git', 'Testing', 'A portfolio of projects'], ways: ['Junior developer', 'Test analyst', 'Technical support engineer'] },
  { id: 'it', name: 'IT support', title: /\b(it|technical|desktop|systems?) (support|technician|administrator|analyst)|service desk\b/i, uses: ['tech', 'service', 'records', 'training', 'writing', 'rules'], asks: ['CompTIA A+', 'Microsoft 365', 'Active Directory', 'Ticketing systems', 'ITIL'], ways: ['Service desk analyst', 'IT support technician', 'Desktop support'] },
  { id: 'security', name: 'Cybersecurity', title: /\b(cyber|information security|security (analyst|engineer)|soc analyst|grc)\b/i, uses: ['tech', 'rules', 'data', 'writing', 'training', 'stakeholders'], asks: ['CompTIA Security+', 'Networking', 'ISO 27001', 'SIEM tools', 'Linux'], ways: ['Junior SOC analyst', 'Security compliance analyst', 'IT support'] },
  { id: 'design', name: 'UX and design', title: /\b(ux|ui|user experience|product|graphic|web|visual) (designer|researcher)|\bdesigner\b/i, uses: ['creating', 'stakeholders', 'data', 'presenting', 'improving', 'writing'], asks: ['A portfolio', 'Figma', 'User research', 'Accessibility'], ways: ['Junior UX designer', 'UX researcher', 'Content designer'] },
  { id: 'admin', name: 'Administration and operations', title: /\b(administrator|administrative|office (manager|assistant)|operations|executive assistant|personal assistant|secretary|receptionist|clerk)\b/i, uses: ['planning', 'records', 'writing', 'service', 'money', 'improving', 'tech'], asks: ['Microsoft Office', 'Diary management', 'Minute taking', 'Data entry'], ways: ['Administrator', 'Operations assistant', 'Office coordinator'] },
  { id: 'finance', name: 'Finance and accounting', title: /\b(accountant|accounts|accounting|finance|financial|bookkeeper|audit(or)?|payroll|credit controller)\b/i, uses: ['money', 'data', 'records', 'rules', 'improving', 'stakeholders'], asks: ['AAT, ACCA or CIMA', 'Excel', 'Xero, QuickBooks or Sage', 'Reconciliations'], ways: ['Accounts assistant', 'Finance administrator', 'Payroll assistant'] },
  { id: 'compliance', name: 'Compliance, risk and quality', title: /\b(compliance|risk|quality|governance|health (and|&) safety|data protection)\b.{0,12}\b(officer|manager|analyst|assistant|adviser|advisor|specialist|inspector)\b/i, uses: ['rules', 'records', 'writing', 'data', 'training', 'stakeholders', 'improving'], asks: ['ISO 9001', 'NEBOSH or IOSH', 'GDPR', 'Auditing'], ways: ['Compliance assistant', 'Quality administrator', 'Risk analyst'] },
  { id: 'care', name: 'Health and social care', title: /\b(nurse|nursing|healthcare|health care|care (assistant|worker|manager)|carer|support worker|social worker|midwife|therapist)\b/i, uses: ['support', 'service', 'records', 'rules', 'stakeholders', 'planning'], asks: ['A background check', 'Care Certificate', 'First aid', 'A licence for registered roles'], ways: ['Healthcare assistant', 'Support worker', 'Care coordinator'] },
  { id: 'hospitality', name: 'Retail and hospitality', title: /\b(retail|store|shop|restaurant|hotel|bar|chef|cook|waiter|waitress|barista|hospitality|cashier|front of house)\b/i, uses: ['service', 'selling', 'people', 'money', 'records', 'planning', 'rules'], asks: ['Food hygiene certificate', 'Till and booking systems', 'Shift work'], ways: ['Team member', 'Shift supervisor', 'Assistant manager'] },
  { id: 'logistics', name: 'Logistics and supply chain', title: /\b(logistics|supply chain|warehouse|procurement|buyer|transport|fleet|inventory|purchasing)\b/i, uses: ['planning', 'records', 'stakeholders', 'data', 'money', 'rules', 'improving'], asks: ['CIPS', 'SAP or another ERP system', 'Excel', 'Forklift licence'], ways: ['Logistics coordinator', 'Stock controller', 'Procurement assistant'] },
  { id: 'charity', name: 'Charity and community work', title: /\b(charity|fundrais\w+|community|volunteer(ing)? (manager|coordinator)|outreach|youth worker|non-?profit)\b/i, uses: ['support', 'stakeholders', 'projects', 'selling', 'writing', 'planning', 'people'], asks: ['Grant applications', 'Volunteer management', 'Safeguarding training'], ways: ['Community outreach worker', 'Fundraising assistant', 'Volunteer coordinator'] },
];

export const fieldOf = (title: string): Field | undefined => FIELDS.find((f) => f.title.test(title));

const trim = (text: string) => text.trim().replace(/[.;,\s]+$/, '');

export interface Evidence {
  bulletId: string;
  text: string;
  role: string;
  company: string;
}

/** Lines of the resume that show each skill, the ones with a number in them first. */
export function evidenceIn(resume: ResumeData): Map<SkillId, Evidence[]> {
  const found = new Map<SkillId, Evidence[]>();
  const lines = resume.experience.flatMap((e) => e.bullets.filter((b) => b.text.trim()).map((b) => ({ bulletId: b.id, text: b.text.trim(), role: e.role, company: e.company })));
  for (const id of Object.keys(SKILLS) as SkillId[]) {
    const proof = lines.filter((l) => SKILLS[id].re.test(l.text)).sort((a, b) => Number(/\d/.test(b.text)) - Number(/\d/.test(a.text)));
    if (proof.length) found.set(id, proof);
  }
  return found;
}

export interface FieldFit {
  field: Field;
  shown: number;
}

/** Fields by how much of what they rely on the resume already shows. The one they're in comes last. */
export function rankFields(resume: ResumeData): FieldFit[] {
  const have = evidenceIn(resume);
  const now = fieldOf(resume.experience[0]?.role || resume.headline);
  return FIELDS.map((field) => ({ field, shown: field.uses.filter((u) => have.has(u)).length })).sort(
    (a, b) => Number(a.field === now) - Number(b.field === now) || b.shown / b.field.uses.length - a.shown / a.field.uses.length || a.field.name.localeCompare(b.field.name)
  );
}

/** Abbreviations most readers know in any field. */
const KNOWN = new Set('UK USA US EU UAE IT HR CEO CFO CTO COO PDF API AWS SQL CSS HTML GDPR CV BA BSC MSC MBA PHD AM PM TV PR FAQ VIP USB CRM SEO NHS'.split(' '));

/** Abbreviations from the old field that a new reader may not know. */
export function jargonIn(resume: ResumeData, advert: string): string[] {
  const text = resume.experience.flatMap((e) => e.bullets.map((b) => b.text)).join('\n');
  // "Individual Education Plan (IEP)" has already been explained.
  const found = (text.match(/(?<![\w(])[A-Z][A-Z&]{1,4}\d?\b(?!\w)/g) ?? []).filter((w) => !KNOWN.has(w) && !text.includes(`(${w})`) && !new RegExp(`\\b${w}\\b`).test(advert));
  return [...new Set(found)].slice(0, 8);
}

export interface CareerPlan {
  field: Field;
  from: string;
  carries: { id: SkillId; name: string; label: string; proof: Evidence[] }[];
  missing: { id: SkillId; name: string; ask: string }[];
  /** Often-asked tools and certificates, and whether the resume mentions them. */
  asks: { name: string; has: boolean }[];
  jargon: string[];
  headline: string;
  summary: string;
  story: string;
}

const mentions = (text: string, ask: string) =>
  ask.split(/,\s*|\s+or\s+/).some((a) => new RegExp(`(?<!\\w)${a.replace(/^(a|an|another)\s+/i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`, 'i').test(text));
const lower = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1));

export function careerPlan(resume: ResumeData, fieldId: string, advert = ''): CareerPlan {
  const field = FIELDS.find((f) => f.id === fieldId) ?? FIELDS[0];
  const have = evidenceIn(resume);
  const everything = [resume.summary, ...resume.skills.flatMap((g) => g.items), ...resume.experience.flatMap((e) => e.bullets.map((b) => b.text)), ...resume.education.flatMap((e) => [e.degree, e.details ?? ''])].join('\n');
  const carries = field.uses.filter((u) => have.has(u)).map((id) => ({ id, name: SKILLS[id].name, label: SKILLS[id].label, proof: have.get(id)! }));
  const from = resume.experience[0]?.role || resume.headline || 'Professional';
  const to = lower(field.name);
  const skills = carries.slice(0, 3).map((c) => c.label.toLowerCase());
  // One line each, and never the same line twice.
  const best: Evidence[] = [];
  for (const c of carries) {
    const next = c.proof.find((p) => !best.some((b) => b.bulletId === p.bulletId));
    if (next && best.length < 2) best.push(next);
  }
  const did = best.map((b) => firstPerson(b.text)).filter((t): t is string => Boolean(t));
  return {
    field,
    from,
    carries,
    missing: field.uses.filter((u) => !have.has(u)).map((id) => ({ id, name: SKILLS[id].name, ask: SKILLS[id].ask })),
    asks: field.asks.map((name) => ({ name, has: mentions(everything, name) })),
    jargon: jargonIn(resume, advert),
    headline: `${from} moving into ${to}`,
    summary: [`${from} moving into ${to}${skills.length ? `, with experience in ${listOf(skills)}` : ''}.`, best[0] && `${trim(best[0].text)}.`, '[Say in one line why you’re making this move].'].filter(Boolean).join(' '),
    story: [
      `I’ve been working as ${/^[aeiou]/i.test(from) ? 'an' : 'a'} ${from}, and I’m moving into ${to} because [the real reason, and when you first noticed it].`,
      did.length ? `I’ve already done some of this work. ${did.join('. ')}.` : 'I’ve already done some of this work: [one real example].',
      'What I’m still building is [one skill from their advert], and so far I’ve [a course, some reading or something you’ve tried].',
      'This job is the right next step because [something specific about it].',
    ].join('\n\n'),
  };
}

export interface CareerChanges {
  headline?: string;
  summary?: string;
  /** Skills to list together at the top. Only ones with a line behind them. */
  skills?: SkillId[];
  /** Moves the lines that matter to the new field to the top of each job. */
  reorder?: boolean;
  rewrites?: { bulletId: string; text: string }[];
}

export const GROUP = 'Transferable Skills';

/** Makes the chosen changes to a copy. Nothing is added that the resume didn't already show. */
export function applyCareer(resume: ResumeData, plan: CareerPlan, c: CareerChanges): ResumeData {
  const next = structuredClone(resume);
  if (c.headline?.trim()) next.headline = c.headline.trim();
  if (c.summary?.trim()) next.summary = c.summary.trim();
  const names = plan.carries.filter((s) => c.skills?.includes(s.id)).map((s) => s.label);
  if (names.length) next.skills = [{ id: 'sk-transferable', category: GROUP, items: names }, ...next.skills.filter((g) => g.category !== GROUP)];
  if (c.reorder) {
    const score = (text: string) => plan.carries.reduce((n, s, i) => n + (SKILLS[s.id].re.test(text) ? plan.carries.length - i : 0), 0);
    for (const e of next.experience) e.bullets = e.bullets.map((b) => ({ b, s: score(b.text) })).sort((x, y) => y.s - x.s).map(({ b }) => b);
  }
  for (const r of c.rewrites ?? []) for (const e of next.experience) for (const b of e.bullets) if (b.id === r.bulletId) b.text = r.text;
  return next;
}

/** The lines most worth rewording for the new field. */
export function linesToReword(plan: CareerPlan, max = 6): Evidence[] {
  const out: Evidence[] = [];
  for (let depth = 0; depth < 4; depth++) for (const c of plan.carries) {
    const line = c.proof[depth];
    if (line && out.length < max && !out.some((o) => o.bulletId === line.bulletId)) out.push(line);
  }
  return out;
}

/** False when a rewording brings in a number, a name or a tool the original line didn't have. */
export function staysTrue(before: string, after: string, field: Field): boolean {
  const text = after.trim();
  if (!text || text.length > 320 || /\[|\]/.test(text)) return false;
  const numbers = (s: string): string[] => s.match(/\d[\d,.]*/g)?.map((n) => n.replace(/[,.]+$/, '').replace(/,/g, '')) ?? [];
  const had = numbers(before);
  if (numbers(text).some((n) => !had.includes(n)) || had.some((n) => !numbers(text).includes(n))) return false;
  const old = before.toLowerCase();
  const names: string[] = text.match(/(?<!^)(?<![.!?]\s)\b[A-Z][\w+#&-]*/g) ?? [];
  return names.every((n) => old.includes(n.toLowerCase())) && !field.asks.some((a) => mentions(text, a) && !mentions(before, a));
}
