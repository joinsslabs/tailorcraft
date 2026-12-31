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

export function generateApplicationKit(
  resume: ResumeData,
  analysis: AnalysisResult
): ApplicationKit {
  const { role, company } = splitJobTitle(analysis.jobTitle);
  const roleTitle = role || 'this role';
  const companyName = company || 'your team';

  const matchedSkills = analysis.keywords
    .filter((k) => k.presentInResume)
    .slice(0, 6)
    .map((k) => k.term);

  const topBullets = resume.experience
    .flatMap((exp) => exp.bullets.map((b) => ({ company: exp.company, text: b.text })))
    .slice(0, 2);

  const firstExp = resume.experience[0];

  const coverLetter = `Dear Hiring Manager,

I am excited to apply for the ${roleTitle} position${companyName !== 'your team' ? ` at ${companyName}` : ''}. With ${
    firstExp ? `my recent experience as ${firstExp.role} at ${firstExp.company}` : 'my background'
  } and hands-on expertise in ${matchedSkills.slice(0, 4).join(', ') || 'delivering high-impact work'}, I am confident I can contribute immediately to your team's goals.

${
  topBullets.length > 0
    ? `In my recent roles, I have focused on measurable execution:\n${topBullets
        .map((b) => `• ${b.text}`)
        .join('\n')}`
    : resume.summary
}

What stands out most to me about ${companyName} is the opportunity to apply ${
    matchedSkills.slice(0, 3).join(', ') || 'these skills'
  } at scale while collaborating cross-functionally to ship high-quality outcomes. I would welcome the chance to discuss how my experience aligns with your roadmap.

Best regards,
${resume.name}
${[resume.email, resume.phone, resume.links[0]].filter(Boolean).join(' | ')}`;

  const recruiterMessage = `Hi [Name] — I just applied for the ${roleTitle} role${
    companyName !== 'your team' ? ` at ${companyName}` : ''
  } and wanted to reach out directly. Most recently as ${
    firstExp ? `${firstExp.role} at ${firstExp.company}` : resume.headline
  }, I worked extensively with ${
    matchedSkills.slice(0, 3).join(', ') || 'core stack technologies'
  }${
    topBullets[0] ? ` (${topBullets[0].text.replace(/\.$/, '')})` : ''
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
