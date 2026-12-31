import React, { useEffect, useState } from 'react';
import { Copy, Pencil, RotateCcw, Check } from 'lucide-react';
import type { AnalysisResult, ResumeData, TemplateId } from '../types';
import { generateApplicationKit } from '../engine/kitGenerator';

interface CoverLetterPreviewProps {
  resume: ResumeData;
  analysis: AnalysisResult;
  template: TemplateId;
  accentColor: string;
  onCopy: (text: string, label: string) => void;
}

export const CoverLetterPreview: React.FC<CoverLetterPreviewProps> = ({
  resume,
  analysis,
  template,
  accentColor,
  onCopy,
}) => {
  const autoText = generateApplicationKit(resume, analysis).coverLetter;
  const [customText, setCustomText] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

  // Reset custom edits if user switches to a completely different job title
  useEffect(() => {
    setCustomText(null);
    setIsEditing(false);
  }, [analysis.jobTitle]);

  const activeText = customText ?? autoText;
  const paragraphs = activeText.split(/\n{2,}/);
  const contactItems = [resume.email, resume.phone, resume.location, ...resume.links].filter(
    Boolean
  );

  return (
    <div className="cover-letter-block">
      <div className="cl-toolbar no-print">
        <div className="cl-toolbar-title">
          <span>Matching Cover Letter</span>
          <span className="cl-sync-badge">
            {customText === null ? 'Synced with accepted keywords' : 'Custom edited'}
          </span>
        </div>
        <div className="cl-toolbar-actions">
          {customText !== null && (
            <button
              type="button"
              className="btn-ghost-xs"
              onClick={() => setCustomText(null)}
              title="Re-sync cover letter with current resume & accepted keywords"
            >
              <RotateCcw size={12} /> Re-sync
            </button>
          )}
          <button
            type="button"
            className="btn-secondary-sm"
            onClick={() => setIsEditing((prev) => !prev)}
          >
            {isEditing ? (
              <>
                <Check size={13} /> Done
              </>
            ) : (
              <>
                <Pencil size={13} /> Edit
              </>
            )}
          </button>
          <button
            type="button"
            className="btn-secondary-sm"
            onClick={() => onCopy(activeText, 'Cover Letter')}
          >
            <Copy size={13} /> Copy
          </button>
        </div>
      </div>

      <div
        className={`resume-paper cover-letter-paper tpl-${template}`}
        style={{ '--resume-accent': accentColor } as React.CSSProperties}
      >
        <header className="rp-header">
          <h1 className="rp-name">{resume.name || 'Your Name'}</h1>
          {resume.headline && <div className="rp-headline">{resume.headline}</div>}
          {contactItems.length > 0 && (
            <div className="rp-contact">
              {contactItems.map((item, idx) => (
                <React.Fragment key={idx}>
                  {idx > 0 && <span className="rp-sep">•</span>}
                  <span>{item}</span>
                </React.Fragment>
              ))}
            </div>
          )}
        </header>

        <div className="cl-body">
          <div className="cl-meta">
            <span>{new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</span>
            <span>Re: {analysis.jobTitle}</span>
          </div>

          {isEditing ? (
            <textarea
              className="textarea-base cl-editor-textarea no-print"
              rows={15}
              value={activeText}
              onChange={(e) => setCustomText(e.target.value)}
            />
          ) : (
            <div className="cl-paragraphs">
              {paragraphs.map((para, idx) => (
                <p key={idx} className="cl-paragraph">
                  {para.split('\n').map((line, li) => (
                    <React.Fragment key={li}>
                      {li > 0 && <br />}
                      {line}
                    </React.Fragment>
                  ))}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
