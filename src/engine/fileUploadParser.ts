import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ResumeData } from '../types';
import { normalizeResume, parseRawResumeText } from './resumeParser';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

export interface TextPiece {
  str: string;
  x: number;
  y: number;
  width: number;
  size: number;
}

const joinRow = (row: TextPiece[]) => {
  row.sort((a, b) => a.x - b.x);
  let text = '';
  row.forEach((piece, i) => {
    const prev = row[i - 1];
    const gap = prev ? piece.x - (prev.x + prev.width) : 0;
    // Letters can be separate pieces, so only a visible gap is a space. A wide one separates two things.
    text += (!prev || gap < piece.size * 0.12 ? '' : gap > piece.size * 2.5 ? '   ' : ' ') + piece.str;
  });
  return text.replace(/\s+$/, '').trim();
};

/**
 * Where a page splits into two columns, or null. Dates lined up on the right also leave a gap, so the right
 * side has to hold plenty of text of its own.
 */
function findGutter(rows: TextPiece[][], left: number, right: number): number | null {
  let best: { x: number; score: number } | null = null;
  for (let share = 0.24; share <= 0.76; share += 0.01) {
    const x = left + (right - left) * share;
    let crossing = 0;
    const sides: [string[], string[]] = [[], []];
    for (const row of rows) {
      if (row.some((p) => p.x < x - 2 && p.x + p.width > x + 2)) {
        crossing++;
        continue;
      }
      const l = joinRow(row.filter((p) => p.x < x));
      const r = joinRow(row.filter((p) => p.x >= x));
      if (l) sides[0].push(l);
      if (r) sides[1].push(r);
    }
    const [l, r] = sides;
    const shorter = Math.min(l.length, r.length);
    const dates = (side: string[]) => side.filter((t) => /\b(19|20)\d{2}\b|present/i.test(t)).length / side.length;
    if (shorter < 8 || crossing > rows.length * 0.25 || shorter < Math.max(l.length, r.length) * 0.3 || dates(l) > 0.5 || dates(r) > 0.5) continue;
    const score = shorter - crossing * 2;
    if (!best || score > best.score) best = { x, score };
  }
  return best && best.score > 0 ? best.x : null;
}

/** Turns positioned text into lines in reading order, one column at a time. */
export function layoutPage(pieces: TextPiece[], findName: boolean): string[] {
  const rows: TextPiece[][] = [];
  for (const piece of [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - piece.y) <= Math.max(2, Math.min(row[0].size, piece.size) * 0.35)) row.push(piece);
    else rows.push([piece]);
  }
  if (!rows.length) return [];
  const left = Math.min(...pieces.map((p) => p.x));
  const right = Math.max(...pieces.map((p) => p.x + p.width));
  const gutter = findGutter(rows, left, right);

  const lines: string[] = [];
  let columns: [string[], string[]] = [[], []];
  const flush = () => {
    lines.push(...columns[0], ...columns[1]);
    columns = [[], []];
  };
  for (const row of rows) {
    if (gutter === null || row.some((p) => p.x < gutter - 2 && p.x + p.width > gutter + 2)) {
      flush();
      lines.push(joinRow(row));
    } else {
      columns[0].push(joinRow(row.filter((p) => p.x < gutter)));
      columns[1].push(joinRow(row.filter((p) => p.x >= gutter)));
    }
  }
  flush();
  const text = lines.filter(Boolean);

  // With a sidebar the name isn't the first line, but it is nearly always the largest text.
  if (findName && gutter !== null) {
    const biggest = Math.max(...pieces.map((p) => p.size));
    const name = rows
      .filter((row) => row.some((p) => p.size >= biggest * 0.95))
      .slice(0, 2)
      .map((row) => joinRow(row.filter((p) => p.size >= biggest * 0.95)))
      .join(' ');
    if (/^[\p{L}.'’ -]{3,50}$/u.test(name) && text[0] !== name) {
      const at = text.findLastIndex((l) => name.includes(l));
      // The line under the name is usually the person's job title.
      const below = text[at + 1] ?? '';
      const title = /^\p{Lu}[^\d@|]{2,50}$/u.test(below) && below !== below.toUpperCase() ? [below] : [];
      return [name, ...title, ...text.filter((l, i) => !name.includes(l) && !(title.length && i === at + 1))];
    }
  }
  return text;
}

async function extractTextFromPdf(file: File): Promise<string> {
  // Loaded on demand: most visits never open a PDF.
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  } catch (err) {
    if ((err as Error).name === 'PasswordException') {
      throw new Error('That PDF is locked with a password. Save a copy without one and try again.', { cause: err });
    }
    throw new Error('That PDF could not be opened. It may be damaged. Try saving it again, or paste the text instead.', { cause: err });
  }
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const { items } = await page.getTextContent();
    const pieces = items.flatMap((item): TextPiece[] => {
      if (!('str' in item) || !item.str.trim()) return [];
      const [a, b, , , x, y] = item.transform as number[];
      return [{ str: item.str.trim(), x, y, width: item.width, size: item.height || Math.hypot(a, b) || 10 }];
    });
    pages.push(layoutPage(pieces, i === 1).join('\n'));
  }
  return pages.join('\n\n');
}

/** Word files as text, with list items marked so they aren't mistaken for job titles. */
export function wordHtmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, '\n'), 'text/html');
  const lines: string[] = [];
  const own = (el: Element) => {
    const copy = el.cloneNode(true) as Element;
    copy.querySelectorAll('ul, ol').forEach((list) => list.remove());
    return copy.textContent ?? '';
  };
  for (const el of doc.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li')) {
    if (el.tagName !== 'LI' && el.closest('li')) continue;
    const text = own(el).trim();
    if (text) lines.push(el.tagName === 'LI' ? `• ${text}` : text);
  }
  return lines.join('\n');
}

async function extractTextFromDocx(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const { default: mammoth } = await import('mammoth');
  try {
    const { value } = await mammoth.convertToHtml(
      { arrayBuffer },
      { convertImage: mammoth.images.imgElement(async () => ({ src: '' })) }
    );
    return wordHtmlToText(value);
  } catch (err) {
    throw new Error('That Word file could not be opened. Try saving it again as .docx, or paste the text instead.', { cause: err });
  }
}

export async function parseUploadedResumeFile(
  file: File
): Promise<{ resume: ResumeData; rawText: string }> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('That file is over 10 MB. Export a smaller version and try again.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'json') {
    const text = await file.text();
    let parsed: { experience?: unknown } | null = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      // reported below
    }
    if (!parsed || !Array.isArray(parsed.experience)) {
      throw new Error('This is not a TailorCraftedCV resume backup (.json).');
    }
    return { resume: normalizeResume(parsed), rawText: text };
  }

  let rawText = '';
  if (ext === 'pdf') {
    rawText = await extractTextFromPdf(file);
  } else if (ext === 'docx') {
    rawText = await extractTextFromDocx(file);
  } else if (ext === 'txt' || ext === 'md') {
    rawText = await file.text();
  } else if (ext === 'doc') {
    throw new Error('That is an older Word file (.doc). Save it as .docx or PDF and try again.');
  } else {
    throw new Error(
      'Unsupported file type. Please upload a .pdf, .docx, .txt, .md, or .json file.'
    );
  }

  if (!rawText.trim()) {
    throw new Error(
      'Could not extract readable text from that file (it may be a scanned image PDF). Try pasting the text instead.'
    );
  }

  return { resume: parseRawResumeText(rawText), rawText };
}
