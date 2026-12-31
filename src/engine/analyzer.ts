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
  { term: 'TypeScript', aliases: [], category: 'technical' },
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
  { term: 'SLOs', aliases: ['slo', 'sli', 'service level objectives'], category: 'domain' },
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
  { term: 'Funnel Analytics', aliases: ['funnel analysis', 'conversion funnel'], category: 'domain' },
  { term: 'Net Revenue Retention', aliases: ['nrr'], category: 'domain' },
  { term: 'Product Roadmap', aliases: ['roadmap'], category: 'domain' },
  { term: 'User Research', aliases: ['customer discovery'], category: 'domain' },
  { term: 'PRDs', aliases: ['prd'], category: 'domain' },
  { term: 'Agile', aliases: ['scrum'], category: 'domain' },
  { term: 'Pricing & Packaging', aliases: ['monetization'], category: 'domain' },
  { term: 'AI-assisted workflows', aliases: ['ai workflows', 'llm'], category: 'domain' },
  { term: 'Real-time streaming', aliases: ['streaming data', 'real-time data'], category: 'domain' },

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

  // Other careers
  { term: 'Registered Nurse', aliases: ['rn'], category: 'domain' },
  { term: 'Patient Care', aliases: ['patient-centered care', 'direct patient care'], category: 'domain' },
  { term: 'Medication Administration', aliases: ['administering medications', 'administer medications'], category: 'domain' },
  { term: 'Electronic Health Records', aliases: ['ehr', 'emr', 'electronic medical records', 'epic systems'], category: 'domain' },
  { term: 'Triage', category: 'domain' },
  { term: 'Care Coordination', aliases: ['care planning', 'care plans', 'care plan'], category: 'domain' },
  { term: 'Case Management', category: 'domain' },
  { term: 'Patient Education', category: 'domain' },
  { term: 'BLS', aliases: ['basic life support'], category: 'domain' },
  { term: 'ACLS', category: 'domain' },
  { term: 'CPR', category: 'domain' },
  { term: 'HIPAA', category: 'domain' },
  { term: 'Infection Control', aliases: ['infection prevention'], category: 'domain' },
  { term: 'Telehealth', aliases: ['telemedicine'], category: 'domain' },
  { term: 'Clinical Documentation', aliases: ['charting'], category: 'domain' },
  { term: 'Mental Health', aliases: ['behavioral health'], category: 'domain' },
  { term: 'Medical Terminology', category: 'domain' },
  { term: 'Medical Billing', aliases: ['medical coding', 'icd-10'], category: 'domain' },
  { term: 'Bookkeeping', category: 'domain' },
  { term: 'Accounts Payable', aliases: ['a/p'], category: 'domain' },
  { term: 'Accounts Receivable', aliases: ['a/r'], category: 'domain' },
  { term: 'Bank Reconciliation', aliases: ['reconciliations', 'account reconciliation'], category: 'domain' },
  { term: 'Month-end Close', aliases: ['month end close', 'month-end'], category: 'domain' },
  { term: 'Financial Reporting', aliases: ['financial statements'], category: 'domain' },
  { term: 'Financial Modeling', aliases: ['financial modelling'], category: 'domain' },
  { term: 'Budgeting', aliases: ['budgets'], category: 'domain' },
  { term: 'Forecasting', aliases: ['forecasts'], category: 'domain' },
  { term: 'Auditing', aliases: ['internal audit', 'audits'], category: 'domain' },
  { term: 'GAAP', aliases: ['us gaap'], category: 'domain' },
  { term: 'IFRS', category: 'domain' },
  { term: 'Tax Compliance', aliases: ['tax returns', 'tax preparation'], category: 'domain' },
  { term: 'Payroll', category: 'domain' },
  { term: 'Risk Management', category: 'domain' },
  { term: 'Regulatory Compliance', category: 'domain' },
  { term: 'KYC', aliases: ['aml', 'anti-money laundering'], category: 'domain' },
  { term: 'Underwriting', category: 'domain' },
  { term: 'SEO', aliases: ['search engine optimization'], category: 'domain' },
  { term: 'SEM', aliases: ['ppc', 'paid search'], category: 'domain' },
  { term: 'Content Marketing', aliases: ['content strategy'], category: 'domain' },
  { term: 'Copywriting', category: 'domain' },
  { term: 'Email Marketing', category: 'domain' },
  { term: 'Social Media Management', aliases: ['social media'], category: 'domain' },
  { term: 'Brand Strategy', aliases: ['brand management'], category: 'domain' },
  { term: 'Paid Media', aliases: ['paid social'], category: 'domain' },
  { term: 'Lead Generation', aliases: ['demand generation', 'lead gen'], category: 'domain' },
  { term: 'Marketing Automation', category: 'domain' },
  { term: 'Event Planning', aliases: ['event management'], category: 'domain' },
  { term: 'Public Relations', aliases: ['media relations'], category: 'domain' },
  { term: 'Market Research', category: 'domain' },
  { term: 'Account Management', category: 'domain' },
  { term: 'Business Development', category: 'domain' },
  { term: 'Cold Calling', aliases: ['cold outreach', 'prospecting'], category: 'domain' },
  { term: 'Sales Pipeline', aliases: ['pipeline management'], category: 'domain' },
  { term: 'Contract Negotiation', aliases: ['negotiation'], category: 'domain' },
  { term: 'Customer Service', aliases: ['customer support'], category: 'domain' },
  { term: 'Customer Success', category: 'domain' },
  { term: 'Conflict Resolution', aliases: ['de-escalation'], category: 'domain' },
  { term: 'Recruiting', aliases: ['talent acquisition', 'sourcing candidates'], category: 'domain' },
  { term: 'Employee Relations', category: 'domain' },
  { term: 'Performance Management', category: 'domain' },
  { term: 'Benefits Administration', category: 'domain' },
  { term: 'Labor Law', aliases: ['employment law'], category: 'domain' },
  { term: 'Project Management', category: 'domain' },
  { term: 'Program Management', category: 'domain' },
  { term: 'Change Management', category: 'domain' },
  { term: 'Process Improvement', aliases: ['continuous improvement'], category: 'domain' },
  { term: 'Lean Six Sigma', aliases: ['six sigma'], category: 'domain' },
  { term: 'Quality Assurance', aliases: ['quality control'], category: 'domain' },
  { term: 'Supply Chain', aliases: ['supply chain management'], category: 'domain' },
  { term: 'Procurement', aliases: ['purchasing'], category: 'domain' },
  { term: 'Inventory Management', aliases: ['inventory control'], category: 'domain' },
  { term: 'Logistics', category: 'domain' },
  { term: 'Vendor Management', category: 'domain' },
  { term: 'Health and Safety', aliases: ['osha', 'workplace safety'], category: 'domain' },
  { term: 'Preventive Maintenance', category: 'domain' },
  { term: 'Blueprint Reading', aliases: ['reading blueprints'], category: 'domain' },
  { term: 'Curriculum Development', aliases: ['curriculum design'], category: 'domain' },
  { term: 'Lesson Planning', aliases: ['lesson plans'], category: 'domain' },
  { term: 'Classroom Management', category: 'domain' },
  { term: 'Instructional Design', category: 'domain' },
  { term: 'Special Education', category: 'domain' },
  { term: 'Student Assessment', category: 'domain' },
  { term: 'Legal Research', category: 'domain' },
  { term: 'Contract Drafting', aliases: ['drafting contracts'], category: 'domain' },
  { term: 'Litigation', category: 'domain' },
  { term: 'Calendar Management', aliases: ['scheduling'], category: 'domain' },
  { term: 'Data Entry', category: 'domain' },
  { term: 'Travel Arrangements', aliases: ['travel coordination'], category: 'domain' },
  { term: 'Technical Writing', aliases: ['technical documentation'], category: 'domain' },
  { term: 'Data Analysis', aliases: ['data analytics'], category: 'domain' },
  { term: 'Data Visualization', aliases: ['data visualisation'], category: 'domain' },
  { term: 'Machine Learning', category: 'domain' },
  { term: 'User Experience', aliases: ['ux design', 'ux', 'ui/ux'], category: 'domain' },
  { term: 'Wireframing', aliases: ['wireframes', 'prototyping'], category: 'domain' },
  { term: 'Typography', category: 'domain' },
  { term: 'Food Safety', aliases: ['servsafe'], category: 'domain' },
  { term: 'Security Clearance', category: 'domain' },
  { term: 'Excel', aliases: ['microsoft excel', 'ms excel'], category: 'tools' },
  { term: 'Google Sheets', category: 'tools' },
  { term: 'PowerPoint', category: 'tools' },
  { term: 'Microsoft Office', aliases: ['ms office', 'office 365', 'microsoft 365'], category: 'tools' },
  { term: 'Google Workspace', aliases: ['g suite'], category: 'tools' },
  { term: 'Salesforce', category: 'tools' },
  { term: 'HubSpot', category: 'tools' },
  { term: 'Zendesk', category: 'tools' },
  { term: 'Intercom', category: 'tools' },
  { term: 'QuickBooks', category: 'tools' },
  { term: 'Xero', category: 'tools' },
  { term: 'NetSuite', category: 'tools' },
  { term: 'SAP', category: 'tools' },
  { term: 'Workday', category: 'tools' },
  { term: 'Google Analytics', aliases: ['ga4'], category: 'tools' },
  { term: 'Google Ads', category: 'tools' },
  { term: 'Meta Ads', aliases: ['facebook ads'], category: 'tools' },
  { term: 'Mailchimp', category: 'tools' },
  { term: 'Marketo', category: 'tools' },
  { term: 'WordPress', category: 'tools' },
  { term: 'Shopify', category: 'tools' },
  { term: 'Tableau', category: 'tools' },
  { term: 'Power BI', aliases: ['powerbi'], category: 'tools' },
  { term: 'Looker', category: 'tools' },
  { term: 'Notion', category: 'tools' },
  { term: 'Asana', category: 'tools' },
  { term: 'Trello', category: 'tools' },
  { term: 'Photoshop', category: 'tools' },
  { term: 'Illustrator', category: 'tools' },
  { term: 'InDesign', category: 'tools' },
  { term: 'Premiere Pro', category: 'tools' },
  { term: 'Canva', category: 'tools' },
  { term: 'AutoCAD', category: 'tools' },
  { term: 'SolidWorks', category: 'tools' },
  { term: 'Revit', category: 'tools' },
  { term: 'Databricks', category: 'tools' },
  { term: 'C++', category: 'technical' },
  { term: 'PHP', category: 'technical' },
  { term: 'Laravel', category: 'technical' },
  { term: 'Ruby on Rails', aliases: ['rails'], category: 'technical' },
  { term: 'Ruby', category: 'technical' },
  { term: 'Django', category: 'technical' },
  { term: 'Angular', category: 'technical' },
  { term: 'Vue.js', aliases: ['vue', 'vuejs'], category: 'technical' },
  { term: 'Svelte', category: 'technical' },
  { term: 'Swift', category: 'technical' },
  { term: 'Kotlin', category: 'technical' },
  { term: 'Flutter', category: 'technical' },
  { term: 'React Native', category: 'technical' },
  { term: 'Spring Boot', category: 'technical' },
  { term: 'Scala', category: 'technical' },
  { term: 'pandas', category: 'technical' },
  { term: 'TensorFlow', category: 'technical' },
  { term: 'Elasticsearch', category: 'technical' },
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'you', 'will', 'are', 'our', 'that', 'this', 'from',
  'have', 'has', 'been', 'were', 'your', 'about', 'role', 'team', 'teams', 'work',
  'working', 'years', 'year', 'experience', 'strong', 'proven', 'track', 'record',
  'required', 'preferred', 'qualifications', 'plus', 'ability', 'skills', 'deep',
  'expertise', 'familiarity', 'background', 'seeking', 'looking', 'build', 'building',
  'using', 'such', 'into', 'across', 'closely', 'own', 'ship', 'shipping', 'excellent',
]);

const TITLE_WORDS = new Set([
  'senior', 'junior', 'staff', 'lead', 'principal', 'head', 'director', 'manager', 'engineer',
  'developer', 'designer', 'analyst', 'architect', 'specialist', 'coordinator', 'responsibilities',
  'requirements', 'nice', 'must', 'what', 'who', 'why', 'how', 'original', 'job', 'link', 'apply',
  'company', 'benefits', 'location', 'remote', 'full', 'stack', 'part', 'time',
]);

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countOccurrences(haystack: string, needle: string): number {
  // "Go" is also an everyday verb, so only the capitalised, unhyphenated word counts.
  const pattern =
    needle === 'Go'
      ? /(?<![\w+#.-])Go(?![\w+#-]|\.\w)/g
      : // A full stop ends a term ("...and Redis.") unless it continues into another word ("node.js").
        new RegExp(`(?<![a-z0-9+#.])${escapeRegex(needle)}(?![a-z0-9+#]|\\.[a-z0-9])`, 'gi');
  const matches = haystack.match(pattern);
  return matches ? matches.length : 0;
}

/** Splits "Role — Company" without breaking hyphenated words such as "Full-Stack". */
export function splitJobTitle(jobTitle: string): { role: string; company: string } {
  // Our own listings use an em dash, and the role itself may contain " - ".
  const dash = jobTitle.lastIndexOf(' — ');
  if (dash > 0) {
    return { role: jobTitle.slice(0, dash).trim(), company: jobTitle.slice(dash + 3).trim() };
  }
  const [role = '', company = ''] = jobTitle.split(/\s+[–|-]\s+/);
  return { role: role.trim(), company: company.trim() };
}

function detectJobTitle(jd: string): string {
  const lines = jd
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(original job link:|https?:\/\/)/i.test(l));
  if (lines.length === 0) return 'Target Role';
  const first = lines[0].replace(/^(job title|role|position)\s*:\s*/i, '');
  return first.length > 140 ? first.slice(0, 137) + '...' : first;
}

function extractContextSnippet(jd: string, terms: string[]): string {
  const lines = jd
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 10);

  for (const line of lines) {
    for (const t of terms) {
      if (countOccurrences(line, t) > 0) {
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
    const original = rawLine.trim();
    const line = original.toLowerCase();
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
      if (countOccurrences(original, t) > 0) {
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

/** Headings whose sections describe the employer or the package, not the skills wanted. */
const OFF_TOPIC_HEADING =
  /^(about (us|the company|our company)|who we are|our (story|values|mission|culture|benefits)|company (overview|description)|(what we offer|perks|benefits|compensation|salary|pay|total rewards)\b|equal opportunity|eeo|diversity|privacy|important notice|recruitment (scams?|fraud)|how to apply|disclaimer|our commitment)/i;
const ON_TOPIC_HEADING =
  /^(about (the|this) (role|job|position)|(key |core |main |your )?(responsibilities|requirements|qualifications|skills|duties)|what you|who you are|you (have|will|are)|must have|required|preferred|nice to have|minimum|basic|experience|the role|role|job (description|summary)|day to day)/i;

function skillLines(jd: string): string[] {
  let skip = false;
  return jd
    .split(/\r?\n/)
    .slice(1) // The first line is the job title.
    .filter((raw) => {
      const line = raw.replace(/^[\s\-•*#]+/, '').trim();
      if (line.length < 60) {
        if (ON_TOPIC_HEADING.test(line)) skip = false;
        else if (OFF_TOPIC_HEADING.test(line)) skip = true;
      }
      return !skip && line && !/equal opportunity|regardless of race|accommodation|base (pay|salary)/i.test(line);
    });
}

const PLACE_WORDS = (() => {
  const words = new Set(
    'europe european asia africa african america american americas emea apac latam usa uk eu british english spanish french german states kingdom city york francisco california texas london berlin remote hybrid'.split(' ')
  );
  const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
  for (let a = 65; a <= 90; a++) {
    for (let b = 65; b <= 90; b++) {
      names.of(String.fromCharCode(a, b))?.toLowerCase().split(/[\s-]+/).forEach((w) => w.length > 3 && words.add(w));
    }
  }
  return words;
})();

const NOT_SKILLS = new Set(
  'usd eur gbp cad aud pto eeo eoe hr ceo cto cfo coo vp est pst cst utc gmt am pm faq id url llc inc ltd plc asap tbd overview summary purpose description vacation vision dental medical insurance paid holiday bonus equity stock monday friday january february march april may june july august september october november december people organization employees candidates applicants fortune series to not no any all if in on is it as we our services service engineers engineering assist assessment evaluation pod teams marketing finance education retail delivery release high investigation silicon valley combinator wfh pin office word business administration computer science al ak az ar ca co ct de fl ga hi ia id il in ks ky la ma md me mi mn mo ms mt nc nd ne nh nj nm nv ny oh ok or pa ri sc sd tn tx ut va vt wa wi wv wy dc'.split(' ')
);

/**
 * Finds named tools, certifications and acronyms the list above doesn't know. It only accepts what
 * looks like a name in the middle of a sentence or list, since capitals elsewhere mean little.
 */
function extractDynamicKeywords(jd: string, alreadyCaptured: Set<string>): TaxonomyEntry[] {
  const { role, company } = splitJobTitle(detectJobTitle(jd));
  const ignored = new Set(
    [...alreadyCaptured, role, company].flatMap((t) => t.toLowerCase().split(/[^a-z0-9+#]+/)).filter(Boolean)
  );
  const initials = company.split(/[\s.-]+/).map((w) => w[0]).join('').toLowerCase();
  if (initials.length > 1) ignored.add(initials);
  const counts = new Map<string, number>();

  for (const line of skillLines(jd)) {
    // Mostly-capitalised lines are headings.
    const words = line.trim().split(/\s+/);
    if (words.length > 1 && words.filter((w) => /^[A-Z]/.test(w)).length / words.length > 0.7 && !/[,;/]/.test(line)) continue;
    for (const m of line.matchAll(/(?<![\w@/.])[A-Z][A-Za-z0-9+#]*(?:[.-][A-Za-z0-9+#]+)*(?: [A-Z][A-Za-z0-9+#]*(?:[.-][A-Za-z0-9+#]+)*){0,2}/g)) {
      const term = m[0];
      const parts = term.toLowerCase().split(/[\s.-]+/);
      if (term.length < 2 || parts.some((w) => STOP_WORDS.has(w) || TITLE_WORDS.has(w) || PLACE_WORDS.has(w) || NOT_SKILLS.has(w) || ignored.has(w))) continue;
      const named = /[A-Z].*[A-Z0-9+#]/.test(term.replace(/[ -].*/, '')); // An acronym or mixed case, such as "ICU" or "PyCharm".
      const before = line.slice(0, m.index).trimEnd();
      const startsSentence = !before || /[.!?:•*-]$/.test(before);
      if (startsSentence && !named) continue;
      if (/^(ai\b|u\.)/i.test(term)) continue;
      counts.set(term, (counts.get(term) || 0) + (named || term.includes(' ') || /[,(/]$/.test(before) ? 2 : 1));
    }
  }

  const terms = [...counts].filter(([, score]) => score >= 2).sort((a, b) => b[1] - a[1]).map(([t]) => t);
  const kept: TaxonomyEntry[] = [];
  for (const term of terms) {
    const lower = term.toLowerCase();
    if (alreadyCaptured.has(lower) || kept.some((k) => k.term.toLowerCase().includes(lower) || lower.includes(k.term.toLowerCase()))) continue;
    alreadyCaptured.add(lower);
    kept.push({ term, category: 'domain' });
    if (kept.length >= 6) break;
  }
  return kept;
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
  if (countOccurrences(bulletText, keyword) > 0) return -100;
  // Slightly prefer medium-length bullets so rewrites stay crisp
  if (bulletText.length > 45 && bulletText.length < 160) score += 2;
  return score;
}

/**
 * Adds the keyword as a plain statement. It never invents an outcome: whether the
 * claim is true is for the person accepting the suggestion to decide.
 */
function craftBulletRewrite(original: string, keyword: string, category: KeywordCategory): string {
  const trimmed = original.trim().replace(/\.$/, '');
  if (/mentorship/i.test(keyword)) return `${trimmed}, including technical mentorship of teammates.`;
  if (/cross-functional/i.test(keyword)) return `${trimmed}, in close cross-functional collaboration.`;
  if (category === 'soft') return `${trimmed}, with a focus on ${keyword.toLowerCase()}.`;
  if (category === 'technical' || category === 'tools') return `${trimmed}, using ${keyword}.`;
  return `${trimmed}, covering ${keyword}.`;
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
  const guessed = new Set(dynamicEntries.map((e) => e.term));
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
  const weightOf = (kw: ExtractedKeyword) =>
    // Employers screen for skills far more than for verbs.
    // Terms outside our list are less certain.
    kw.category === 'action' || guessed.has(kw.term) ? 0.5 : impWeight[kw.importance] * (kw.frequency > 1 ? 1.25 : 1);
  /** Points this keyword really adds to the score. */
  const impactOf = (kw: ExtractedKeyword) =>
    Math.max(1, Math.round((weightOf(kw) / totalWeight) * 100));
  for (const kw of keywords) {
    const w = weightOf(kw);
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
    const cleanRole = splitJobTitle(jobTitle).role;
    const baseSummary = resume.summary.trim().replace(/\.$/, '');
    const tailoredSummary = `${baseSummary}. Experience includes ${topMissing.join(', ')}.`;
    if (resume.summary !== tailoredSummary) {
      suggestions.push({
        id: summaryId,
        type: 'enhance_summary',
        keyword: topMissing[0],
        category: 'domain',
        importance: 'required',
        impactScore: missingKeywords.slice(0, 3).reduce((sum, k) => sum + impactOf(k), 0),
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
    const impact = impactOf(kw);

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
          impactScore: impact,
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

  // Several suggestions can target one keyword, so count each keyword once.
  const pendingTerms = new Set(
    suggestions.filter((sug) => sug.status === 'pending').map((sug) => sug.keyword)
  );
  const reachable = missingKeywords
    .filter((k) => pendingTerms.has(k.term))
    .reduce((sum, k) => sum + weightOf(k), matchedWeight);
  const potentialScore = totalWeight === 0 ? 0 : Math.round((reachable / totalWeight) * 100);

  // Check if resumeText is empty
  if (!resumeText.trim()) {
    return {
      jobTitle,
      atsScore: 0,
      potentialScore,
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
      const matchedTerms = words.filter((w) => countOccurrences(jobDescription, w) > 0);
      return {
        ...mb,
        matchCount: matchedTerms.length,
        matchedTerms: matchedTerms.slice(0, 5),
      };
    })
    .sort((a, b) => b.matchCount - a.matchCount);
}
