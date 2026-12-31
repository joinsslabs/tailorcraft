import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
import mammoth from 'mammoth';
import type { ResumeData } from '../types';
import { parseRawResumeText } from './resumeParser';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

async function extractTextFromPdf(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  let pdf;
  try {
    pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  } catch {
    // Fallback without external worker if worker script fails to load
    pdf = await pdfjsLib.getDocument({
      data: arrayBuffer,
      useWorkerFetch: false,
      isEvalSupported: false,
    } as Parameters<typeof pdfjsLib.getDocument>[0]).promise;
  }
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
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value || '';
}

export async function parseUploadedResumeFile(
  file: File
): Promise<{ resume: ResumeData; rawText: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'json') {
    const text = await file.text();
    const parsed = JSON.parse(text) as ResumeData;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.experience)) {
      throw new Error('Invalid TailorCraft JSON resume file.');
    }
    return { resume: parsed, rawText: text };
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
