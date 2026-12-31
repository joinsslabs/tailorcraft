import type { AnalysisResult, ResumeData } from '../types';

export interface LinkedInCheckItem {
  id: string;
  section: 'Headline' | 'About' | 'Experience' | 'Skills' | 'Profile';
  label: string;
  passed: boolean;
  tip: string;
  points: number;
}

export interface LinkedInHeadlineOption {
  id: string;
  style: string;
  text: string;
}

export interface LinkedInAnalysis {
  score: number;
  checks: LinkedInCheckItem[];
  headlineOptions: LinkedInHeadlineOption[];
  suggestedAbout: string;
  topSkillsToPin: string[];
}

export function analyzeLinkedInProfile(
  headline: string,
  about: string,
  resume: ResumeData,
  jdAnalysis: AnalysisResult
): LinkedInAnalysis {
  const targetRole = jdAnalysis.jobTitle.split(/\s*[—–-]\s*/)[0]?.trim() || resume.headline;
  const topSkills = Array.from(
    new Set([
      ...jdAnalysis.keywords.filter((k) => k.presentInResume).map((k) => k.term),
      ...resume.skills.flatMap((g) => g.items),
    ])
  ).slice(0, 12);

  const missingHighValue = jdAnalysis.keywords
    .filter((k) => !k.presentInResume && k.importance === 'required')
    .slice(0, 3)
    .map((k) => k.term);

  const hasMetricInAbout = /(\d+%|\$\d+|\d+x|\d+\+|\b\d{2,}\b)/i.test(about);
  const hasMetricInExp = resume.experience.some((e) =>
    e.bullets.some((b) => /(\d+%|\$\d+|\d+x|\d+\+)/i.test(b.text))
  );
  const hasLinkedInUrl = resume.links.some((l) => /linkedin\.com\/in\//i.test(l));
  const aboutHasCTA = /(reach out|connect|dm|message|email|open to|let'?s chat|@)/i.test(about);

  const checks: LinkedInCheckItem[] = [
    {
      id: 'li-hl-len',
      section: 'Headline',
      label: 'Headline uses 60–220 characters with keywords',
      passed: headline.trim().length >= 55 && headline.trim().length <= 220,
      tip: 'LinkedIn gives 220 chars — pack your target title, core stack, and value prop.',
      points: 15,
    },
    {
      id: 'li-hl-role',
      section: 'Headline',
      label: `Headline mirrors target role (${targetRole})`,
      passed: headline.toLowerCase().includes(targetRole.toLowerCase().split(' ')[0] || ''),
      tip: `Recruiters search by exact job title. Include "${targetRole}".`,
      points: 10,
    },
    {
      id: 'li-hl-anti',
      section: 'Headline',
      label: 'Avoids passive phrases ("Looking for...", "Unemployed")',
      passed: !/(looking for|seeking|unemployed|open to anything)/i.test(headline),
      tip: 'Use "Open to Work" settings instead of putting "Looking for..." in your headline.',
      points: 10,
    },
    {
      id: 'li-ab-hook',
      section: 'About',
      label: 'About section has 300+ characters with a strong hook',
      passed: about.trim().length >= 300,
      tip: 'Aim for 3–4 short paragraphs; the first 210 characters appear before "see more".',
      points: 15,
    },
    {
      id: 'li-ab-metrics',
      section: 'About',
      label: 'About includes quantifiable impact / numbers',
      passed: hasMetricInAbout,
      tip: 'Include at least 1–2 concrete metrics (%, $, scale, latency, users) in your About.',
      points: 15,
    },
    {
      id: 'li-ab-cta',
      section: 'About',
      label: 'About ends with a clear Call-To-Action (email / DM)',
      passed: aboutHasCTA,
      tip: 'Tell recruiters how to reach you (e.g., email or LinkedIn DM).',
      points: 10,
    },
    {
      id: 'li-exp-metrics',
      section: 'Experience',
      label: 'Experience bullets highlight measurable outcomes',
      passed: hasMetricInExp,
      tip: 'Quantified bullets perform significantly better with hiring managers.',
      points: 10,
    },
    {
      id: 'li-sk-count',
      section: 'Skills',
      label: 'At least 8+ relevant skills ready to pin',
      passed: topSkills.length >= 8,
      tip: 'LinkedIn lets you list up to 50 skills and pin your top 3 for recruiter search.',
      points: 10,
    },
    {
      id: 'li-url',
      section: 'Profile',
      label: 'Custom LinkedIn URL configured',
      passed: hasLinkedInUrl,
      tip: 'Claim linkedin.com/in/yourname without random trailing numbers.',
      points: 5,
    },
  ];

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.points : 0), 0);

  const stack3 = topSkills.slice(0, 3).join(' • ');
  const stack5 = topSkills.slice(0, 5).join(', ');
  const firstBullet = resume.experience[0]?.bullets[0]?.text || '';

  const headlineOptions: LinkedInHeadlineOption[] = [
    {
      id: 'hl-search',
      style: 'Recruiter Search (Keyword-Rich)',
      text: `${targetRole} | ${stack3 || 'Cloud & Scalable Systems'} | Building High-Impact Products`.slice(
        0,
        220
      ),
    },
    {
      id: 'hl-impact',
      style: 'Impact & Value Prop',
      text: `${targetRole}${resume.experience[0]?.company ? ` @ ${resume.experience[0].company}` : ''} — ${topSkills.slice(0, 4).join(' · ')} | Driving Measurable Scale & Reliability`.slice(
        0,
        220
      ),
    },
    {
      id: 'hl-concise',
      style: 'Crisp Executive',
      text: `${targetRole} | ${topSkills.slice(0, 4).join(' / ')} | ${missingHighValue[0] ? `${missingHighValue[0]} & ` : ''}Systems Architecture`.slice(
        0,
        220
      ),
    },
  ];

  const topBullets = resume.experience
    .flatMap((e) => e.bullets.map((b) => b.text))
    .slice(0, 3);

  const suggestedAbout = `I'm a ${targetRole} focused on turning complex technical & product challenges into fast, reliable outcomes.

${resume.summary}

Highlights from my recent work:
${
  topBullets.length > 0
    ? topBullets.map((b) => `• ${b}`).join('\n')
    : `• ${firstBullet || 'Delivered scalable, production-grade systems with measurable user impact.'}`
}

Core Stack & Strengths: ${stack5 || 'Modern Cloud, APIs, & Cross-Functional Execution'}.

Let's connect! Feel free to DM me here or reach out at ${resume.email || 'my email'}.`;

  return {
    score,
    checks,
    headlineOptions,
    suggestedAbout,
    topSkillsToPin: topSkills.slice(0, 10),
  };
}
