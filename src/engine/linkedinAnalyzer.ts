import type { AnalysisResult, ResumeData } from '../types';
import { splitJobTitle } from './analyzer';
import { yearsWorked } from './jobFinder';

export type LinkedInSection = 'Headline' | 'About' | 'Skills' | 'Resume';

export interface LinkedInCheck {
  id: string;
  section: LinkedInSection;
  label: string;
  earned: number;
  points: number;
  /** What to do next. Empty when full marks are earned. */
  fix: string;
}

export interface LinkedInHeadline {
  id: string;
  style: string;
  why: string;
  text: string;
}

export interface LinkedInFacts {
  /** The person's own latest job title, never the title in the job post. */
  title: string;
  target: string;
  /** Skills the job asks for that the resume shows, then the rest of the resume's skills. */
  skills: string[];
  wanted: string[];
  missing: string[];
  results: string[];
}

export const HEADLINE_MAX = 220;
export const ABOUT_MAX = 2600;
/** Roughly what shows before "see more". */
export const ABOUT_FOLD = 260;
export const TOP_SKILLS = 5;

/** A figure that says something was achieved. Years of experience alone don't. */
const HAS_RESULT = /\d+(?:\.\d+)?\s?(?:%|x\b|\+(?!\s*(?:years|yrs)))|\d\S* to \S*\d|[$€£₦]\s?\d|\b\d[\d,]*[kKmM]?\s+(?!years?\b|yrs?\b)[a-z]/;
const CLICHES =
  /\b(results[- ]driven|results[- ]oriented|team player|hard[- ]?working|detail[- ]oriented|go[- ]getter|self[- ]starter|think outside the box|proven track record|dynamic|synergy|guru|ninja|rockstar|passionate|motivated|seasoned)\b/gi;
const IRREGULAR = 'led built wrote ran won grew cut drove took made set held taught sold began brought kept oversaw'.split(' ');

const has = (text: string, term: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text);

const unique = (items: string[]) => {
  const seen = new Set<string>();
  return items.filter((i) => i.trim() && !seen.has(i.toLowerCase()) && seen.add(i.toLowerCase()));
};

/** Percentages and money say more than a plain count. */
const strength = (text: string) => (/\d\s?%|[$€£₦]\s?\d|\d\s?x\b|\d\S* to \S*\d/i.test(text) ? 2 : HAS_RESULT.test(text) ? 1 : 0);

export function linkedInFacts(resume: ResumeData, job: AnalysisResult): LinkedInFacts {
  // Soft skills and verbs are true of everyone, so recruiters don't search for them.
  const searchable = job.keywords.filter((k) => k.category !== 'soft' && k.category !== 'action');
  const wanted = searchable.filter((k) => k.presentInResume).map((k) => k.term);
  return {
    title: (resume.experience[0]?.role || resume.headline).trim(),
    target: splitJobTitle(job.jobTitle).role.split(',')[0].trim(),
    skills: unique([...wanted, ...resume.skills.flatMap((g) => g.items)]),
    wanted,
    missing: searchable.filter((k) => !k.presentInResume).map((k) => k.term),
    results: resume.experience
      .flatMap((e) => e.bullets.map((b) => b.text.trim()))
      .filter((t) => t && !/\[[^\]]*\]/.test(t)) // Unfilled templates such as [X%].
      .map((text, i) => ({ text, rank: strength(text) * 100 - i }))
      .sort((a, b) => b.rank - a.rank)
      .map((r) => r.text),
  };
}

const PAST: Record<string, string> = {
  reducing: 'reduced', cutting: 'cut', improving: 'improved', increasing: 'increased', growing: 'grew', saving: 'saved',
  boosting: 'boosted', raising: 'raised', lowering: 'lowered', generating: 'generated', serving: 'served', supporting: 'supported',
  delivering: 'delivered', driving: 'drove', shortening: 'shortened', achieving: 'achieved', winning: 'won', closing: 'closed',
};

/** The result inside a bullet, short enough for a headline: "reducing MTTR by 46%" becomes "Reduced MTTR by 46%". */
export function shortResult(bullet: string): string {
  const clauses = bullet.replace(/[.;]\s*$/, '').split(/,\s+(?!\d)|;\s+|\s+(?:and|by)\s+(?=[a-z]+ing\b)|\s+(?=(?:reducing|cutting|improving|increasing|saving|boosting)\b)/);
  for (const clause of clauses) {
    const [first, ...rest] = clause.trim().split(/\s+/);
    const verb = PAST[first.toLowerCase()] ?? (/ed$/i.test(first) || IRREGULAR.includes(first.toLowerCase()) ? first.toLowerCase() : '');
    const text = [verb, ...rest].join(' ');
    if (verb && strength(clause) && text.length <= 70) return text[0].toUpperCase() + text.slice(1);
  }
  return '';
}

/** Adds parts while they fit, so a headline is never cut off mid-word. */
function join(parts: string[], skills: string[]): string {
  let text = parts.filter(Boolean).join(' | ');
  skills.forEach((skill, i) => {
    const next = `${text}${i ? ', ' : text ? ' | ' : ''}${skill}`;
    if (next.length <= HEADLINE_MAX) text = next;
  });
  return text.slice(0, HEADLINE_MAX);
}

export function linkedInHeadlines(resume: ResumeData, facts: LinkedInFacts): LinkedInHeadline[] {
  const { title, target } = facts;
  const skills = facts.skills.filter((s) => !has(title, s));
  const company = resume.experience[0]?.company;
  const current = /present|current|now/i.test(resume.experience[0]?.endDate ?? '');
  const result = facts.results.map(shortResult).find(Boolean) ?? '';
  const options: LinkedInHeadline[] = [
    {
      id: 'search',
      style: 'Easy to find',
      why: 'Your title, then the skills recruiters filter by.',
      text: join([title], skills.slice(0, 6)),
    },
  ];
  if (result) {
    options.push({
      id: 'result',
      style: 'Leads with proof',
      why: 'Puts your strongest result where people see it first.',
      text: join([title, result], skills.slice(0, 4)),
    });
  }
  if (company && current) {
    options.push({
      id: 'company',
      style: 'Trades on your employer',
      why: 'Best when people in your field know the company.',
      text: join([title ? `${title} at ${company}` : company], skills.slice(0, 5)),
    });
  }
  if (target && title && target.toLowerCase() !== title.toLowerCase()) {
    options.push({
      id: 'target',
      style: 'Says where you’re headed',
      why: 'Everyone can see this, including your employer.',
      text: join([title, `Looking for ${target} roles`], skills.slice(0, 4)),
    });
  }
  return options.filter((o) => o.text);
}

/** Turns a resume bullet into a first-person sentence: "Led X" becomes "I led X." */
function asSentence(bullet: string): string {
  const text = bullet.replace(/[.;]\s*$/, '');
  const first = text.split(/\s+/)[0];
  const isVerb = /[a-z]ed$/i.test(first) || IRREGULAR.includes(first.toLowerCase());
  return `${isVerb ? `I ${first.toLowerCase()}${text.slice(first.length)}` : text}.`;
}

export function linkedInAbout(resume: ResumeData, facts: LinkedInFacts): string {
  const years = Math.floor(yearsWorked(resume) ?? 0);
  const job = resume.experience[0];
  const at = job?.company && /present|current|now/i.test(job.endDate) ? ` at ${job.company}` : '';
  const article = /^(?:[AEIOaeio]|[FHLMNRSX][A-Z])/.test(facts.title) ? 'an' : 'a';
  const [hook, ...others] = facts.results;
  return [
    hook && asSentence(hook),
    facts.title && `I’m ${article} ${facts.title}${at}${years >= 2 && !/\byears?\b/i.test(resume.summary) ? `, with ${years} years of experience` : ''}. ${resume.summary}`.trim(),
    others.length > 0 && `More of what I’ve done:\n${others.slice(0, 3).map((b) => `• ${b}`).join('\n')}`,
    facts.skills.length > 0 && `What I work with: ${facts.skills.slice(0, 10).join(', ')}.`,
    'Message me here if you’re working on something similar.',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, ABOUT_MAX);
}

const resumeText = (resume: ResumeData) =>
  [
    resume.headline,
    resume.summary,
    ...resume.skills.flatMap((g) => [g.category, ...g.items]),
    ...resume.experience.flatMap((e) => [e.role, e.company, e.startDate, e.endDate, ...e.bullets.map((b) => b.text)]),
    ...resume.projects.map((p) => JSON.stringify(p)),
    ...resume.education.map((e) => JSON.stringify(e)),
  ].join('\n');

/** Skills and figures in the profile that the resume doesn't back up. */
export function unsupportedClaims(text: string, resume: ResumeData, facts: LinkedInFacts): string[] {
  const known = resumeText(resume);
  const figures = (text.match(/[$€£₦]?\d+(?:[.,]\d+)*\s?%?/g) ?? [])
    .map((n) => n.trim())
    .filter((n) => !known.includes(n))
    .filter((n) => !new RegExp(`${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\+?\\s+(?:years|yrs)`, 'i').test(text));
  return unique([...facts.missing.filter((m) => has(text, m)), ...figures]);
}

const words = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).filter((w) => w.length > 1);

/** Scores the words as written, so a pasted profile and a suggested one are judged the same way. */
export function checkLinkedIn(headlineText: string, aboutText: string, resume: ResumeData, facts: LinkedInFacts): LinkedInCheck[] {
  // Figures and skills the resume doesn't back up earn nothing.
  const invented = unsupportedClaims(`${headlineText}\n${aboutText}`, resume, facts);
  const backed = (text: string) => invented.reduce((t, claim) => t.replaceAll(claim, ''), text);
  const headline = backed(headlineText);
  const about = backed(aboutText);
  const checks: LinkedInCheck[] = [];
  const add = (section: LinkedInSection, id: string, label: string, points: number, share: number, fix: string) => {
    const earned = Math.round(points * Math.min(1, Math.max(0, share)));
    checks.push({ id, section, label, points, earned, fix: earned < points ? fix : '' });
  };
  const list = (items: string[]) => items.slice(0, 3).join(', ');

  const titleWords = words(facts.title);
  const shown = titleWords.filter((w) => words(headline.slice(0, 80)).includes(w)).length;
  add('Headline', 'title', 'Opens with your job title', 8, titleWords.length ? shown / titleWords.length : 0,
    facts.title ? `Start with “${facts.title}”. Search results cut long headlines short.` : 'Add your latest job title to your resume, then use it here.');
  const goal = Math.min(4, facts.wanted.length);
  const inHeadline = facts.wanted.filter((s) => has(headline, s)).length;
  add('Headline', 'skills', 'Names skills this job asks for', 10, goal ? inHeadline / goal : 0,
    goal ? `Name ${goal - inHeadline} more: ${list(facts.wanted.filter((s) => !has(headline, s)))}.` : 'Your resume shows none of the skills this job names yet.');
  add('Headline', 'result', 'Shows a result', 8, HAS_RESULT.test(headline) ? 1 : 0, 'Add one number you’re proud of, such as a percentage or the size of what you ran.');

  const opening = about.trim().slice(0, ABOUT_FOLD);
  add('About', 'hook', 'Opens with something specific', 10, !opening ? 0 : HAS_RESULT.test(opening) ? 1 : 0.25,
    'Only the first lines show before “see more”. Put your best result there.');
  const figures = new Set(about.match(/\d+(?:[.,]\d+)*%?/g) ?? []).size;
  add('About', 'numbers', 'Backs it up with numbers', 8, figures / 3, `Use at least 3 real figures. You have ${figures}.`);
  const aboutGoal = Math.min(8, facts.wanted.length);
  const inAbout = facts.wanted.filter((s) => has(about, s)).length;
  add('About', 'about-skills', 'Covers the job’s skills', 9, aboutGoal ? inAbout / aboutGoal : 0,
    aboutGoal ? `Work in ${list(facts.wanted.filter((s) => !has(about, s)))}.` : 'Your resume shows none of the skills this job names yet.');
  add('About', 'length', 'Says enough', 5, about.trim().length / 600, 'Aim for at least 600 characters.');
  const cliches = unique((`${headline} ${about}`.match(CLICHES) ?? []).map((c) => c.toLowerCase()));
  add('About', 'cliches', 'Avoids empty phrases', 5, about.trim() ? 1 - cliches.length / 2 : 0,
    cliches.length ? `Replace ${cliches.slice(0, 3).map((c) => `“${c}”`).join(', ')} with an example.` : 'Write your About first.');
  add('About', 'contact', 'Invites a message', 3, /\b(message|reach out|contact|email|get in touch|connect)\b|@/i.test(about) ? 1 : 0, 'End by saying what people should message you about.');

  const total = facts.wanted.length + facts.missing.length;
  add('Skills', 'coverage', 'Your skills fit this job', 22, total ? facts.wanted.length / total : 0,
    total ? `You show ${facts.wanted.length} of the ${total} skills this job names. Learn or add only what’s true.` : 'Paste a job description to compare your skills with.');

  const bullets = resume.experience.flatMap((e) => e.bullets).filter((b) => b.text.trim());
  const proven = bullets.filter((b) => strength(b.text)).length;
  add('Resume', 'bullets', 'Your experience shows results', 9, bullets.length ? proven / bullets.length / 0.6 : 0,
    `${proven} of ${bullets.length} bullets on your resume have a number. LinkedIn’s Experience section needs them too.`);
  const link = resume.links.join(' ').match(/linkedin\.com\/in\/([\w-]+)/i)?.[1];
  add('Resume', 'link', 'Has a clean profile link', 3, link ? (/-[a-z]*\d[\da-z]{5,}$/i.test(link) ? 0.4 : 1) : 0,
    link ? 'Edit your public profile URL on LinkedIn to remove the random ending.' : 'Add your linkedin.com/in/ link to your resume.');
  return checks;
}

export const scoreOf = (checks: LinkedInCheck[]) => checks.reduce((sum, c) => sum + c.earned, 0);
