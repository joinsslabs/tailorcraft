import type { AnalysisResult, ResumeData } from '../types';
import { splitJobTitle } from './analyzer';

export interface ApplicationKit {
  coverLetter: string;
  recruiterMessage: string;
  interviewPrep: {
    question: string;
    focusKeyword: string;
    talkingPoint: string;
  }[];
}

export const listOf = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** Experience bullets, those mentioning the most of `terms` first. */
export function relevantBullets(resume: ResumeData, terms: string[]) {
  const wanted = terms.map((t) => t.toLowerCase());
  return resume.experience
    .flatMap((exp) => exp.bullets.map((b) => ({ role: exp.role, company: exp.company, text: b.text.trim() })))
    .filter((b) => b.text)
    .map((b) => ({ ...b, hits: wanted.filter((t) => b.text.toLowerCase().includes(t)).length }))
    .sort((a, b) => b.hits - a.hits);
}

export function generateApplicationKit(
  resume: ResumeData,
  analysis: AnalysisResult
): ApplicationKit {
  const { role, company } = splitJobTitle(analysis.jobTitle);
  const roleTitle = role || 'this role';
  const companyName = company || 'your team';

  const matchedSkills = analysis.keywords
    .filter((k) => k.presentInResume && k.category !== 'action' && k.category !== 'soft')
    .slice(0, 6)
    .map((k) => k.term);

  const topBullets = relevantBullets(resume, matchedSkills).slice(0, 2);

  const firstExp = resume.experience[0];

  const coverLetter = `Dear Hiring Manager,

I would like to apply for the ${roleTitle} position${companyName !== 'your team' ? ` at ${companyName}` : ''}. With ${
    firstExp ? `my recent experience as ${firstExp.role} at ${firstExp.company}` : 'my background'
  }${matchedSkills.length ? `, and my work with ${listOf(matchedSkills.slice(0, 4))},` : ''} I believe I can contribute to your team.

${
  topBullets.length > 0
    ? `Some of my work that relates to this role:\n${topBullets
        .map((b) => `• ${b.text}`)
        .join('\n')}`
    : resume.summary
}

I would welcome the chance to talk about how my experience fits what you need.

Best regards,
${resume.name}
${[resume.email, resume.phone, resume.links[0]].filter(Boolean).join(' | ')}`;

  const recruiterMessage = `Hi [Name] — I just applied for the ${roleTitle} role${
    companyName !== 'your team' ? ` at ${companyName}` : ''
  } and wanted to reach out directly. Most recently as ${
    firstExp ? `${firstExp.role} at ${firstExp.company}` : resume.headline
  }${matchedSkills.length ? `, and my background includes ${listOf(matchedSkills.slice(0, 3))}` : ''}${
    topBullets[0] ? `. One example: ${topBullets[0].text.replace(/\.$/, '')}` : ''
  }. Would love to connect if you're open to a quick chat!`;

  const topKeywords = analysis.keywords.slice(0, 5);
  const interviewPrep = topKeywords.map((kw, idx) => {
    const matchingBullet = resume.experience
      .flatMap((e) => e.bullets)
      .find((b) => b.text.toLowerCase().includes(kw.term.toLowerCase()));

    const templates = [
      `Walk me through a production project where you used ${kw.term}. What trade-offs did you make?`,
      `How have you applied ${kw.term} to improve reliability, speed, or business metrics?`,
      `Tell me about a time ${kw.term} was critical to solving a difficult team or product bottleneck.`,
      `How do you approach ${kw.term} when scaling a system or collaborating across teams?`,
      `What metrics do you track to validate success when working with ${kw.term}?`,
    ];

    return {
      question: templates[idx % templates.length],
      focusKeyword: kw.term,
      talkingPoint: matchingBullet
        ? `Anchor on your bullet: "${matchingBullet.text}"`
        : `Prepare a 60-second STAR example highlighting your hands-on experience with ${kw.term}.`,
    };
  });

  return {
    coverLetter,
    recruiterMessage,
    interviewPrep,
  };
}
