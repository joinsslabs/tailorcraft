import type {
  AnalysisResult,
  CategoryScore,
  ExtractedKeyword,
  KeywordCategory,
  KeywordImportance,
  MasterBullet,
  ResumeData,
  TailorSuggestion,
  WeakBullet,
} from '../types';

interface TaxonomyEntry {
  term: string;
  aliases?: string[];
  category: KeywordCategory;
}

const TAXONOMY: TaxonomyEntry[] = [
  // Technical / Languages / Frameworks
  { term: 'TypeScript', aliases: ['ts'], category: 'technical' },
  { term: 'JavaScript', aliases: ['js', 'es6'], category: 'technical' },
  { term: 'React', aliases: ['reactjs', 'react.js'], category: 'technical' },
  { term: 'Next.js', aliases: ['nextjs'], category: 'technical' },
  { term: 'Node.js', aliases: ['nodejs'], category: 'technical' },
  { term: 'Python', category: 'technical' },
  { term: 'Go', aliases: ['golang'], category: 'technical' },
  { term: 'Rust', category: 'technical' },
  { term: 'Java', category: 'technical' },
  { term: 'C#', aliases: ['.net', 'dotnet'], category: 'technical' },
  { term: 'SQL', aliases: ['postgresql', 'postgres', 'mysql'], category: 'technical' },
  { term: 'PostgreSQL', aliases: ['postgres'], category: 'technical' },
  { term: 'Redis', category: 'technical' },
  { term: 'MongoDB', category: 'technical' },
  { term: 'GraphQL', category: 'technical' },
  { term: 'REST APIs', aliases: ['rest api', 'restful'], category: 'technical' },
  { term: 'Tailwind CSS', aliases: ['tailwindcss'], category: 'technical' },
  { term: 'HTML5', aliases: ['html'], category: 'technical' },
  { term: 'CSS3', aliases: ['css'], category: 'technical' },
  { term: 'WebSockets', aliases: ['websocket'], category: 'technical' },
  { term: 'Micro-frontends', aliases: ['microfrontends', 'micro frontends'], category: 'technical' },
  { term: 'Microservices', category: 'technical' },
  { term: 'System Design', category: 'technical' },
  { term: 'Core Web Vitals', aliases: ['web performance'], category: 'technical' },
  { term: 'gRPC', category: 'technical' },
  { term: 'FastAPI', category: 'technical' },
  { term: 'PyTorch', category: 'technical' },
  { term: 'Apache Spark', aliases: ['spark', 'pyspark'], category: 'technical' },
  { term: 'Kafka', aliases: ['apache kafka'], category: 'technical' },
  { term: 'Linux', category: 'technical' },
  { term: 'Bash', aliases: ['shell scripting'], category: 'technical' },

  // Tools / Cloud / DevOps / Analytics
  { term: 'AWS', aliases: ['amazon web services'], category: 'tools' },
  { term: 'GCP', aliases: ['google cloud'], category: 'tools' },
  { term: 'Azure', category: 'tools' },
  { term: 'Docker', aliases: ['containerization'], category: 'tools' },
  { term: 'Kubernetes', aliases: ['k8s', 'eks', 'gke'], category: 'tools' },
  { term: 'Terraform', aliases: ['infrastructure as code', 'iac'], category: 'tools' },
  { term: 'Helm', category: 'tools' },
  { term: 'ArgoCD', aliases: ['gitops'], category: 'tools' },
  { term: 'Ansible', category: 'tools' },
  { term: 'Prometheus', category: 'tools' },
  { term: 'Grafana', category: 'tools' },
  { term: 'Snowflake', category: 'tools' },
  { term: 'BigQuery', category: 'tools' },
  { term: 'dbt', category: 'tools' },
  { term: 'Airflow', aliases: ['apache airflow'], category: 'tools' },
  { term: 'Vector Databases', aliases: ['pinecone', 'pgvector', 'qdrant'], category: 'tools' },
  { term: 'CI/CD', aliases: ['cicd', 'ci/cd pipelines'], category: 'tools' },
  { term: 'GitHub Actions', category: 'tools' },
  { term: 'Playwright', category: 'tools' },
  { term: 'Jest', category: 'tools' },
  { term: 'OpenTelemetry', category: 'tools' },
  { term: 'Datadog', category: 'tools' },
  { term: 'Amplitude', category: 'tools' },
  { term: 'Mixpanel', category: 'tools' },
  { term: 'Figma', category: 'tools' },
  { term: 'Jira', category: 'tools' },
  { term: 'Stripe', category: 'tools' },
  { term: 'Git', category: 'tools' },

  // Domain / Product / Security / Process
  { term: 'Observability', category: 'domain' },
  { term: 'SLOs', aliases: ['slo', 'sli', 'slas', 'sla'], category: 'domain' },
  { term: 'Incident Response', aliases: ['on-call', 'postmortem'], category: 'domain' },
  { term: 'Data Pipelines', aliases: ['etl', 'elt', 'data modeling'], category: 'domain' },
  { term: 'Data Governance', aliases: ['data quality'], category: 'domain' },
  { term: 'RAG', aliases: ['retrieval-augmented generation'], category: 'domain' },
  { term: 'Fine-tuning', aliases: ['model evaluation', 'evals'], category: 'domain' },
  { term: 'Automated Testing', aliases: ['unit testing', 'e2e testing'], category: 'domain' },
  { term: 'SOC 2', aliases: ['soc2'], category: 'domain' },
  { term: 'RBAC', aliases: ['role-based access control'], category: 'domain' },
  { term: 'SSO', aliases: ['single sign-on'], category: 'domain' },
  { term: 'B2B SaaS', aliases: ['saas'], category: 'domain' },
  { term: 'PLG', aliases: ['product-led growth'], category: 'domain' },
  { term: 'A/B Testing', aliases: ['experimentation'], category: 'domain' },
  { term: 'Funnel Analytics', aliases: ['activation', 'retention'], category: 'domain' },
  { term: 'Net Revenue Retention', aliases: ['nrr'], category: 'domain' },
  { term: 'Product Roadmap', aliases: ['roadmap'], category: 'domain' },
  { term: 'User Research', aliases: ['customer discovery'], category: 'domain' },
  { term: 'PRDs', aliases: ['prd'], category: 'domain' },
  { term: 'Agile', aliases: ['scrum'], category: 'domain' },
  { term: 'Pricing & Packaging', aliases: ['monetization'], category: 'domain' },
  { term: 'AI-assisted workflows', aliases: ['ai workflows', 'llm'], category: 'domain' },
  { term: 'Real-time streaming', aliases: ['real-time'], category: 'domain' },

  // Soft Skills & Leadership
  { term: 'Cross-functional communication', aliases: ['cross-functional', 'cross functional'], category: 'soft' },
  { term: 'Technical Mentorship', aliases: ['mentorship', 'mentored', 'mentor'], category: 'soft' },
  { term: 'Stakeholder Management', aliases: ['stakeholders'], category: 'soft' },
  { term: 'Data-driven', category: 'soft' },
  { term: 'Go-To-Market', aliases: ['gtm'], category: 'soft' },

  // High-Impact Action Verbs
  { term: 'Architect', aliases: ['architected', 'architecting'], category: 'action' },
  { term: 'Scale', aliases: ['scaled', 'scaling'], category: 'action' },
  { term: 'Optimize', aliases: ['optimizing', 'optimized'], category: 'action' },
  { term: 'Prioritize', aliases: ['prioritizing', 'prioritized'], category: 'action' },
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'you', 'will', 'are', 'our', 'that', 'this', 'from',
  'have', 'has', 'been', 'were', 'your', 'about', 'role', 'team', 'teams', 'work',
  'working', 'years', 'year', 'experience', 'strong', 'proven', 'track', 'record',
  'required', 'preferred', 'qualifications', 'plus', 'ability', 'skills', 'deep',
  'expertise', 'familiarity', 'background', 'seeking', 'looking', 'build', 'building',
  'using', 'such', 'into', 'across', 'closely', 'own', 'ship', 'shipping', 'excellent',
]);

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countOccurrences(haystack: string, needle: string): number {
  const escaped = escapeRegex(needle.toLowerCase());
  const pattern = new RegExp(`(?:^|[^a-z0-9+#.])${escaped}(?=$|[^a-z0-9+#.])`, 'gi');
  const matches = haystack.match(pattern);
  return matches ? matches.length : 0;
}

function detectJobTitle(jd: string): string {
  const lines = jd
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return 'Target Role';
  const first = lines[0].replace(/^(job title|role|position)\s*:\s*/i, '');
  return first.length > 68 ? first.slice(0, 65) + '...' : first;
}

function extractContextSnippet(jd: string, terms: string[]): string {
  const lines = jd
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 10);

  for (const line of lines) {
    const lower = line.toLowerCase();
    for (const t of terms) {
      if (countOccurrences(lower, t) > 0) {
        return line.length > 140 ? line.slice(0, 137) + '...' : line;
      }
    }
  }
  return '';
}

function detectImportance(jd: string, terms: string[]): KeywordImportance {
  const lines = jd.split(/\r?\n/);
  let currentSection: KeywordImportance = 'required';
  let bestImportance: KeywordImportance | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim().toLowerCase();
    if (!line) continue;

    if (
      /^(preferred|nice to have|bonus|good to have|optional|plus)/i.test(line) ||
      line.includes('preferred qualifications') ||
      line.includes('nice-to-have')
    ) {
      currentSection = 'preferred';
    } else if (
      /^(required|must have|minimum|core|basic qualifications|what you bring)/i.test(line)
    ) {
      currentSection = 'required';
    }

    for (const t of terms) {
      if (countOccurrences(line, t) > 0) {
        if (currentSection === 'required') return 'required';
        bestImportance = currentSection;
      }
    }
  }

  return bestImportance ?? 'required';
}

function getResumeSearchCorpus(resume: ResumeData) {
  const sections: { label: string; text: string }[] = [
    { label: 'Headline', text: resume.headline },
    { label: 'Summary', text: resume.summary },
    ...resume.skills.map((g) => ({
      label: `Skills (${g.category})`,
      text: `${g.category}: ${g.items.join(', ')}`,
    })),
    ...resume.experience.map((exp) => ({
      label: `${exp.role} @ ${exp.company}`,
      text: `${exp.role} ${exp.company} ${exp.bullets.map((b) => b.text).join(' ')}`,
    })),
    ...resume.projects.map((p) => ({
      label: `Project: ${p.name}`,
      text: `${p.name} ${p.description}`,
    })),
  ];

  const fullText = sections.map((s) => s.text).join('\n');
  return { sections, fullText };
}

function extractDynamicKeywords(jd: string, alreadyCaptured: Set<string>): TaxonomyEntry[] {
  const dynamic: TaxonomyEntry[] = [];
  // Match multi-word Title Case / Acronym phrases or slash/hyphenated technical terms
  const candidates = jd.match(/\b([A-Z][a-zA-Z0-9+#.-]{2,}(?:\s+[A-Z0-9][a-zA-Z0-9+#.-]{1,}){0,2})\b/g) || [];
  const counts = new Map<string, number>();

  for (const raw of candidates) {
    const clean = raw.trim().replace(/[.,;:!?)]+$/, '');
    const lower = clean.toLowerCase();
    if (clean.length < 3 || STOP_WORDS.has(lower) || alreadyCaptured.has(lower)) continue;
    // Skip generic sentence starters if single word and not acronym
    if (!clean.includes(' ') && clean === clean[0].toUpperCase() + clean.slice(1).toLowerCase()) {
      // Single capitalized word — only keep if it's repeated 2+ times or looks like tech/acronym
      counts.set(clean, (counts.get(clean) || 0) + 1);
    } else {
      counts.set(clean, (counts.get(clean) || 0) + 2);
    }
  }

  for (const [term, score] of counts.entries()) {
    const lower = term.toLowerCase();
    if (score < 2 || alreadyCaptured.has(lower)) continue;
    if (/^(About|Required|Preferred|Qualifications|Senior|Staff|Lead|Principal|Manager|Engineer)$/i.test(term)) {
      continue;
    }
    alreadyCaptured.add(lower);
    dynamic.push({ term, category: 'domain' });
    if (dynamic.length >= 6) break;
  }

  return dynamic;
}

function pickBestSkillGroup(resume: ResumeData, keyword: string, category: KeywordCategory) {
  const lowerKw = keyword.toLowerCase();
  const groupKeywords: Record<string, string[]> = {
    frontend: ['react', 'next.js', 'tailwind', 'css', 'html', 'typescript', 'javascript', 'micro-frontends', 'core web vitals', 'figma'],
    backend: ['node.js', 'graphql', 'redis', 'postgresql', 'mongodb', 'sql', 'rest', 'python', 'go', 'java', 'websockets', 'microservices'],
    cloud: ['aws', 'gcp', 'azure', 'docker', 'kubernetes', 'terraform', 'ci/cd', 'github actions', 'datadog', 'opentelemetry', 'playwright', 'jest', 'observability', 'soc 2', 'rbac'],
    analytics: ['amplitude', 'mixpanel', 'sql', 'a/b testing', 'funnel analytics', 'net revenue retention', 'data-driven', 'stripe'],
    product: ['product roadmap', 'plg', 'b2b saas', 'user research', 'prds', 'agile', 'pricing & packaging', 'go-to-market', 'sso'],
  };

  let targetBucket = '';
  for (const [bucket, list] of Object.entries(groupKeywords)) {
    if (list.some((item) => lowerKw.includes(item) || item.includes(lowerKw))) {
      targetBucket = bucket;
      break;
    }
  }

  for (const group of resume.skills) {
    const catLower = group.category.toLowerCase();
    if (
      (targetBucket === 'frontend' && (catLower.includes('front') || catLower.includes('lang'))) ||
      (targetBucket === 'backend' && (catLower.includes('back') || catLower.includes('data'))) ||
      (targetBucket === 'cloud' && (catLower.includes('cloud') || catLower.includes('tool') || catLower.includes('devops'))) ||
      (targetBucket === 'analytics' && (catLower.includes('analy') || catLower.includes('tool'))) ||
      (targetBucket === 'product' && (catLower.includes('product') || catLower.includes('strat')))
    ) {
      return { id: group.id, category: group.category };
    }
  }

  if (resume.skills.length > 0) {
    const fallback = category === 'tools' ? resume.skills[resume.skills.length - 1] : resume.skills[0];
    return { id: fallback.id, category: fallback.category };
  }

  return { id: 'new-group', category: category === 'tools' ? 'Tools & Infrastructure' : 'Core Skills' };
}

function scoreBulletAffinity(bulletText: string, keyword: string, category: KeywordCategory): number {
  const lower = bulletText.toLowerCase();
  const kwLower = keyword.toLowerCase();
  let score = 0;

  if (category === 'technical') {
    if (/\b(built|designed|architected|developed|api|service|frontend|backend|react|node|sql|database|performance)\b/i.test(lower)) {
      score += 4;
    }
  } else if (category === 'tools') {
    if (/\b(deployed|automated|ci\/cd|aws|cloud|docker|test|jest|monitoring|pipeline|analytics|sql)\b/i.test(lower)) {
      score += 4;
    }
  } else if (category === 'domain') {
    if (/\b(product|roadmap|user|onboarding|growth|security|auth|scale|latency|sprint|workflow)\b/i.test(lower)) {
      score += 4;
    }
  } else if (category === 'soft') {
    if (/\b(mentored|led|partnered|collaborated|cross-functional|team|stakeholder|review)\b/i.test(lower)) {
      score += 5;
    }
  }

  // Prefer bullets that don't already mention the keyword
  if (countOccurrences(lower, kwLower) > 0) return -100;
  // Slightly prefer medium-length bullets so rewrites stay crisp
  if (bulletText.length > 45 && bulletText.length < 160) score += 2;
  return score;
}

function craftBulletRewrite(original: string, keyword: string, category: KeywordCategory): string {
  const trimmed = original.trim().replace(/\.$/, '');

  if (category === 'soft') {
    if (/mentorship/i.test(keyword) && !/mentor/i.test(trimmed)) {
      return `${trimmed}, providing technical mentorship and architectural guidance to peers.`;
    }
    if (/cross-functional/i.test(keyword) && !/cross-functional/i.test(trimmed)) {
      return `${trimmed} through close cross-functional collaboration with Product and Design.`;
    }
    return `${trimmed}, demonstrating strong ${keyword.toLowerCase()} across teams.`;
  }

  if (category === 'tools') {
    if (/ci\/cd|github actions/i.test(keyword)) {
      return `${trimmed}, automating deployments via ${keyword} pipelines to accelerate release velocity.`;
    }
    if (/playwright|jest|automated testing/i.test(keyword)) {
      return `${trimmed}, backed by ${keyword} automated test suites to prevent production regressions.`;
    }
    if (/opentelemetry|datadog|observability/i.test(keyword)) {
      return `${trimmed} with ${keyword} observability, cutting mean-time-to-detection on production issues.`;
    }
    if (/kubernetes|docker|terraform/i.test(keyword)) {
      return `${trimmed} using ${keyword} for reproducible, zero-downtime infrastructure scaling.`;
    }
    return `${trimmed}, leveraging ${keyword} to streamline workflows and improve reliability.`;
  }

  if (category === 'technical') {
    if (/graphql|redis|websockets/i.test(keyword)) {
      return `${trimmed}, integrating ${keyword} to boost real-time responsiveness and throughput.`;
    }
    if (/core web vitals|web performance/i.test(keyword)) {
      return `${trimmed}, measurably improving ${keyword} and overall frontend responsiveness.`;
    }
    if (/next\.js|tailwind/i.test(keyword)) {
      return `${trimmed} using ${keyword} for fast, maintainable UI delivery.`;
    }
    return `${trimmed} utilizing ${keyword} in production.`;
  }

  // Domain
  if (/a\/b testing|experimentation/i.test(keyword)) {
    return `${trimmed}, validating impact through structured ${keyword} and cohort analysis.`;
  }
  if (/soc 2|rbac|sso/i.test(keyword)) {
    return `${trimmed} while enforcing ${keyword} compliance and enterprise-grade access controls.`;
  }
  if (/net revenue retention|plg|funnel analytics/i.test(keyword)) {
    return `${trimmed}, directly driving ${keyword} improvements across self-serve cohorts.`;
  }
  return `${trimmed}, aligning execution with ${keyword} best practices.`;
}

export function analyzeResumeAgainstJD(
  resume: ResumeData,
  jobDescription: string,
  previousStatuses: Map<string, 'pending' | 'accepted' | 'rejected'> = new Map(),
  excludedSkills: string[] = []
): AnalysisResult {
  const excludedSet = new Set(excludedSkills.map((s) => s.toLowerCase()));
  const jobTitle = detectJobTitle(jobDescription);
  const { sections, fullText: resumeText } = getResumeSearchCorpus(resume);

  const capturedLower = new Set<string>();
  const candidates: TaxonomyEntry[] = [];

  for (const entry of TAXONOMY) {
    const termsToCheck = [entry.term, ...(entry.aliases || [])];
    const totalFreq = termsToCheck.reduce(
      (sum, t) => sum + countOccurrences(jobDescription, t),
      0
    );
    if (totalFreq > 0) {
      candidates.push(entry);
      termsToCheck.forEach((t) => capturedLower.add(t.toLowerCase()));
    }
  }

  // Add dynamic domain keywords for any industry
  const dynamicEntries = extractDynamicKeywords(jobDescription, capturedLower);
  candidates.push(...dynamicEntries);

  const keywords: ExtractedKeyword[] = candidates.map((entry) => {
    const termsToCheck = [entry.term, ...(entry.aliases || [])];
    const frequency = termsToCheck.reduce(
      (sum, t) => sum + countOccurrences(jobDescription, t),
      0
    );
    const importance = detectImportance(jobDescription, termsToCheck);
    const contextSnippet = extractContextSnippet(jobDescription, termsToCheck);

    let resumeCount = 0;
    const matchedLocations: string[] = [];
    for (const sec of sections) {
      const c = termsToCheck.reduce((s, t) => s + countOccurrences(sec.text, t), 0);
      if (c > 0) {
        resumeCount += c;
        matchedLocations.push(sec.label);
      }
    }

    return {
      id: `kw-${entry.term.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      term: entry.term,
      category: entry.category,
      importance,
      frequency: Math.max(1, frequency),
      presentInResume: resumeCount > 0,
      resumeCount,
      matchedLocations,
      contextSnippet,
    };
  });

  // Sort keywords: missing required first, then missing preferred, then matched
  const impWeight = { required: 3, preferred: 2, bonus: 1 };
  keywords.sort((a, b) => {
    if (a.presentInResume !== b.presentInResume) return a.presentInResume ? 1 : -1;
    if (impWeight[a.importance] !== impWeight[b.importance]) {
      return impWeight[b.importance] - impWeight[a.importance];
    }
    return b.frequency - a.frequency;
  });

  // Calculate weighted ATS score
  let totalWeight = 0;
  let matchedWeight = 0;
  for (const kw of keywords) {
    const w = impWeight[kw.importance] * (kw.frequency > 1 ? 1.25 : 1);
    totalWeight += w;
    if (kw.presentInResume) matchedWeight += w;
  }

  const atsScore = totalWeight === 0 ? 0 : Math.round((matchedWeight / totalWeight) * 100);
  const matchedCount = keywords.filter((k) => k.presentInResume).length;
  const missingCount = keywords.length - matchedCount;

  const overusedKeywords = keywords
    .filter((k) => k.resumeCount >= 5)
    .map((k) => ({ term: k.term, count: k.resumeCount }));

  const categoryLabels: Record<KeywordCategory, string> = {
    technical: 'Technical & Core',
    tools: 'Tools & Cloud',
    domain: 'Domain & Product',
    soft: 'Leadership & Soft',
    action: 'Action Verbs',
  };

  const categoryScores: CategoryScore[] = (Object.keys(categoryLabels) as KeywordCategory[])
    .map((cat) => {
      const items = keywords.filter((k) => k.category === cat);
      const matched = items.filter((k) => k.presentInResume).length;
      return {
        category: cat,
        label: categoryLabels[cat],
        matched,
        total: items.length,
        percent: items.length === 0 ? 100 : Math.round((matched / items.length) * 100),
      };
    })
    .filter((c) => c.total > 0);

  // Build actionable Accept / Reject suggestions for missing keywords (skip excluded skills)
  const suggestions: TailorSuggestion[] = [];
  const missingKeywords = keywords.filter(
    (k) => !k.presentInResume && k.category !== 'action' && !excludedSet.has(k.term.toLowerCase())
  );

  // 1. Summary enhancement if top missing required keywords exist and summary doesn't mention target role
  const topMissing = missingKeywords.slice(0, 3).map((k) => k.term);
  if (topMissing.length > 0 && resume.summary.trim().length > 0) {
    const summaryId = 'sug-summary-tailor';
    const cleanRole = jobTitle.split('—')[0].split('-')[0].trim();
    const baseSummary = resume.summary.trim().replace(/\.$/, '');
    const tailoredSummary = `${baseSummary}, with hands-on focus on ${topMissing.join(', ')} aligned to ${cleanRole} initiatives.`;
    if (resume.summary !== tailoredSummary) {
      suggestions.push({
        id: summaryId,
        type: 'enhance_summary',
        keyword: topMissing[0],
        category: 'domain',
        importance: 'required',
        impactScore: Math.min(8, topMissing.length * 3),
        reason: `Aligns your opening summary with the "${cleanRole}" role and surfaces ${topMissing.join(', ')} above the fold.`,
        contextSnippet: missingKeywords[0]?.contextSnippet || '',
        targetLabel: 'Professional Summary',
        beforeText: resume.summary,
        afterText: tailoredSummary,
        status: previousStatuses.get(summaryId) || 'pending',
      });
    }
  }

  // Track which bullets already have a suggestion so we distribute rewrites cleanly
  const usedBulletIds = new Set<string>();

  for (const kw of missingKeywords) {
    const impact = kw.importance === 'required' ? 5 : 3;

    // For technical & tools, offer a Skills addition
    if (kw.category === 'technical' || kw.category === 'tools' || kw.category === 'domain') {
      const skillSugId = `sug-skill-${kw.id}`;
      const group = pickBestSkillGroup(resume, kw.term, kw.category);
      suggestions.push({
        id: skillSugId,
        type: 'add_skill',
        keyword: kw.term,
        category: kw.category,
        importance: kw.importance,
        impactScore: impact,
        reason: `Missing ${kw.importance} keyword mentioned ${kw.frequency}x in the job description.`,
        contextSnippet: kw.contextSnippet,
        targetLabel: `Skills → ${group.category}`,
        targetSkillGroupId: group.id,
        targetSkillCategory: group.category,
        afterText: kw.term,
        status: previousStatuses.get(skillSugId) || 'pending',
      });
    }

    // Also offer a contextual bullet rewrite for high-value keywords if an unused bullet fits
    if (resume.experience.length > 0 && (kw.importance === 'required' || kw.category === 'soft' || kw.category === 'domain')) {
      let bestBullet: { expId: string; expLabel: string; bulletId: string; text: string; score: number } | null = null;

      for (const exp of resume.experience) {
        for (const b of exp.bullets) {
          if (usedBulletIds.has(b.id)) continue;
          const s = scoreBulletAffinity(b.text, kw.term, kw.category);
          if (!bestBullet || s > bestBullet.score) {
            bestBullet = {
              expId: exp.id,
              expLabel: `${exp.role} @ ${exp.company}`,
              bulletId: b.id,
              text: b.text,
              score: s,
            };
          }
        }
      }

      if (bestBullet && bestBullet.score > 0) {
        usedBulletIds.add(bestBullet.bulletId);
        const bulletSugId = `sug-bullet-${kw.id}-${bestBullet.bulletId}`;
        suggestions.push({
          id: bulletSugId,
          type: 'rewrite_bullet',
          keyword: kw.term,
          category: kw.category,
          importance: kw.importance,
          impactScore: impact + 2,
          reason: `Weaves "${kw.term}" into an existing achievement so ATS and recruiters see proof in context.`,
          contextSnippet: kw.contextSnippet,
          targetLabel: bestBullet.expLabel,
          targetExperienceId: bestBullet.expId,
          targetBulletId: bestBullet.bulletId,
          beforeText: bestBullet.text,
          afterText: craftBulletRewrite(bestBullet.text, kw.term, kw.category),
          status: previousStatuses.get(bulletSugId) || 'pending',
        });
      }
    }
  }

  // Also include previously accepted/rejected suggestions if they were resolved in this session?
  // Note: once accepted, the keyword becomes `presentInResume: true`, so we keep pending ones here
  // and let App.tsx maintain the resolved history cleanly.
  const potentialScore = Math.min(
    100,
    atsScore + suggestions.reduce((sum, s) => sum + (s.status === 'pending' ? s.impactScore : 0), 0)
  );

  // Check if resumeText is empty
  if (!resumeText.trim()) {
    return {
      jobTitle,
      atsScore: 0,
      potentialScore: Math.min(100, missingKeywords.length * 5),
      totalKeywords: keywords.length,
      matchedCount: 0,
      missingCount: keywords.length,
      overusedKeywords: [],
      categoryScores,
      keywords,
      suggestions,
    };
  }

  return {
    jobTitle,
    atsScore,
    potentialScore,
    totalKeywords: keywords.length,
    matchedCount,
    missingCount,
    overusedKeywords,
    categoryScores,
    keywords,
    suggestions,
  };
}

export function detectWeakBullets(resume: ResumeData): WeakBullet[] {
  const weak: WeakBullet[] = [];
  const metricRegex = /(\d+%|\$\d+|\d+x|\d+\+|\b\d{2,}\b|\b(reduced|increased|improved|cut|grew|saved|lifted|accelerated)\b[^.]*\d)/i;

  for (const exp of resume.experience) {
    for (const b of exp.bullets) {
      if (!metricRegex.test(b.text) && b.text.trim().length > 20) {
        const clean = b.text.trim().replace(/\.$/, '');
        weak.push({
          experienceId: exp.id,
          bulletId: b.id,
          roleLabel: `${exp.role} @ ${exp.company}`,
          originalText: b.text,
          suggestedTemplate: `${clean}, resulting in [X%] improvement across [N] users/requests.`,
        });
      }
    }
  }
  return weak;
}

export function rankMasterBullets(
  masterBullets: MasterBullet[],
  jobDescription: string
): Array<MasterBullet & { matchCount: number; matchedTerms: string[] }> {
  const jdLower = jobDescription.toLowerCase();
  return masterBullets
    .map((mb) => {
      const words = Array.from(
        new Set(
          mb.text
            .toLowerCase()
            .split(/[^a-z0-9+#.]+/)
            .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
        )
      );
      const matchedTerms = words.filter((w) => countOccurrences(jdLower, w) > 0);
      return {
        ...mb,
        matchCount: matchedTerms.length,
        matchedTerms: matchedTerms.slice(0, 5),
      };
    })
    .sort((a, b) => b.matchCount - a.matchCount);
}
