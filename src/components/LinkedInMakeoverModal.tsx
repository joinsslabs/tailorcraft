import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Copy,
  Sparkles,
  X,
  UserCheck,
  Check,
  MapPin,
} from 'lucide-react';
import type { AnalysisResult, ResumeData } from '../types';
import { Modal } from './Modal';
import { analyzeLinkedInProfile } from '../engine/linkedinAnalyzer';

interface LinkedInMakeoverModalProps {
  resume: ResumeData;
  jdAnalysis: AnalysisResult;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const LinkedInMakeoverModal: React.FC<LinkedInMakeoverModalProps> = ({
  resume,
  jdAnalysis,
  onClose,
  onNotify,
}) => {
  const initialAnalysis = useMemo(
    () => analyzeLinkedInProfile(resume.headline, resume.summary, resume, jdAnalysis),
    [resume, jdAnalysis]
  );

  const [headline, setHeadline] = useState<string>(
    initialAnalysis.headlineOptions[0]?.text || resume.headline
  );
  const [about, setAbout] = useState<string>(initialAnalysis.suggestedAbout);
  const [showFullAbout, setShowFullAbout] = useState(false);

  const live = useMemo(
    () => analyzeLinkedInProfile(headline, about, resume, jdAnalysis),
    [headline, about, resume, jdAnalysis]
  );

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(`Copied LinkedIn ${label}`);
    } catch {
      onNotify('Your browser blocked clipboard access.');
    }
  };

  const initials = (resume.name || 'YN')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const scoreColor =
    live.score >= 80 ? '#10b981' : live.score >= 55 ? '#f59e0b' : '#ef4444';

  const aboutFold = about.slice(0, 210);
  const hasFold = about.length > 210;

  return (
    <Modal label="LinkedIn profile makeover" className="modal-linkedin" onClose={onClose}>
        <div className="modal-header">
          <div className="modal-title-wrap">
            <UserCheck size={19} color="#0a66c2" />
            <h3>LinkedIn Profile Makeover</h3>
            <span className="li-score-pill" style={{ backgroundColor: scoreColor }}>
              {live.score}/100 Score
            </span>
          </div>
          <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="li-grid">
          {/* Left: Makeover Controls & Checklist */}
          <div className="li-col-left">
            <div className="li-section">
              <div className="li-section-header">
                <strong>1. Headline Optimizer ({headline.length}/220 chars)</strong>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => copy(headline, 'Headline')}
                >
                  <Copy size={12} /> Copy
                </button>
              </div>
              <input
                className="input-base"
                maxLength={220}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
              />
              <div className="li-variants">
                {live.headlineOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`li-variant-btn ${headline === opt.text ? 'active' : ''}`}
                    onClick={() => setHeadline(opt.text)}
                  >
                    <span className="li-variant-style">
                      <Sparkles size={11} /> {opt.style}
                    </span>
                    <span className="li-variant-text">{opt.text}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="li-section">
              <div className="li-section-header">
                <strong>2. About Section (Tailored to {jdAnalysis.jobTitle})</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn-ghost-xs"
                    onClick={() => setAbout(live.suggestedAbout)}
                  >
                    Auto-Generate
                  </button>
                  <button
                    type="button"
                    className="btn-secondary-sm"
                    onClick={() => copy(about, 'About section')}
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
              </div>
              <textarea
                className="textarea-base"
                rows={7}
                value={about}
                onChange={(e) => setAbout(e.target.value)}
              />
            </div>

            <div className="li-section">
              <div className="li-section-header">
                <strong>3. Top Skills to Pin on LinkedIn</strong>
                <button
                  type="button"
                  className="btn-secondary-sm"
                  onClick={() => copy(live.topSkillsToPin.join(', '), 'Top Skills')}
                >
                  <Copy size={12} /> Copy All
                </button>
              </div>
              <div className="kw-chips">
                {live.topSkillsToPin.map((sk, i) => (
                  <span key={sk} className={`kw-chip ${i < 3 ? 'kw-ok' : ''}`}>
                    {i < 3 && <Check size={11} />}
                    <span>
                      {i < 3 ? `Pin #${i + 1}: ` : ''}
                      {sk}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="li-section">
              <strong>4. Profile Audit Checklist</strong>
              <div className="li-checklist">
                {live.checks.map((c) => (
                  <div key={c.id} className={`li-check-row ${c.passed ? 'ok' : 'warn'}`}>
                    {c.passed ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                    <div>
                      <div className="li-check-title">
                        <span>[{c.section}]</span> {c.label}
                      </div>
                      {!c.passed && <div className="li-check-tip">{c.tip}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Live LinkedIn Card Preview */}
          <div className="li-col-right">
            <div className="li-preview-label">Live LinkedIn Profile Preview</div>
            <div className="li-card">
              <div className="li-banner" />
              <div className="li-avatar">{initials}</div>
              <div className="li-card-body">
                <h4 className="li-name">{resume.name || 'Your Name'}</h4>
                <p className="li-headline-preview">{headline}</p>
                <div className="li-loc">
                  <MapPin size={12} />
                  <span>{resume.location || 'Your location'}</span>
                </div>
                <div className="li-cta-row">
                  <span className="li-pill-primary">Open to work</span>
                  <span className="li-pill-outline">Message</span>
                </div>
              </div>
            </div>

            <div className="li-card li-card-pad">
              <h5 className="li-card-heading">About</h5>
              <p className="li-about-preview">
                {showFullAbout || !hasFold ? about : `${aboutFold}...`}
              </p>
              {hasFold && (
                <button
                  type="button"
                  className="btn-ghost-xs"
                  onClick={() => setShowFullAbout(!showFullAbout)}
                >
                  {showFullAbout ? 'Show less' : '...see more (210-char fold)'}
                </button>
              )}
            </div>

            <div className="li-card li-card-pad">
              <h5 className="li-card-heading">Top Skills</h5>
              <div className="li-skills-preview">
                {live.topSkillsToPin.slice(0, 5).join(' • ')}
              </div>
            </div>
          </div>
        </div>
    </Modal>
  );
};
