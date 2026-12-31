import type { ResumeData, ResumeSkillGroup, ResumeProject } from '../types';

const BULLET_PREFIX_RE = /^[•●◦▪‣–—\-*+>]\s+/;
const DATE_RANGE_RE =
  /(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?\d{4}\s*(?:(?:[-–—]+|to)\s*(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+)?(?:\d{4}|Present|Current|Now))?/i;

function detectSectionHeading(
  line: string
): 'summary' | 'skills' | 'experience' | 'education' | 'projects' | null {
  const clean = line
    .replace(/[:\-_=|•●]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

  if (clean.length > 42 || clean.split(' ').length > 5) return null;

  if (/\b(SUMMARY|PROFILE|ABOUT ME|OBJECTIVE|OVERVIEW|BIO)\b/.test(clean)) return 'summary';
  if (
    /\b(SKILLS|COMPETENCIES|TECHNOLOGIES|TECH STACK|TOOLS|EXPERTISE|PROFICIENCIES)\b/.test(
      clean
    )
  ) {
    return 'skills';
  }
  if (
    /\b(EXPERIENCE|EMPLOYMENT|WORK HISTORY|CAREER HISTORY|INTERNSHIPS)\b/.test(clean)
  ) {
    return 'experience';
  }
  if (/\b(EDUCATION|ACADEMIC|DEGREES|UNIVERSITY|CERTIFICATIONS)\b/.test(clean)) {
    return 'education';
  }
  if (/\b(PROJECTS|PORTFOLIO|KEY PROJECTS|OPEN SOURCE)\b/.test(clean)) return 'projects';
  return null;
}

export function parseRawResumeText(raw: string): ResumeData {
  const lines = raw
    .replace(/\u00a0/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = raw.match(
    /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/
  );
  const linkMatches =
    raw.match(
      /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[^\s,|)]+|github\.com\/[^\s,|)]+)/gi
    ) || [];

  // Find name: first non-contact line that isn't a section heading
  let name = 'Your Name';
  let headline = '';
  let bodyStartIdx = 0;

  for (let i = 0; i < Math.min(lines.length, 6); i++) {
    const l = lines[i];
    if (detectSectionHeading(l)) {
      bodyStartIdx = i;
      break;
    }
    const hasContact = l.includes('@') || /\d{3}[\s.-]?\d{4}/.test(l) || /linkedin\.com|github\.com/i.test(l);
    if (name === 'Your Name' && !hasContact && l.length < 55) {
      name = l;
      bodyStartIdx = i + 1;
    } else if (!headline && !hasContact && l.length < 80) {
      headline = l;
      bodyStartIdx = i + 1;
    } else {
      bodyStartIdx = Math.max(bodyStartIdx, i + 1);
    }
  }

  let currentSection: 'header' | 'summary' | 'skills' | 'experience' | 'education' | 'projects' =
    'header';
  const headerOverflow: string[] = [];
  const summaryLines: string[] = [];
  const skillGroups: ResumeSkillGroup[] = [];
  const ungroupedSkills: string[] = [];
  const expBlocks: {
    role: string;
    company: string;
    startDate: string;
    endDate: string;
    bullets: string[];
  }[] = [];
  const eduLines: string[] = [];
  const projectLines: string[] = [];

  for (let i = bodyStartIdx; i < lines.length; i++) {
    const line = lines[i];
    const detected = detectSectionHeading(line);
    if (detected) {
      currentSection = detected;
      continue;
    }

    if (currentSection === 'header') {
      const hasContact =
        line.includes('@') ||
        /\d{3}[\s.-]?\d{4}/.test(line) ||
        /linkedin\.com|github\.com/i.test(line);
      if (!hasContact && line.length > 25) {
        headerOverflow.push(line);
      }
    } else if (currentSection === 'summary') {
      summaryLines.push(line.replace(BULLET_PREFIX_RE, ''));
    } else if (currentSection === 'skills') {
      const cleaned = line.replace(BULLET_PREFIX_RE, '');
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 1 && colonIdx < 32) {
        const cat = cleaned.slice(0, colonIdx).trim();
        const items = cleaned
          .slice(colonIdx + 1)
          .split(/[,|•·]/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && s.length < 48);
        if (items.length > 0) {
          skillGroups.push({
            id: `sk-parsed-${skillGroups.length + 1}`,
            category: cat,
            items: Array.from(new Set(items)),
          });
        }
      } else {
        cleaned
          .split(/[,|•·]/)
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && s.length < 48)
          .forEach((s) => ungroupedSkills.push(s));
      }
    } else if (currentSection === 'experience') {
      const isBullet = BULLET_PREFIX_RE.test(line);
      const dateMatch = line.match(DATE_RANGE_RE);
      const last = expBlocks[expBlocks.length - 1];
      const lastBullet = last?.bullets.at(-1);
      // PDFs wrap long bullets onto unmarked lines; rejoin them instead of starting a new role.
      if (!isBullet && !dateMatch && lastBullet && /^[a-z(&]/.test(line)) {
        last.bullets[last.bullets.length - 1] = `${lastBullet} ${line}`;
        continue;
      }
      // Role, company and dates are often on separate lines above the bullets.
      if (!isBullet && last && last.bullets.length === 0 && line.length < 75) {
        const rest = (dateMatch ? line.replace(dateMatch[0], '') : line)
          .replace(/^[\s,|•()–—-]+|[\s,|•()–—-]+$/g, '')
          .trim();
        const fillsDate = Boolean(dateMatch) && !last.startDate;
        const fillsCompany = Boolean(rest) && !last.company;
        if ((fillsDate || fillsCompany) && (!dateMatch || fillsDate) && (!rest || fillsCompany)) {
          if (fillsCompany) last.company = rest;
          if (dateMatch) {
            const [from, to] = dateMatch[0].split(/\s*[-–—]\s*|\s+to\s+/i);
            last.startDate = from?.trim() || '';
            last.endDate = to?.trim() || '';
          }
          continue;
        }
      }
      const looksLikeRoleHeader =
        !isBullet &&
        (Boolean(dateMatch) ||
          line.includes(' | ') ||
          line.includes(' @ ') ||
          (line.length < 75 && !/[.!?]$/.test(line)));

      if (looksLikeRoleHeader || expBlocks.length === 0) {
        const withoutDate = dateMatch ? line.replace(dateMatch[0], '').trim() : line;
        const parts = withoutDate
          .replace(/^[,|•\-–—\s]+|[,|•\-–—\s]+$/g, '')
          .split(/\s*(?:\||@|—|–| at )\s*/i)
          .filter(Boolean);

        let startDate = '';
        let endDate = '';
        if (dateMatch) {
          const dParts = dateMatch[0].split(/\s*[-–—]\s*|\s+to\s+/i);
          startDate = dParts[0]?.trim() || '';
          endDate = dParts[1]?.trim() || '';
        }

        if (isBullet && expBlocks.length === 0) {
          expBlocks.push({
            role: 'Experience',
            company: '',
            startDate: '',
            endDate: '',
            bullets: [line.replace(BULLET_PREFIX_RE, '')],
          });
        } else {
          expBlocks.push({
            role: parts[0] || withoutDate || 'Role',
            company: parts[1] || '',
            startDate,
            endDate,
            bullets: [],
          });
        }
      } else {
        const cleanBullet = line.replace(BULLET_PREFIX_RE, '').trim();
        if (cleanBullet) {
          expBlocks[expBlocks.length - 1].bullets.push(cleanBullet);
        }
      }
    } else if (currentSection === 'education') {
      eduLines.push(line.replace(BULLET_PREFIX_RE, ''));
    } else if (currentSection === 'projects') {
      projectLines.push(line.replace(BULLET_PREFIX_RE, ''));
    }
  }

  if (ungroupedSkills.length > 0) {
    skillGroups.push({
      id: `sk-parsed-core`,
      category: 'Core Skills',
      items: Array.from(new Set(ungroupedSkills)),
    });
  }

  const projects: ResumeProject[] = [];
  for (let i = 0; i < projectLines.length; i++) {
    const pl = projectLines[i];
    const colon = pl.indexOf(':');
    if (colon > 1 && colon < 45) {
      projects.push({
        id: `proj-parsed-${i}`,
        name: pl.slice(0, colon).trim(),
        description: pl.slice(colon + 1).trim(),
      });
    } else {
      projects.push({
        id: `proj-parsed-${i}`,
        name: `Project ${i + 1}`,
        description: pl,
      });
    }
  }

  const fallbackSummary =
    summaryLines.join(' ') ||
    headerOverflow.join(' ') ||
    (expBlocks.length === 0 ? lines.slice(bodyStartIdx, bodyStartIdx + 6).join(' ') : '') ||
    '';

  // If no structured experience was detected, preserve remaining body lines as bullets so nothing is lost
  const finalExperience =
    expBlocks.length > 0
      ? expBlocks.map((blk, idx) => ({
          id: `exp-parsed-${idx}`,
          role: blk.role,
          company: blk.company,
          location: '',
          startDate: blk.startDate,
          endDate: blk.endDate,
          bullets: blk.bullets.map((b, bi) => ({
            id: `b-parsed-${idx}-${bi}`,
            text: b,
          })),
        }))
      : lines.length > bodyStartIdx + 2
        ? [
            {
              id: 'exp-parsed-fallback',
              role: headline || 'Experience',
              company: '',
              location: '',
              startDate: '',
              endDate: '',
              bullets: lines
                .slice(bodyStartIdx)
                .filter((l) => l.length > 20)
                .slice(0, 12)
                .map((l, idx) => ({
                  id: `b-parsed-fb-${idx}`,
                  text: l.replace(BULLET_PREFIX_RE, ''),
                })),
            },
          ]
        : [];

  return {
    name,
    headline: headline || expBlocks[0]?.role || 'Professional',
    email: emailMatch ? emailMatch[0] : '',
    phone: phoneMatch ? phoneMatch[0] : '',
    location: '',
    links: Array.from(new Set(linkMatches)),
    summary: fallbackSummary,
    skills:
      skillGroups.length > 0
        ? skillGroups
        : [{ id: 'sk-parsed-1', category: 'Core Skills', items: [] }],
    experience: finalExperience,
    education: eduLines.map((el, idx) => {
      const parts = el.split(/\s*[|—–-]\s*/);
      return {
        id: `edu-parsed-${idx}`,
        degree: parts[0] || el,
        school: parts[1] || '',
        year: el.match(/\b(19|20)\d{2}\b/)?.[0] || '',
      };
    }),
    projects,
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
        `- **${edu.degree}**${edu.school ? ` — ${edu.school}` : ''}${edu.year ? ` (${edu.year})` : ''}`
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
  return Array.from(new Set(text.match(/\[(?:X%|N)\]/g) || []));
}
