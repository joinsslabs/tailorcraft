import React from 'react';
import type { ResumeData, TemplateId } from '../types';

interface ResumePreviewProps {
  resume: ResumeData;
  template: TemplateId;
  accentColor: string;
  highlightedIds: Set<string>;
  fitOnePage?: boolean;
  showPageGuide?: boolean;
}

export const ResumePreview: React.FC<ResumePreviewProps> = ({
  resume,
  template,
  accentColor,
  highlightedIds,
  fitOnePage = false,
  showPageGuide = true,
}) => {
  const contactItems = [resume.email, resume.phone, resume.location, ...resume.links].filter(
    Boolean
  );

  return (
    <div
      className={`resume-paper tpl-${template} ${fitOnePage ? 'fit-one-page' : ''}`}
      style={{ '--resume-accent': accentColor } as React.CSSProperties}
    >
      {showPageGuide && (
        <div className="page-break-guide no-print" title="Approximate 1-page Letter/A4 boundary">
          <span>Page 1 bottom</span>
        </div>
      )}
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

      {resume.summary && (
        <section
          className={`rp-section ${highlightedIds.has('summary') ? 'rp-flash' : ''}`}
        >
          <h2 className="rp-section-title">Summary</h2>
          <p className="rp-summary">{resume.summary}</p>
        </section>
      )}

      {resume.skills.length > 0 && (
        <section className="rp-section">
          <h2 className="rp-section-title">Skills</h2>
          <div className="rp-skills-list">
            {resume.skills.map((grp) => (
              <div key={grp.id} className="rp-skill-row">
                <strong className="rp-skill-cat">{grp.category}: </strong>
                <span>
                  {grp.items.map((item, idx) => {
                    const isFlash = highlightedIds.has(`skill:${item.toLowerCase()}`);
                    return (
                      <React.Fragment key={`${item}-${idx}`}>
                        {idx > 0 && ', '}
                        <span className={isFlash ? 'rp-flash-inline' : ''}>{item}</span>
                      </React.Fragment>
                    );
                  })}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {resume.experience.length > 0 && (
        <section className="rp-section">
          <h2 className="rp-section-title">Experience</h2>
          {resume.experience.map((exp) => (
            <div key={exp.id} className="rp-exp-item">
              <div className="rp-exp-top">
                <div>
                  <strong className="rp-exp-role">{exp.role}</strong>
                  {exp.company && <span className="rp-exp-company"> — {exp.company}</span>}
                </div>
                <div className="rp-exp-meta">
                  {[exp.location, [exp.startDate, exp.endDate].filter(Boolean).join(' – ')]
                    .filter(Boolean)
                    .join(' | ')}
                </div>
              </div>
              <ul className="rp-bullets">
                {exp.bullets.map((b) => (
                  <li
                    key={b.id}
                    className={highlightedIds.has(b.id) ? 'rp-flash' : ''}
                  >
                    {b.text}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {resume.projects.length > 0 && (
        <section className="rp-section">
          <h2 className="rp-section-title">Projects</h2>
          {resume.projects.map((proj) => (
            <div key={proj.id} className="rp-proj-item">
              <div>
                <strong>{proj.name}</strong>
                {proj.link && <span className="rp-proj-link"> ({proj.link})</span>}
              </div>
              <p className="rp-proj-desc">{proj.description}</p>
            </div>
          ))}
        </section>
      )}

      {resume.education.length > 0 && (
        <section className="rp-section">
          <h2 className="rp-section-title">Education</h2>
          {resume.education.map((edu) => (
            <div key={edu.id} className="rp-edu-item">
              <div>
                {edu.degree && <strong>{edu.degree}</strong>}
                {edu.school && <span>{edu.degree && ' — '}{edu.school}</span>}
                {edu.details && <div className="rp-proj-desc">{edu.details}</div>}
              </div>
              {edu.year && <span className="rp-edu-year">{edu.year}</span>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
};
