export type KeywordCategory = 'technical' | 'tools' | 'domain' | 'soft' | 'action';

export type KeywordImportance = 'required' | 'preferred' | 'bonus';

export interface ResumeBullet {
  id: string;
  text: string;
}

export interface ResumeExperience {
  id: string;
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  bullets: ResumeBullet[];
}

export interface ResumeEducation {
  id: string;
  degree: string;
  school: string;
  year: string;
  details?: string;
}

export interface ResumeSkillGroup {
  id: string;
  category: string;
  items: string[];
}

export interface ResumeProject {
  id: string;
  name: string;
  link?: string;
  description: string;
}

export interface ResumeData {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
  summary: string;
  skills: ResumeSkillGroup[];
  experience: ResumeExperience[];
  education: ResumeEducation[];
  projects: ResumeProject[];
}

export interface ExtractedKeyword {
  id: string;
  term: string;
  category: KeywordCategory;
  importance: KeywordImportance;
  frequency: number;
  presentInResume: boolean;
  resumeCount: number;
  matchedLocations: string[];
  contextSnippet: string;
}

export type SuggestionType = 'add_skill' | 'rewrite_bullet' | 'enhance_summary';

export type SuggestionStatus = 'pending' | 'accepted' | 'rejected';

export interface TailorSuggestion {
  id: string;
  type: SuggestionType;
  keyword: string;
  category: KeywordCategory;
  importance: KeywordImportance;
  impactScore: number;
  reason: string;
  contextSnippet: string;
  targetLabel: string;
  targetSkillGroupId?: string;
  targetSkillCategory?: string;
  targetExperienceId?: string;
  targetBulletId?: string;
  beforeText?: string;
  afterText: string;
  status: SuggestionStatus;
}

export interface CategoryScore {
  category: KeywordCategory;
  label: string;
  matched: number;
  total: number;
  percent: number;
}

export interface AnalysisResult {
  jobTitle: string;
  atsScore: number;
  potentialScore: number;
  totalKeywords: number;
  matchedCount: number;
  missingCount: number;
  overusedKeywords: { term: string; count: number }[];
  categoryScores: CategoryScore[];
  keywords: ExtractedKeyword[];
  suggestions: TailorSuggestion[];
}

export type TemplateId = 'modern' | 'classic' | 'executive';

export type ApplicationStatus = 'draft' | 'applied' | 'interviewing' | 'offer' | 'closed';

export interface MasterBullet {
  id: string;
  roleTag: string;
  text: string;
}

export interface WeakBullet {
  experienceId: string;
  bulletId: string;
  roleLabel: string;
  originalText: string;
  suggestedTemplate: string;
}

/** What an employer has offered. Anything left out isn't known yet. */
export interface Offer {
  currency: string;
  per: 'year' | 'month' | 'week' | 'day' | 'hour';
  pay?: number;
  hours?: number;
  /** Percent of basic pay, if paid in full. */
  bonus?: number;
  signing?: number;
  pension?: number;
  holiday?: number;
  /** Days a week at home, 5 meaning all of them. */
  remote?: number;
  visa?: 'paid' | 'part' | 'no' | 'unneeded';
  /** Dates are YYYY-MM-DD. */
  start?: string;
  replyBy?: string;
}

export interface SavedSession {
  id: string;
  name: string;
  company?: string;
  jobUrl?: string;
  status: ApplicationStatus;
  appliedAt?: number;
  /** When it first got this far. Kept after it closes, so progress still counts it. */
  interviewedAt?: number;
  offerAt?: number;
  offer?: Offer;
  /** An interview or reminder date, as YYYY-MM-DD. */
  nextDate?: string;
  /** When the interview starts, as HH:MM in the person's own time zone. */
  nextTime?: string;
  note?: string;
  updatedAt: number;
  /** When the note or date last changed, which doesn't move the card. */
  editedAt?: number;
  jobDescription: string;
  /** Saved for later and not tailored yet, so it opens with the resume in the editor, not the copy below. */
  untailored?: boolean;
  resume: ResumeData;
  template: TemplateId;
  accentColor: string;
}

/** Answers most application forms ask for, kept in this browser. */
export interface ApplicantDetails {
  authorized: '' | 'Yes' | 'No';
  sponsorship: '' | 'Yes' | 'No';
  notice: string;
  salary: string;
  /** Applications the person aims to send each week. */
  weeklyGoal?: number;
  /** Exchange rates they typed in to compare offers, such as "EUR>GBP". */
  rates?: Record<string, number>;
}

/** One application being prepared with the apply assistant. */
export interface Preparation {
  jobId: string;
  /** Missing skills the person confirmed they have. */
  confirmed: string[];
  /** Null until edited, so it keeps following the resume. */
  coverLetter: string | null;
  answers: { question: string; answer: string }[];
  /** Kept per application because the answer depends on the job's country. */
  authorized: ApplicantDetails['authorized'];
  sponsorship: ApplicantDetails['sponsorship'];
}

/** One job's interview practice. Answers are kept only once edited, so the rest follow the resume. */
export interface InterviewPrep {
  key: string;
  answers: Record<string, string>;
  /** Questions the person says they can answer. */
  ready: string[];
  custom: string[];
  /** How recent mock interviews went, newest first. The answers themselves aren't kept. */
  mocks?: { at: number; asked: number; strong: number }[];
  updatedAt: number;
}

export interface AISettings {
  provider: 'groq' | 'openrouter' | 'ollama' | 'gemini' | 'openai';
  apiKey: string;
  model: string;
}
