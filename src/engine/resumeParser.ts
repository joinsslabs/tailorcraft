import type { ResumeData, ResumeEducation, ResumeExperience, ResumeProject, ResumeSkillGroup } from '../types';

const BULLET_PREFIX_RE = /^(?:[•●○◦▪■□►➢➤✓✔‣⁃∙·–—*+>-]|o(?=\s+[A-Z])|\d{1,2}[.)])\s+/;
const unbullet = (line: string) => line.replace(BULLET_PREFIX_RE, '').trim();

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const POINT = `(?:${MONTH}[\\s,]*(?:\\d{4}|['’]\\d{2})|(?:0?[1-9]|1[0-2])\\s?[/.]\\s?(?:19|20)\\d{2}|(?:spring|summer|autumn|fall|winter)\\s+\\d{4}|(?:19|20)\\d{2})`;
const OPEN_END = '(?:till |to )?(?:present|current(?:ly)?|now|date|today|ongoing)';
const RANGE_RE = new RegExp(`(?<![\\w/])(${POINT})\\s*(?:[-–—]+|\\bto\\b|\\buntil\\b|\\btill\\b)\\s*(${POINT}|${OPEN_END})(?![\\w/])`, 'i');
// A lone year is only a date at the edge of a line: "handled 2000 calls" is not one.
const SINGLE_RE = new RegExp(`^\\(?(${POINT})\\)?(?=[\\s:,|–—-]|$)|(?<=[\\s,|(–—-])(${POINT})\\)?$`, 'i');

interface FoundDate {
  start: string;
  end: string;
  /** The line without the date. */
  rest: string;
}

const trimEdges = (s: string) =>
  s
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,:;|•·()–—-]+|[\s,:;|•·(–—-]+$/g, '')
    .trim();

/** "Sept '17" becomes "Sept 2017". */
const fullYear = (point: string) =>
  point.trim().replace(/['’](\d{2})$/, (_, yy) => `${Number(yy) > 50 ? '19' : '20'}${yy}`);

function findDate(line: string): FoundDate | null {
  const range = line.match(RANGE_RE);
  if (range) {
    const end = new RegExp(`^${OPEN_END}$`, 'i').test(range[2]) ? 'Present' : fullYear(range[2]);
    return { start: fullYear(range[1]), end, rest: trimEdges(line.replace(range[0], ' ')) };
  }
  const single = line.match(SINGLE_RE);
  if (single) return { start: fullYear(single[1] || single[2]), end: '', rest: trimEdges(line.replace(single[0], ' ')) };
  return null;
}

type Section =
  | 'header' | 'contact' | 'summary' | 'skills' | 'experience' | 'education' | 'projects'
  | 'languages' | 'awards' | 'interests' | 'references';

/** The word that decides a heading's section. Earlier rows win, so "Education and Certifications" is education. */
const HEADING_KEYS: [Section, RegExp][] = [
  ['contact', /^(contact|contacts|contact (details|information|info)|personal (details|information|data|info)|bio ?data|get in touch)$/],
  ['skills', /\b(skills?|competenc(y|ies)|technologies|tech stack|tools|expertise|proficienc(y|ies)|strengths)$/],
  ['experience', /\b(experience|employment|work history|career history|employment history|internships?|professional background|work)$/],
  ['education', /\b(education|academics?|qualifications?|degrees?|academic background|certifications?|certificates?|licen[cs]es?|training|courses)$/],
  ['projects', /\b(projects?|portfolio|open source)$/],
  ['languages', /\blanguages?$/],
  ['awards', /\b(awards?|honou?rs|achievements|accomplishments|publications)$/],
  ['interests', /\b(interests|hobbies|activities)$/],
  ['references', /\b(references?|referees?)$/],
  ['summary', /\b(summary|profile|objective|overview|bio|about|about me|personal statement|statement)$/],
];
/** Words that may stand before the deciding word. */
const HEADING_WORDS =
  /^(and|of|the|my|&|key|core|main|other|additional|relevant|selected|areas|professional|personal|career|executive|work|working|job|employment|academic|educational|technical|digital|computer|it|soft|hard|transferable|industry|teaching|clinical|nursing|volunteer|volunteering|voluntary|leadership|internship|military|research|field|practical|related|previous|recent|history|training|education|background|licen[cs]es?|certifications?|certificates?|skills?|tools|technologies|experience|languages?|awards?|honou?rs|achievements|interests|hobbies|extracurricular|side|notable|key|summary|profile|about|qualifications?|courses|publications|competenc(y|ies)|expertise|projects?)$/;

function detectHeading(line: string): { section: Section; rest: string } | null {
  if (BULLET_PREFIX_RE.test(line)) return null;
  const colon = line.indexOf(':');
  const label = colon > 0 ? line.slice(0, colon) : line;
  const rest = colon > 0 ? line.slice(colon + 1).trim() : '';
  // Letter-spaced headings, such as "S K I L L S".
  const joined = /^(?:\S\s)+\S$/.test(label.trim()) ? label.replace(/\s/g, '') : label;
  const clean = joined.replace(/[^\p{L}&\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const lower = clean.toLowerCase();
  const words = lower.split(' ');
  if (!clean || words.length > 5) return null;
  const found = HEADING_KEYS.find(([, re]) => re.test(lower))?.[0] ?? (/^(education|skills|experience|summary|profile|training|certifications)\b/.test(lower) && words.every((w) => HEADING_WORDS.test(w)) ? HEADING_KEYS.find(([, re]) => re.test(words[0]))?.[0] : undefined);
  if (!found) return null;
  const plain = words.slice(0, -1).every((w) => HEADING_WORDS.test(w));
  // An unusual heading such as "SALES EXPERIENCE" has to look like a heading.
  const styled = clean === clean.toUpperCase() && words.length <= 4 && !rest;
  if (!plain && !styled) return null;
  // "Tools: Excel" is a labelled line inside a section, but "Skills: Excel" starts one.
  if (rest && !/^((key|core|technical|professional|soft) )*(skills|summary|profile|objective|languages|education|interests|hobbies|references)$/.test(lower)) return null;
  // Headings start with a capital.
  if (!/^\p{Lu}/u.test(clean)) return null;
  return { section: found, rest };
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
const LINK_RE =
  /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/|github\.com\/|behance\.net\/|dribbble\.com\/|medium\.com\/)[^\s,|)•]+|https?:\/\/[^\s,|)•]+/gi;
const PHONE_RE = /(?<![\w/])\(?\+?\(?\d[\d\s().-]{7,18}\d(?![\w/])/;

function findPhone(text: string): string {
  const match = text.replace(RANGE_RE, ' ').match(PHONE_RE)?.[0] ?? '';
  const digits = match.replace(/\D/g, '').length;
  return digits >= 9 && digits <= 15 ? match.trim() : '';
}

const ROLE_RE =
  /\b(manager|assistant|associate|officer|engineer|developer|designer|analyst|consultant|director|head|lead|leader|supervisor|coordinator|co-ordinator|administrator|admin|specialist|technician|nurse|doctor|physician|pharmacist|therapist|midwife|carer|caregiver|teacher|tutor|lecturer|professor|instructor|trainer|coach|accountant|bookkeeper|auditor|clerk|cashier|teller|banker|driver|rider|courier|operative|operator|mechanic|electrician|plumber|welder|carpenter|builder|labou?rer|foreman|chef|cook|waiter|waitress|barista|bartender|server|housekeeper|cleaner|receptionist|secretary|representative|rep|agent|advis[eo]r|executive|president|founder|owner|partner|intern|trainee|apprentice|volunteer|writer|editor|journalist|photographer|artist|architect|surveyor|scientist|researcher|lawyer|solicitor|attorney|paralegal|counsel|guard|security|buyer|planner|recruiter|strategist|marketer|producer|librarian|stylist|hairdresser|barber|tailor|farmer|pilot|steward|attendant|worker|helper|merchandiser|programmer|tester|scrum master|product owner|chief|ceo|cto|cfo|coo|vp|freelancer?|contractor|resident|fellow|captain|inspector|controller|estimator|storekeeper|storeman|packer|picker)s?\b/i;
const isRole = (s: string) => ROLE_RE.test(s);

/** Bullets lose their marks in many files. They still open with a verb: "Prepared…", "Managing…". */
const ACTION_RE =
  /^(?:(?:also|successfully|actively|directly|personally|regularly|effectively|consistently|currently)\s+)?(?:[a-z]+ed|[a-z]{3,}ing|led|ran|built|made|kept|took|gave|wrote|taught|grew|won|sold|held|cut|drove|dealt|met|set|oversaw|brought|began|chose|drew|found|got|laid|put|sent|spoke|spent|stood|sought|undertook|understood|rebuilt|did|served|responsible|manage|assist|prepare|provide|develop|support|maintain|ensure|coordinate|handle|perform|conduct|create|monitor|process|deliver|supervise|train|teach|work|lead|liaise|organi[sz]e|plan|review|report|operate|design|implement|analy[sz]e|answer|carry|check|clean|collect|communicate|help|identify|keep|oversee|participate|record|resolve|schedule|sell|serve|use|write)\b/i;
/** Job titles that open like a verb. */
const TITLE_START_RE = /^(marketing|engineering|nursing|teaching|accounting|training|cleaning|building|catering|banking|purchasing|manufacturing|merchandising|warehousing|shipping|recruiting|consulting|programming|lead|support|process|design|train|report|plan|clean|help|work|record|managing|certified|registered|licensed|qualified|chartered|embedded|supervising|operating|acting|visiting|travell?ing|housekeeping|bookkeeping|project)\b/i;
const looksLikeDuty = (line: string) => {
  const words = line.split(/\s+/).length;
  if (/[.!?;]$/.test(line) && words > 4) return true;
  if (!ACTION_RE.test(line)) return words > 14;
  return !(TITLE_START_RE.test(line) && isRole(line) && words <= 6);
};

/** Splits a job line into role, company and place, whichever of role and company comes first. */
function splitJobLine(text: string, mayUseCommas: boolean): { role: string; company: string; location: string } {
  // "Acme (Leeds | 2020 – 2023)" has lost its dates by now, leaving "(Leeds | )" or "(Leeds".
  const place = text.match(/^(.+?)\s*\(([^()]+?)(?:\s*[|•,–—-]\s*\))?$/);
  if (place) text = place[1];
  let parts = text.split(/\s*(?:\||@|—|–|\t|•)\s*|\s+-\s+|\s+at\s+(?=[A-Z])/).map(trimEdges).filter(Boolean);
  if (parts.length === 1 && mayUseCommas) {
    const comma = text.indexOf(',');
    if (comma > 0) parts = [trimEdges(text.slice(0, comma)), trimEdges(text.slice(comma + 1))].filter(Boolean);
  }
  let [role = '', company = ''] = parts;
  const location = [...parts.slice(2), place ? trimEdges(place[2]) : ''].filter(Boolean).join(', ');
  if (company && !isRole(role) && isRole(company)) [role, company] = [company, role];
  return { role, company, location };
}

const DEGREE_RE =
  /\b(b\.?\s?(sc|a|eng|ed|com|tech|ba|n|pharm)|m\.?\s?(sc|a|eng|ed|com|ba|phil|tech|ph)|ph\.?\s?d|ll\.?[bm]|mb\.?bs|h?nd|ond|nce|pgce|pgde?|bachelor|master|doctor(ate)?|diploma|degree|associate|certificate|certified|gcses?|a[- ]levels?|o[- ]levels?|ssce|waec|wassce|neco|baccalaureate|high school diploma|nvq|btec|leaving certificate|honou?rs)\b\.?/i;
const SCHOOL_RE = /\b(university|college|school|institute|polytechnic|academy|seminary|conservatoire|univ)\b/i;

function parseEducation(lines: string[]): Omit<ResumeEducation, 'id'>[] {
  const out: Omit<ResumeEducation, 'id'>[] = [];
  let open: Omit<ResumeEducation, 'id'> | null = null;
  for (const raw of lines) {
    const bulleted = BULLET_PREFIX_RE.test(raw);
    const line = unbullet(raw);
    const date = findDate(line);
    const year = date ? (date.end.match(/\d{4}/) ?? date.start.match(/\d{4}/))?.[0] ?? '' : line.match(/\b(19|20)\d{2}\b/)?.[0] ?? '';
    const text = date ? date.rest : trimEdges(line);
    let parts = text.split(/\s*(?:\||—|–|\t)\s*|\s+-\s+/).filter(Boolean);
    if (parts.length === 1 && SCHOOL_RE.test(text) && DEGREE_RE.test(text)) {
      const bits = text.split(/,\s*|\s+(?:at|from)\s+(?=[A-Z])/);
      const at = bits.findIndex((b) => SCHOOL_RE.test(b));
      const bracket = text.match(/^(.+?)\s*\(([^)]+)\)$/);
      if (at > 0) parts = [bits.slice(0, at).join(', '), bits.slice(at).join(', ')];
      else if (bracket && DEGREE_RE.test(bracket[2])) parts = [bracket[2], bracket[1]];
    } else if (parts.length === 1 && /^(b\.?s\.?c?|b\.?a|m\.?s\.?c?|m\.?a|mba|ph\.?d|bachelor|master|hnd|ond|diploma)\b/i.test(text) && text.includes(', ')) {
      // "BS Computer Science, MIT": the school may not say it is one.
      const comma = text.lastIndexOf(', ');
      parts = [text.slice(0, comma), text.slice(comma + 2)];
    }
    let [degree = '', school = ''] = parts;
    if (parts.length > 2) school = parts.slice(1).join(', ');
    if (parts.length === 1 && SCHOOL_RE.test(text) && !DEGREE_RE.test(text)) [degree, school] = ['', text];
    else if (school && !DEGREE_RE.test(degree) && (DEGREE_RE.test(school) || (SCHOOL_RE.test(degree) && !SCHOOL_RE.test(school)))) [degree, school] = [school, degree];

    const fits =
      open !== null &&
      (!degree || !open.degree) && (!school || !open.school) && (!year || !open.year);
    if (open && !degree && !school && year) {
      if (!open.year) open.year = year;
      continue;
    }
    const isDetail = /^(gpa|grade|relevant|coursework|modules?|thesis|dissertation|majors?|minor|activities|honou?rs|cgpa|class)\b/i.test(line);
    if (open && (isDetail || (bulleted && open.school && !DEGREE_RE.test(line) && !SCHOOL_RE.test(line)))) {
      open.details = [open.details, line].filter(Boolean).join('; ');
      continue;
    }
    if (open && fits && (school || DEGREE_RE.test(degree))) {
      if (degree) open.degree = degree;
      if (school) open.school = school;
      if (year) open.year = year;
      continue;
    }
    if (!degree && !school) continue;
    if (open && !open.school && DEGREE_RE.test(open.degree) && !school && !year && !bulleted && !DEGREE_RE.test(degree)) {
      open.school = degree; // A school known by its initials.
      continue;
    }
    open = { degree, school, year };
    out.push(open);
  }
  return out;
}

function parseProjects(lines: string[]): ResumeProject[] {
  const out: ResumeProject[] = [];
  for (const raw of lines) {
    const line = unbullet(raw);
    const last = out.at(-1);
    const linked = line.match(/^([^:(]{2,60}?)\s*\(((?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+[^\s)]*)\)\s*[:–—-]\s+(.+)$/);
    if (linked) {
      out.push({ id: `proj-parsed-${out.length}`, name: linked[1].trim(), link: linked[2], description: linked[3].trim() });
      continue;
    }
    const labelled = line.match(/^([^:]{2,45}):\s+(.+)$/) ?? line.match(/^([^|–—]{2,60}?)\s+[|–—-]\s+(.+)$/);
    const isTitle = !BULLET_PREFIX_RE.test(raw) && line.length < 60 && !/[.!?]$/.test(line) && !ACTION_RE.test(line) && /^[\p{Lu}\d]/u.test(line);
    if (labelled && (!last || last.description || !BULLET_PREFIX_RE.test(raw))) {
      out.push({ id: `proj-parsed-${out.length}`, name: labelled[1].trim(), description: labelled[2].trim() });
    } else if (isTitle && (!last || last.description)) {
      out.push({ id: `proj-parsed-${out.length}`, name: line, description: '' });
    } else if (last) {
      last.description = `${last.description}${last.description && !/[.!?]$/.test(last.description) && /^\p{Lu}/u.test(line) ? '.' : ''} ${line}`.trim();
    } else {
      out.push({ id: 'proj-parsed-0', name: 'Project 1', description: line });
    }
  }
  return out;
}

/** Splits on separators outside brackets, so "Office (Word, Excel)" stays whole. */
const splitItems = (text: string) =>
  text
    .split(/\s*(?:[,;|•·●▪\t]|\s{3,})\s*(?![^()]*\))/)
    .map((s) => trimEdges(unbullet(s)).replace(/\.$/, ''))
    .filter((s) => s && s.length < 60);

export function parseRawResumeText(raw: string): ResumeData {
  const lines = raw
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .replace(/[\u200b\ufeff\u00ad]/g, '')
    .replace(/\*\*|__/g, '') // Markdown bold
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^#{1,6}\s+/, ''))
    // Page numbers and drawn rules.
    .filter((l) => /[\p{L}\d]/u.test(l) && !/^(page\s+)?\d{1,2}(\s*(of|\/)\s*\d{1,2})?$/i.test(l));

  const contactText = lines.join('\n');
  const email = contactText.match(EMAIL_RE)?.[0] ?? '';
  const links = Array.from(new Set((contactText.match(LINK_RE) ?? []).map((l) => l.replace(/[.;]+$/, ''))));

  let name = '';
  let headline = '';
  let location = '';
  let phone = '';
  const placeOf = (line: string, wholeLineIsContact: boolean) => {
    for (const part of line.split(/\s*[|•·●▪]\s*|\s{3,}|\t|\s[–—-]\s/)) {
      const text = trimEdges(part.replace(/^(address|location|based in)\s*:?\s*/i, ''));
      if (!text || text === name || EMAIL_RE.test(text) || findPhone(text) || /https?:|www\.|\.com|linkedin|github|^(email|phone|tel|mobile)\b/i.test(text) || isRole(text)) continue;
      const labelled = /^(address|location|based in)\b/i.test(part.trim());
      const street = /^\d+[a-z]?,?\s+\p{Lu}/u.test(text);
      const words = text.split(/\s+/).length;
      const placeLike = words <= 6 && /^\p{Lu}[\p{L}.'’ -]+(,\s*\p{Lu}[\p{L}\d.'’ -]*){0,3}$/u.test(text);
      if (labelled || street || (placeLike && (wholeLineIsContact || text.includes(',')))) return text;
    }
    return '';
  };
  const readContact = (line: string) => {
    phone ||= findPhone(line);
    const isContact = EMAIL_RE.test(line) || Boolean(findPhone(line)) || /https?:|www\.|linkedin|github\.com/i.test(line);
    if (!location) location = placeOf(line, isContact);
    return isContact || /^(address|location|phone|mobile|tel|email|e-mail|nationality|date of birth|dob|gender|sex|marital status)\b\s*:?/i.test(line);
  };

  let section: Section = 'header';
  const headerText: string[] = [];
  const summary: string[] = [];
  const skillGroups: ResumeSkillGroup[] = [];
  const looseSkills: string[] = [];
  const jobs: Omit<ResumeExperience, 'id'>[] = [];
  const education: string[] = [];
  const projects: string[] = [];
  const extras: Partial<Record<Section, string[]>> = {};
  let bulletCount = 0;
  let marked = false;
  let sawSection = false;

  const addBullet = (text: string) => {
    if (!jobs.length) jobs.push({ role: 'Experience', company: '', location: '', startDate: '', endDate: '', bullets: [] });
    jobs.at(-1)!.bullets.push({ id: `b-parsed-${bulletCount++}`, text });
  };

  const readExperience = (given: string, next: string[]) => {
    // Form-style resumes label their lines: "Position: Relationship Officer".
    const line = given.replace(/^(position|post|role|job title|title|company|employer|organi[sz]ation|duration|dates?|period)( held)?\s*:\s*/i, '');
    if (/^(key |main |job )?(responsibilities|duties|achievements|description)( include[sd]?)?\s*:?$/i.test(line)) return;
    const job = jobs.at(-1);
    const lastBullet = job?.bullets.at(-1);
    if (BULLET_PREFIX_RE.test(line) && !(RANGE_RE.test(line) && isRole(line) && !looksLikeDuty(unbullet(line)))) {
      marked = true;
      addBullet(unbullet(line));
      return;
    }
    const text = unbullet(line);
    const date = findDate(text);
    const duty = looksLikeDuty(date?.end ? date.rest : text);
    // Long bullets wrap onto unmarked lines. Rejoin them instead of starting a new job.
    if (lastBullet && !date?.end && (/^[\p{Ll}(&\d%$£€₦]/u.test(text) || (marked && !/[.!?]$/.test(lastBullet.text) && lastBullet.text.length > 60 && !isRole(text) && !next.slice(0, 2).some((l) => findDate(l)?.end)))) {
      lastBullet.text = `${lastBullet.text}${/[a-z]-$/.test(lastBullet.text) ? '' : ' '}${text}`;
      return;
    }
    if (duty && !date?.end) {
      addBullet(text);
      return;
    }
    // Role, company, place and dates are often on separate lines above the bullets.
    if (job && !job.bullets.length) {
      const rest = date ? date.rest : text;
      const takesDate = Boolean(date) && !job.startDate;
      const takesName = Boolean(rest) && !job.company;
      if (date && takesDate && job.company && date.rest && date.rest.length < 45 && !isRole(date.rest) && !job.location) {
        [job.startDate, job.endDate, job.location] = [date.start, date.end, date.rest];
        return;
      }
      if ((takesDate || takesName) && (!date || takesDate) && (!rest || takesName)) {
        if (takesName) {
          const parts = rest.split(/\s*[|•–—]\s*/).filter(Boolean);
          job.company = parts[0];
          if (parts[1]) job.location ||= parts.slice(1).join(', ');
          if (!isRole(job.role) && isRole(job.company)) [job.role, job.company] = [job.company, job.role];
        }
        if (date) [job.startDate, job.endDate] = [date.start, date.end];
        return;
      }
      if (!date && !job.location && rest.length < 45 && /^\p{Lu}[\p{L}.'’ -]+(,\s*\p{Lu}[\p{L}.'’ -]+)*$/u.test(rest) && !isRole(rest)) {
        job.location = rest;
        return;
      }
    }
    const upcoming = next[0] ?? '';
    const headerLike = Boolean(date) || /\s[|@]\s/.test(text) || isRole(text) || !job || next.slice(0, 2).some((l) => findDate(l)?.end && !looksLikeDuty(unbullet(l)));
    if (!headerLike || text.length > 140) {
      addBullet(text);
      return;
    }
    // "Nurse, City Clinic" names both, unless the company has its own line below.
    const alone = !upcoming || BULLET_PREFIX_RE.test(upcoming) || looksLikeDuty(unbullet(upcoming)) || findDate(upcoming)?.rest === '';
    const parts = splitJobLine(date ? date.rest : text, alone);
    jobs.push({ role: parts.role || 'Role', company: parts.company, location: parts.location, startDate: date?.start ?? '', endDate: date?.end ?? '', bullets: [] });
  };

  lines.forEach((line, i) => {
    const heading = detectHeading(line);
    // "Profile" above a name would swallow it, so the first line is a heading only when nothing else fits.
    if (heading && (i > 0 || line.length > 3)) {
      section = heading.section;
      if (section !== 'contact') sawSection = true;
      if (!heading.rest) return;
      line = heading.rest;
    }
    switch (section) {
      case 'header': {
        if (/^(curriculum vitae|cv|r[eé]sum[eé])$/i.test(line)) return;
        const bare = trimEdges(
          line.replace(EMAIL_RE, ' ').replace(LINK_RE, ' ').replace(findPhone(line) || '\u0000', ' ').replace(/\b(e-?mail|phone|mobile|tel|name)\s*:?/gi, ' ').replace(/^(curriculum vitae|cv|r[eé]sum[eé])( of)?\s*[-–—:]?\s*/i, '')
        );
        if (!name && bare && bare.length < 55 && !/\d/.test(bare) && /^\p{Lu}/u.test(bare) && !/[.!?]$/.test(bare.replace(/\b\p{L}\.$/u, ''))) {
          const [first, ...others] = bare.split(/\s*[|•–—]\s*|\s+-\s+/).filter(Boolean);
          name = first;
          if (others.length && isRole(others.join(' '))) headline = others.join(' | ');
          readContact(line.replace(first, ' '));
          return;
        }
        if (readContact(line)) return;
        const isPlace = location !== '' && line.includes(location);
        if (isPlace) return;
        if (!headline && line.length < 90 && !/[.!?]$/.test(line)) headline = line;
        else if (line.length > 25) headerText.push(line);
        return;
      }
      case 'contact':
        if (!name && !readContact(line) && line.length < 45 && !/\d/.test(line)) name = line;
        else readContact(line);
        return;
      case 'summary':
        summary.push(unbullet(line));
        return;
      case 'skills': {
        const text = unbullet(line);
        const colon = text.indexOf(':');
        if (colon > 1 && colon < 40) {
          const items = splitItems(text.slice(colon + 1));
          if (items.length) {
            skillGroups.push({ id: `sk-parsed-${skillGroups.length + 1}`, category: text.slice(0, colon).trim(), items: Array.from(new Set(items)) });
            return;
          }
        }
        looseSkills.push(...splitItems(text));
        return;
      }
      case 'experience':
        readExperience(line, lines.slice(i + 1, i + 4).filter((l) => !detectHeading(l)));
        return;
      case 'education':
        education.push(line);
        return;
      case 'projects':
        projects.push(line);
        return;
      case 'references':
        if (/(available|provided|furnished)\s+(up)?on request/i.test(line)) return;
    }
    (extras[section] ??= []).push(unbullet(line));
  });

  phone ||= findPhone(contactText);
  if (looseSkills.length) {
    skillGroups.push({ id: 'sk-parsed-core', category: 'Core Skills', items: Array.from(new Set(looseSkills)) });
  }
  const labels: Partial<Record<Section, string>> = { languages: 'Languages', awards: 'Awards', interests: 'Interests', references: 'References' };
  for (const [key, label] of Object.entries(labels) as [Section, string][]) {
    const found = extras[key];
    if (!found) continue;
    const items = key === 'languages' || key === 'interests' ? found.flatMap(splitItems) : found;
    if (items.length) skillGroups.push({ id: `sk-parsed-${key}`, category: label, items: Array.from(new Set(items)) });
  }

  // Text with no headings at all still has to end up somewhere the person can see it.
  const unplaced = !sawSection ? headerText : [];
  const experience: ResumeExperience[] = jobs.length
    ? jobs.map((job, i) => ({ id: `exp-parsed-${i}`, ...job }))
    : unplaced.length > 1
      ? [
          {
            id: 'exp-parsed-fallback',
            role: headline || 'Experience',
            company: '',
            location: '',
            startDate: '',
            endDate: '',
            bullets: unplaced.slice(1).map((text, i) => ({ id: `b-parsed-fb-${i}`, text: unbullet(text) })),
          },
        ]
      : [];

  const projectList = parseProjects(projects);
  return {
    name: name || 'Your Name',
    headline: headline || jobs[0]?.role || 'Professional',
    email,
    phone,
    location,
    // A project's own link belongs with the project, not in the contact line.
    links: links.filter((l) => !projectList.some((p) => p.link === l)),
    summary: summary.join(' ') || (sawSection ? headerText.join(' ') : unplaced[0] ?? ''),
    skills: skillGroups.length ? skillGroups : [{ id: 'sk-parsed-1', category: 'Core Skills', items: [] }],
    experience,
    education: parseEducation(education).map((e, i) => ({ id: `edu-parsed-${i}`, ...e })),
    projects: projectList,
  };
}

export function resumeToMarkdown(resume: ResumeData): string {
  const lines: string[] = [];
  lines.push(`# ${resume.name}`);
  lines.push(`**${resume.headline}**`);
  const contact = [resume.email, resume.phone, resume.location, ...resume.links]
    .filter(Boolean)
    .join(' | ');
  if (contact) lines.push(contact);
  lines.push('');

  if (resume.summary) {
    lines.push('## Summary');
    lines.push(resume.summary);
    lines.push('');
  }

  if (resume.skills.length > 0) {
    lines.push('## Skills');
    for (const grp of resume.skills) {
      lines.push(`- **${grp.category}:** ${grp.items.join(', ')}`);
    }
    lines.push('');
  }

  if (resume.experience.length > 0) {
    lines.push('## Experience');
    for (const exp of resume.experience) {
      const dates = [exp.startDate, exp.endDate].filter(Boolean).join(' – ');
      lines.push(`### ${exp.role}${exp.company ? ` — ${exp.company}` : ''}${dates ? ` (${dates})` : ''}`);
      for (const b of exp.bullets) {
        lines.push(`- ${b.text}`);
      }
      lines.push('');
    }
  }

  if (resume.projects.length > 0) {
    lines.push('## Projects');
    for (const p of resume.projects) {
      lines.push(`- **${p.name}**${p.link ? ` (${p.link})` : ''}: ${p.description}`);
    }
    lines.push('');
  }

  if (resume.education.length > 0) {
    lines.push('## Education');
    for (const edu of resume.education) {
      lines.push(
        `- ${[edu.degree && `**${edu.degree}**`, edu.school].filter(Boolean).join(' — ')}${edu.year ? ` (${edu.year})` : ''}${edu.details ? `. ${edu.details}` : ''}`
      );
    }
  }

  return lines.join('\n');
}

export function resumeToPlainText(resume: ResumeData): string {
  return resumeToMarkdown(resume)
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '');
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : [];
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];

/** Fills every missing field so an imported or stored file can't break the editor. */
export function normalizeResume(input: unknown): ResumeData {
  const r = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    name: str(r.name),
    headline: str(r.headline),
    email: str(r.email),
    phone: str(r.phone),
    location: str(r.location),
    links: strings(r.links),
    summary: str(r.summary),
    skills: list(r.skills).map((g, i) => ({
      id: str(g.id) || `sk-${i}`,
      category: str(g.category),
      items: strings(g.items),
    })),
    experience: list(r.experience).map((x, i) => ({
      id: str(x.id) || `exp-${i}`,
      role: str(x.role),
      company: str(x.company),
      location: str(x.location),
      startDate: str(x.startDate),
      endDate: str(x.endDate),
      bullets: list(x.bullets).map((b, j) => ({ id: str(b.id) || `b-${i}-${j}`, text: str(b.text) })),
    })),
    education: list(r.education).map((x, i) => ({
      id: str(x.id) || `edu-${i}`,
      degree: str(x.degree),
      school: str(x.school),
      year: str(x.year),
      details: str(x.details) || undefined,
    })),
    projects: list(r.projects).map((x, i) => ({
      id: str(x.id) || `proj-${i}`,
      name: str(x.name),
      link: str(x.link) || undefined,
      description: str(x.description),
    })),
  };
}

/** Template placeholders such as [X%] that must be filled in before sending. */
export function findPlaceholders(resume: ResumeData): string[] {
  const text = [resume.summary, ...resume.experience.flatMap((e) => e.bullets.map((b) => b.text))].join('\n');
  return Array.from(new Set(text.match(/\[(?:X%|N|(?:Say|Add)\b[^\]]*)\]/g) || []));
}
