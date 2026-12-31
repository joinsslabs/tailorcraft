import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { ResumeData } from '../types';
import { normalizeResume, parseRawResumeText } from './resumeParser';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

async function extractTextFromPdf(file: File): Promise<string> {
  // Loaded on demand: most visits never open a PDF.
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();

    interface PositionedItem {
      str: string;
      x: number;
      y: number;
    }

    const items: PositionedItem[] = [];
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const x = Array.isArray(item.transform) ? Number(item.transform[4]) : 0;
      const y = Array.isArray(item.transform) ? Number(item.transform[5]) : 0;
      items.push({ str: item.str, x, y });
    }

    // Group items by approximate Y coordinate (top-to-bottom: higher Y first in PDF space)
    items.sort((a, b) => {
      if (Math.abs(b.y - a.y) > 4) return b.y - a.y;
      return a.x - b.x;
    });

    const lines: string[] = [];
    let currentY: number | null = null;
    let currentLine: PositionedItem[] = [];

    for (const it of items) {
      if (currentY !== null && Math.abs(it.y - currentY) > 4) {
        currentLine.sort((a, b) => a.x - b.x);
        lines.push(currentLine.map((c) => c.str).join(' ').replace(/\s+/g, ' ').trim());
        currentLine = [it];
        currentY = it.y;
      } else {
        currentLine.push(it);
        if (currentY === null) currentY = it.y;
      }
    }
    if (currentLine.length > 0) {
      currentLine.sort((a, b) => a.x - b.x);
      lines.push(currentLine.map((c) => c.str).join(' ').replace(/\s+/g, ' ').trim());
    }

    pages.push(lines.filter(Boolean).join('\n'));
  }

  return pages.join('\n\n');
}

async function extractTextFromDocx(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const { default: mammoth } = await import('mammoth');
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value || '';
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
