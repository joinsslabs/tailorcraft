import type { Paragraph as DocxParagraph } from 'docx';
import type { ResumeData } from '../types';

export async function downloadResumeDocx(resume: ResumeData, accentHex = '#4f46e5') {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun, AlignmentType, BorderStyle } =
    await import('docx');
  const cleanHex = accentHex.replace('#', '').toUpperCase();
  const children: DocxParagraph[] = [];

  // Name
  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [
        new TextRun({
          text: resume.name || 'Resume',
          bold: true,
          size: 32,
          color: '0F172A',
        }),
      ],
      spacing: { after: 60 },
    })
  );

  // Headline
  if (resume.headline) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: resume.headline,
            bold: true,
            size: 22,
            color: cleanHex,
          }),
        ],
        spacing: { after: 60 },
      })
    );
  }

  // Contact
  const contact = [resume.email, resume.phone, resume.location, ...resume.links]
    .filter(Boolean)
    .join('  •  ');
  if (contact) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: contact, size: 19, color: '475569' })],
        spacing: { after: 180 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 6, color: cleanHex },
        },
      })
    );
  }

  const addSectionHeading = (title: string) => {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [
          new TextRun({
            text: title.toUpperCase(),
            bold: true,
            size: 20,
            color: cleanHex,
          }),
        ],
        spacing: { before: 200, after: 80 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
        },
      })
    );
  };

  if (resume.summary) {
    addSectionHeading('Summary');
    children.push(
      new Paragraph({
        children: [new TextRun({ text: resume.summary, size: 20, color: '1E293B' })],
        spacing: { after: 120 },
      })
    );
  }

  if (resume.skills.length > 0) {
    addSectionHeading('Skills');
    for (const grp of resume.skills) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `${grp.category}: `, bold: true, size: 20, color: '0F172A' }),
            new TextRun({ text: grp.items.join(', '), size: 20, color: '1E293B' }),
          ],
          spacing: { after: 50 },
        })
      );
    }
  }

  if (resume.experience.length > 0) {
    addSectionHeading('Experience');
    for (const exp of resume.experience) {
      const dates = [exp.location, [exp.startDate, exp.endDate].filter(Boolean).join(' – ')]
        .filter(Boolean)
        .join(' | ');
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: exp.role, bold: true, size: 21, color: '0F172A' }),
            new TextRun({
              text: exp.company ? ` — ${exp.company}` : '',
              size: 21,
              color: '334155',
            }),
            new TextRun({
              text: dates ? `   (${dates})` : '',
              size: 18,
              color: '64748B',
            }),
          ],
          spacing: { before: 100, after: 50 },
        })
      );
      for (const b of exp.bullets) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: b.text, size: 20, color: '1E293B' })],
            bullet: { level: 0 },
            spacing: { after: 40 },
          })
        );
      }
    }
  }

  if (resume.projects.length > 0) {
    addSectionHeading('Projects');
    for (const p of resume.projects) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: p.name, bold: true, size: 20 }),
            new TextRun({ text: p.link ? ` (${p.link})` : '', size: 18, color: '64748B' }),
            new TextRun({ text: `: ${p.description}`, size: 20 }),
          ],
          spacing: { after: 60 },
        })
      );
    }
  }

  if (resume.education.length > 0) {
    addSectionHeading('Education');
    for (const edu of resume.education) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: edu.degree, bold: true, size: 20 }),
            new TextRun({ text: edu.school ? `${edu.degree ? ' — ' : ''}${edu.school}` : '', size: 20 }),
            new TextRun({ text: edu.year ? ` (${edu.year})` : '', size: 18, color: '64748B' }),
            ...(edu.details ? [new TextRun({ text: edu.details, size: 18, break: 1 })] : []),
          ],
          spacing: { after: 50 },
        })
      );
    }
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  const safeName = (resume.name || 'Resume').replace(/[^\p{L}\p{N}]+/gu, '_');
  saveBlob(await Packer.toBlob(doc), `${safeName}_Resume.docx`);
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
