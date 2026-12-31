import React from 'react';
import { CheckCircle2, AlertCircle, ScanText } from 'lucide-react';
import type { AnalysisResult, ResumeData } from '../types';
import { resumeToPlainText } from '../engine/resumeParser';

interface ATSXRayViewProps {
  resume: ResumeData;
  analysis: AnalysisResult;
}

export const ATSXRayView: React.FC<ATSXRayViewProps> = ({ resume, analysis }) => {
  const plainText = resumeToPlainText(resume);
  const wordCount = plainText.split(/\s+/).filter(Boolean).length;

  const checks = [
    {
      label: 'Contact Email Parsed',
      ok: Boolean(resume.email && resume.email.includes('@')),
      detail: resume.email || 'Missing email',
    },
    {
      label: 'Phone Number Parsed',
      ok: Boolean(resume.phone),
      detail: resume.phone || 'Not provided',
    },
    {
      label: 'Standard Section Headers',
      ok: resume.experience.length > 0 && resume.skills.length > 0,
      detail: 'Summary, Skills, Experience, Education',
    },
    {
      label: 'Word Count (Ideal: 350–750)',
      ok: wordCount >= 250 && wordCount <= 850,
      detail: `${wordCount} words`,
    },
  ];

  return (
    <div className="xray-container">
      <div className="xray-banner">
        <ScanText size={16} />
        <div>
          <strong>ATS Plain-Text X-Ray</strong>
          <span>The plain text left once layout is stripped away, which is what most applicant tracking systems index.</span>
        </div>
      </div>

      <div className="xray-checks">
        {checks.map((c, idx) => (
          <div key={idx} className={`xray-check-item ${c.ok ? 'ok' : 'warn'}`}>
            {c.ok ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            <div>
              <div className="xray-check-label">{c.label}</div>
              <div className="xray-check-detail">{c.detail}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="xray-section-label">
        Extracted Keyword Density ({analysis.matchedCount}/{analysis.totalKeywords} matched)
      </div>
      <pre className="xray-raw">{plainText}</pre>
    </div>
  );
};
