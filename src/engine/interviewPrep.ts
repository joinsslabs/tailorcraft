import type { ApplicantDetails, InterviewPrep, ResumeData } from '../types';
import { analyzeResumeAgainstJD } from './analyzer';
import { yearsRequired, yearsWorked, type JobListing } from './jobFinder';
import { listOf } from './kitGenerator';

export type PrepGroup = 'opening' | 'skills' | 'gaps' | 'work' | 'practical';

export const GROUPS: { id: PrepGroup; name: string }[] = [
  { id: 'opening', name: 'Opening' },
  { id: 'skills', name: 'Your skills' },
  { id: 'gaps', name: 'Your gaps' },
  { id: 'work', name: 'How you work' },
  { id: 'practical', name: 'Practical' },
];

export interface PrepQuestion {
  id: string;
  group: PrepGroup;
  question: string;
  /** Why this one is likely, from the advert or the resume. */
  why: string;
  /** Built only from the resume. What it can't know is in [brackets]. */
  draft: string;
  tip?: string;
}

const PAST = new Set('led built ran wrote grew cut won taught made set drove oversaw began brought held sold kept took gave put won spoke found chose rebuilt redid sought dealt fed met'.split(' '));
const isCurrent = (end: string) => /present|current|now|today/i.test(end);
const trim = (text: string) => text.trim().replace(/[.;,\s]+$/, '');

/** "Built dashboards" becomes "I built dashboards". Lines that don't start with a past verb are left as they are. */
export function firstPerson(bullet: string): string | null {
  const text = trim(bullet);
  if (/^responsible for\b/i.test(text)) return `I was r${text.slice(1)}`;
  const first = text.match(/^[A-Za-z]+/)?.[0].toLowerCase() ?? '';
  return PAST.has(first) || /[a-z]{2}ed$/.test(first) ? `I ${text[0].toLowerCase()}${text.slice(1)}` : null;
}

interface Example {
  text: string;
  role: string;
  company: string;
  current: boolean;
}

/** "a Staff Nurse", "an Accountant", but "Head of Sales" stays as it is. */
const aRole = (role: string) =>
  /^(head|director|chief|vice president|vp|co-?founder|founder)\b/i.test(role) ? role : `${/^([aeio]|u(?!ni|se|k\b))/i.test(role) ? 'an' : 'a'} ${role}`;
const where = (e: Example) =>
  `${e.current ? 'In my current job as' : 'When I was'} ${aRole(e.role)}${e.company ? ` at ${e.company}` : ''}`;
const said = (e: Example) => (firstPerson(e.text) ?? `My work included this: ${trim(e.text)}`);
const hasNumber = (text: string) => /\d/.test(text);

function story(e: Example): string {
  const result = hasNumber(e.text)
    ? '[Say how you measured that, and what it meant for the team or customers.]'
    : '[Say what changed because of it, with a number if you have one.]';
  return `${where(e)}, [what was going on and why it mattered]. ${said(e)}. ${result}`;
}

const contains = (text: string, term: string) =>
  new RegExp(`(?<![\\w+#])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w+#])`, 'i').test(text);

const DUTIES = /^(key |main |core |your )?(responsibilities|duties|day to day|accountabilities)|^what you.?ll (do|be doing)|^(in this role|you will|your role|the role)\b/i;
const HEADING = /^[A-Z][^.!?]{2,58}:?$/;

/** Duties as the advert words them: short lines that start with an action. */
export function dutiesIn(advert: string): string[] {
  let inside = false;
  const found: string[] = [];
  for (const raw of advert.split(/\r?\n/).slice(1)) {
    const bulleted = /^\s*[-•*–]/.test(raw);
    const line = raw.replace(/^[\s\-•*–\u200b]+/, '').trim();
    if (!line) continue;
    if (!bulleted && line.length < 60 && DUTIES.test(line)) inside = true;
    else if (!bulleted && HEADING.test(line)) inside = false;
    else if (inside && line.length >= 30 && line.length <= 150 && /^[A-Z][a-z]+(e|n|t|d|p|k|y|l|r|h|w|g|m|s)?\b/.test(line) && !/^(You|We|The|This|Our|A|An|As|If|In|Please|Experience|Knowledge|Ability|Strong)\b/.test(line)) {
      found.push(trim(line));
    }
  }
  return found;
}

const COMMON = new Set('with from that this their your have will into across using which team teams work working other including ensure support provide within about these those them also more such'.split(' '));
const stems = (text: string) => new Set((text.toLowerCase().match(/[a-z]{5,}/g) ?? []).filter((w) => !COMMON.has(w)).map((w) => w.slice(0, 6)));

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 90);

const SKILL_ASKS = [
  (s: string) => `Tell me about a time ${s} mattered in your work.`,
  (s: string) => `What’s been the hardest part of your work with ${s}?`,
  (s: string) => `What’s your best work involving ${s}?`,
  (s: string) => `How would you describe your level in ${s}?`,
];

/** Job titles turn up among an advert's keywords, but nobody asks about "your work with Registered Nurse". */
const A_JOB = /\b(nurse|midwife|doctor|engineer|developer|designer|architect|manager|supervisor|chef|cook|accountant|auditor|analyst|teacher|driver|electrician|plumber|technician|assistant|administrator|officer|consultant|specialist|scientist)s?$/i;
const A_PAPER = /\b(registration|registered|licen[cs]e|certificat(e|ion)|certified|degree|diploma|clearance|dbs|acca|cpa|cima|nvq)\b/i;

export function likelyQuestions(job: JobListing, resume: ResumeData, excludedSkills: string[], details: ApplicantDetails): PrepQuestion[] {
  const out: PrepQuestion[] = [];
  const add = (group: PrepGroup, question: string, why: string, draft: string, tip?: string) => out.push({ id: slug(question), group, question, why, draft, tip });

  const keywords = analyzeResumeAgainstJD(resume, job.description, new Map(), excludedSkills).keywords.filter((k) => k.category !== 'action' && !A_JOB.test(k.term));
  const matched = keywords.filter((k) => k.presentInResume).map((k) => k.term);
  const missing = keywords.filter((k) => !k.presentInResume).map((k) => k.term);
  const examples: Example[] = resume.experience.flatMap((e) => e.bullets.filter((b) => b.text.trim()).map((b) => ({ text: b.text, role: e.role, company: e.company, current: isCurrent(e.endDate) })));
  const used = new Set<Example>();
  const take = (fits: (e: Example) => boolean) => {
    const e = examples.find((x) => !used.has(x) && fits(x)) ?? examples.find(fits);
    if (e) used.add(e);
    return e;
  };

  // Opening
  const now = resume.experience[0];
  const current = now && isCurrent(now.endDate);
  const before = resume.experience[1];
  const best = examples.find((e) => e.role === now?.role && e.company === now?.company && matched.some((m) => contains(e.text, m))) ?? examples[0];
  add(
    'opening',
    'Tell me about yourself.',
    'Nearly every interview opens this way.',
    [
      now ? `${current ? 'I’m' : 'Most recently I was'} ${aRole(now.role)} at ${now.company}.` : '[Say what you do now, in one sentence.]',
      before && `Before that I was ${aRole(before.role)} at ${before.company}.`,
      best && `${said(best)}.`,
      matched.length > 0 && `My experience covers ${listOf(matched.slice(0, 3))}, which this role asks for.`,
      '[Finish with why you want this job next.]',
    ].filter(Boolean).join(' '),
    'Keep it under 90 seconds: now, before, and why this job.'
  );
  add(
    'opening',
    job.company ? `Why do you want to work at ${job.company}?` : 'Why do you want this job?',
    'They want to know you chose them on purpose.',
    `[Something specific ${job.company || 'this employer'} does that appeals to you, and why.] ${matched.length ? `The role also needs ${listOf(matched.slice(0, 2))}, which I already have experience with.` : '[How the role fits what you’ve done.]'}`,
    'Name one thing from their website or news that isn’t in the advert.'
  );
  if (current) {
    add('opening', `Why are you leaving ${now.company}?`, `Your resume shows you still work there.`, `I’ve learned a lot at ${now.company}. [What you want next that you can’t get there.]`, 'Talk about what you’re moving towards. Don’t criticise anyone.');
  }

  // Skills they can evidence, the ones with an example first
  const shown = (term: string) => examples.some((e) => contains(e.text, term));
  [...matched.filter(shown), ...matched.filter((t) => !shown(t))].slice(0, 4).forEach((skill, i) => {
    const e = take((x) => contains(x.text, skill));
    add(
      'skills',
      SKILL_ASKS[i](skill),
      e ? 'The advert asks for it, and your resume shows you’ve done it.' : 'The advert asks for it. Your resume lists it without an example, so expect to be tested.',
      e ? story(e) : `[A time you worked with ${skill}: where you were, what you did and what changed.]`,
      'Situation, what you did, result. Say “I”, not “we”, for your own part.'
    );
  });

  // Gaps
  missing.slice(0, 3).forEach((skill) =>
    A_PAPER.test(skill)
      ? add('gaps', `Do you have ${skill}?`, 'The advert asks for it and your resume doesn’t mention it.', `[Yes, and when it runs out. Or: not yet, and the date you expect it.]`, 'If you have it, add it to your resume. It’s often a must.')
      : add(
      'gaps',
      `The role asks for ${skill}. What’s your experience with it?`,
      'The advert asks for it and your resume doesn’t mention it.',
      `I haven’t worked with ${skill} yet. ${matched.length ? `My experience so far is in ${listOf(matched.slice(0, 2))}. ` : ''}[The closest thing you’ve done.] [How you’d get up to speed, and by when.]`,
      `If you have worked with ${skill}, say where instead, and add it to your resume.`
    )
  );
  const wants = yearsRequired(job.description);
  const has = yearsWorked(resume);
  if (wants !== null && has !== null && wants > has + 1) {
    add('gaps', `We asked for ${wants}+ years of experience. Why are you ready for this?`, `Your resume shows about ${Math.round(has)}.`, `${best ? `${said(best)}. ` : ''}[Why that shows you can do this job now.]`, 'Answer with work you’ve done, not with years.');
  }

  // How they work
  const counted = take((e) => hasNumber(e.text) && !used.has(e)) ?? null;
  if (counted) {
    add('work', `Your resume says: “${trim(counted.text)}”. Tell me more about that.`, 'Numbers on a resume get questions.', `${where(counted)}, [what the problem was]. [The two or three things you did, in order.] [How you know the number is right.]`, 'Be ready to explain how it was measured.');
  }
  dutiesIn(job.description).slice(0, 2).forEach((duty) => {
    const words = stems(duty);
    const e = examples.find((x) => [...stems(x.text)].filter((w) => words.has(w)).length >= 2);
    add('work', `Part of this job is: “${duty}”. How would you go about it?`, 'This is one of the duties in the advert.', e ? `The closest thing I’ve done was this. ${story(e)} [How you’d use that here.]` : '[Your first steps.] [Who you’d talk to.] [How you’d know it was going well.]');
  });
  add('work', 'Tell me about a mistake you made at work.', 'A common question in any field.', '[A real mistake, with a limited effect.] [What you did to put it right.] [What you do differently now.]', 'Spend most of the answer on what you changed.');
  add('work', 'Tell me about a disagreement with someone at work.', 'A common question in any field.', '[What you each wanted, fairly described.] [What you did to settle it.] [How things were afterwards.]');

  // Practical
  add('practical', 'What salary are you looking for?', job.salary ? `The advert says ${job.salary}.` : 'The advert doesn’t give the pay, so know your number.', details.salary ? `I’m looking for ${details.salary}.` : '[Your range, based on what similar jobs pay there.]', job.salary ? undefined : 'You can also ask for their range first.');
  add('practical', 'When could you start?', 'They’ll need this to plan.', details.notice ? `My notice period or start date is ${details.notice}.` : '[Your notice period, or the earliest date.]');
  if (job.visa || details.sponsorship === 'Yes') {
    const offer = job.visa === 'stated' ? ' I saw that you offer visa help.' : '';
    add('practical', 'Do you need a visa to work here?', job.visaNote || 'You said you need sponsorship.', details.sponsorship === 'Yes' ? `Yes, I’d need sponsorship.${offer} [Your current status, and when you could move.]` : details.sponsorship === 'No' ? 'No, I don’t need sponsorship.' : '[Yes or no, your current status, and when you could move.]', 'Be direct. Hiding it costs you more later.');
  }
  if (job.remote) {
    add('practical', 'How do you work well when you’re fully remote?', 'This job is fully remote.', '[How you plan your day.] [How you keep people up to date.] [A time you worked well at a distance.]');
  }
  const seen = new Set<string>();
  return out.filter((q) => !seen.has(q.id) && seen.add(q.id));
}

/** Good questions for the candidate to ask, shaped by what the advert leaves out. */
export function questionsToAsk(job: JobListing): string[] {
  const duty = dutiesIn(job.description)[0];
  return [
    'What would a great first three months look like?',
    duty && duty.length <= 100 ? `The advert mentions “${duty}”. How does the team handle that today?` : 'What is the team’s biggest problem right now?',
    job.visa === 'stated' ? 'Which visa costs do you cover, and how long does it usually take?' : job.visa === 'possible' ? 'Do you sponsor visas for this role, and which costs do you cover?' : '',
    job.remote ? 'Which hours does the team overlap, and how do you stay in touch?' : 'What does a normal week look like for this role?',
    job.salary ? '' : 'What is the pay range for this role?',
    'What are the next steps, and when should I hear from you?',
  ].filter(Boolean);
}

const WORDS_PER_MINUTE = 130;

/** Plain checks on an answer, the most useful first. */
export function checkAnswer(text: string): { good: boolean; text: string }[] {
  const spoken = text.trim().split(/\s+/).filter(Boolean).length;
  if (!spoken) return [];
  const open = (text.match(/\[[^\]]{3,}\]/g) ?? []).length;
  const seconds = Math.round((spoken / WORDS_PER_MINUTE) * 60 / 5) * 5;
  const length = seconds >= 120 ? `about ${(seconds / 60).toFixed(1).replace('.0', '')} minutes` : `about ${Math.max(5, seconds)} seconds`;
  const we = (text.match(/\bwe\b/gi) ?? []).length;
  const me = (text.match(/\bI\b|\bI[’']/g) ?? []).length;
  return [
    open ? { good: false, text: open === 1 ? 'One part in [brackets] to fill in' : `${open} parts in [brackets] to fill in` } : { good: true, text: 'Nothing left to fill in' },
    spoken > 290 ? { good: false, text: `Takes ${length} to say. Aim for two minutes at most` } : seconds < 15 && !open ? { good: false, text: `Takes ${length} to say. Add an example or a result` } : { good: true, text: `Takes ${length} to say` },
    ...(we > me && we > 1 ? [{ good: false, text: 'Says “we” more than “I”. Make your own part clear' }] : []),
  ];
}

export const prepKey = (job: Pick<JobListing, 'url' | 'title' | 'company'>) => job.url || `${job.title}|${job.company}`;

export const emptyPrep = (key: string): InterviewPrep => ({ key, answers: {}, ready: [], custom: [], updatedAt: Date.now() });

/** Everything on one page, to read on the day. */
export function prepNotes(job: JobListing, questions: PrepQuestion[], prep: InterviewPrep): string {
  const qa = questions.map((q) => `${q.question}\n${prep.answers[q.id] ?? q.draft}`).join('\n\n');
  return `${job.title}${job.company ? `, ${job.company}` : ''}\n\n${qa}\n\nQuestions to ask them\n${questionsToAsk(job).map((q) => `- ${q}`).join('\n')}\n`;
}
