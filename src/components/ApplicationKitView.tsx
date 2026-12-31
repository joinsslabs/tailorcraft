import React, { useEffect, useState } from 'react';
import { Copy, Mail, MessageSquare, HelpCircle } from 'lucide-react';
import type { AnalysisResult, ResumeData } from '../types';
import { generateApplicationKit } from '../engine/kitGenerator';

interface ApplicationKitViewProps {
  resume: ResumeData;
  analysis: AnalysisResult;
  onCopy: (text: string, label: string) => void;
}

export const ApplicationKitView: React.FC<ApplicationKitViewProps> = ({
  resume,
  analysis,
  onCopy,
}) => {
  const generated = generateApplicationKit(resume, analysis);
  const [coverLetter, setCoverLetter] = useState(generated.coverLetter);
  const [recruiterMsg, setRecruiterMsg] = useState(generated.recruiterMessage);

  useEffect(() => {
    const next = generateApplicationKit(resume, analysis);
    setCoverLetter(next.coverLetter);
    setRecruiterMsg(next.recruiterMessage);
  }, [resume, analysis]);

  return (
    <div className="kit-container">
      <div className="kit-card">
        <div className="kit-card-header">
          <div className="kit-title">
            <Mail size={15} />
            <span>Tailored Cover Letter</span>
          </div>
          <button
            type="button"
            className="btn-secondary-sm"
            onClick={() => onCopy(coverLetter, 'Cover Letter')}
          >
            <Copy size={13} /> Copy
          </button>
        </div>
        <textarea
          className="textarea-base kit-textarea"
          rows={11}
          value={coverLetter}
          onChange={(e) => setCoverLetter(e.target.value)}
        />
      </div>

      <div className="kit-card">
        <div className="kit-card-header">
          <div className="kit-title">
            <MessageSquare size={15} />
            <span>Recruiter Cold DM / Email</span>
          </div>
          <button
            type="button"
            className="btn-secondary-sm"
            onClick={() => onCopy(recruiterMsg, 'Recruiter Message')}
          >
            <Copy size={13} /> Copy
          </button>
        </div>
        <textarea
          className="textarea-base kit-textarea"
          rows={4}
          value={recruiterMsg}
          onChange={(e) => setRecruiterMsg(e.target.value)}
        />
      </div>

      <div className="kit-card">
        <div className="kit-card-header">
          <div className="kit-title">
            <HelpCircle size={15} />
            <span>“Why I’m a Fit” Interview Cheat Sheet</span>
          </div>
        </div>
        <div className="prep-list">
          {generated.interviewPrep.map((item, idx) => (
            <div key={idx} className="prep-item">
              <div className="prep-q">
                <span className="prep-badge">{item.focusKeyword}</span>
                <strong>{item.question}</strong>
              </div>
              <p className="prep-a">{item.talkingPoint}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
