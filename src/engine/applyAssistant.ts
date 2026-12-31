import type { ApplicantDetails, Preparation, ResumeData } from '../types';
import type { DiscoveredJob } from './jobFinder';
import { analyzeResumeAgainstJD } from './analyzer';
import { generateApplicationKit, listOf, relevantBullets } from './kitGenerator';

/** Text in square brackets is for the person to finish, so it must not reach an employer. */
export const isUnfinished = (text: string) => /\[[^\]]{3,}\]/.test(text);

export const STARTER_QUESTIONS = [
  'Why do you want to work here?',
  'What relevant experience do you have?',
];

/** A copy of the resume with the skills the person confirmed they have. */
export function tailoredResume(resume: ResumeData, confirmed: string[]): ResumeData {
  const copy = structuredClone(resume);
  const listed = new Set(copy.skills.flatMap((g) => g.items.map((i) => i.toLowerCase())));
  const extra = confirmed.filter((s) => !listed.has(s.toLowerCase()));
  if (!extra.length) return copy;
  if (copy.skills.length) copy.skills[0].items.push(...extra);
  else copy.skills.push({ id: 'sk-added', category: 'Core Skills', items: extra });
  return copy;
}

export function draftLetter(resume: ResumeData, job: DiscoveredJob): string {
  return generateApplicationKit(resume, analyzeResumeAgainstJD(resume, job.description)).coverLetter;
}

/** A first draft built only from the resume. Anything it can't know is left in brackets. */
export function draftAnswer(
  question: string,
  resume: ResumeData,
  job: DiscoveredJob,
  details: ApplicantDetails
): string {
  const q = question.toLowerCase();
  if (/sponsor/.test(q)) return details.sponsorship;
  if (/authori[sz]ed|right to work|legally|eligible to work/.test(q)) return details.authorized;
  if (/salary|compensation|pay expect/.test(q)) return details.salary;
  if (/notice period|start date|when can you start|available to start/.test(q)) return details.notice;

  const { matched } = job;
  const current = resume.experience[0];
  if (/why/.test(q) && /(here|us|company|join|role|position|interest|apply)/.test(q)) {
    const fit = matched.length ? ` It also lines up with my experience in ${listOf(matched.slice(0, 3))}.` : '';
    return `The ${job.title} role interests me because [what appeals to you about ${job.company} or this work].${fit}`;
  }

  // Prefer skills named in the question itself, then those the job asks for.
  const asked = resume.skills.flatMap((g) => g.items).filter((s) => q.includes(s.toLowerCase()));
  const bullets = relevantBullets(resume, asked.length ? asked : matched);
  const useful = bullets.filter((b) => b.hits > 0).slice(0, 2);
  if (!useful.length) return '[Your answer. Nothing on your resume covers this directly.]';
  const verb = /present|current/i.test(current.endDate) ? 'I am currently' : 'Most recently I was';
  const opening = /experience|background|yourself/.test(q) ? `${verb} ${current.role} at ${current.company}. ` : '';
  return opening + useful.map((b) => `At ${b.company}: ${b.text.replace(/\.$/, '')}.`).join(' ');
}

export function newPreparation(job: DiscoveredJob, resume: ResumeData, details: ApplicantDetails): Preparation {
  return {
    jobId: job.id,
    confirmed: [],
    coverLetter: null,
    authorized: '',
    sponsorship: '',
    answers: STARTER_QUESTIONS.map((question) => ({
      question,
      answer: draftAnswer(question, resume, job, details),
    })),
  };
}

/** What the auto-fill bookmark reads from the clipboard. Unfinished text is left out. */
export function autoFillPayload(
  resume: ResumeData,
  details: ApplicantDetails,
  coverLetter: string,
  answers: Preparation['answers']
): string {
  const link = (pattern: RegExp) => resume.links.find((l) => pattern.test(l)) ?? '';
  return JSON.stringify({
    tailorcraftedcv: 1,
    name: resume.name,
    email: resume.email,
    phone: resume.phone,
    location: resume.location,
    linkedin: link(/linkedin\./i),
    github: link(/github\./i),
    website: resume.links.find((l) => !/linkedin\.|github\./i.test(l)) ?? '',
    ...details,
    coverLetter: isUnfinished(coverLetter) ? '' : coverLetter,
    answers: answers.filter((a) => a.question.trim() && a.answer.trim() && !isUnfinished(a.answer)),
  });
}
