import { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { analyzeResumeAgainstJD } from '../engine/analyzer';
import { isOwnResume } from '../engine/guide';
import { looksPartial, type IncomingJob } from '../engine/saveJob';
import { STAGES } from '../engine/tracker';
import type { ResumeData, SavedSession } from '../types';
import { Bookmarklet } from './Bookmarklet';
import { Modal } from './Modal';

interface SaveJobModalProps {
  job: IncomingJob;
  resume: ResumeData;
  excludedSkills: string[];
  existing?: SavedSession;
  /** False when the board is full. */
  onSave: (job: IncomingJob) => boolean;
  onTailor: (job: IncomingJob) => void;
  onOpen: (s: SavedSession) => void;
  onBoard: () => void;
  onClose: () => void;
}

/** What the bookmark brought in. Nothing is saved until the person says so. */
export function SaveJobModal({ job, resume, excludedSkills, existing, onSave, onTailor, onOpen, onBoard, onClose }: SaveJobModalProps) {
  const [title, setTitle] = useState(job.title);
  const [company, setCompany] = useState(job.company);
  const [description, setDescription] = useState(job.description);
  const [saved, setSaved] = useState(false);
  const [stuck, setStuck] = useState(false);
  // Saving puts it on the board, which mustn't turn this into "you already have it".
  const [before] = useState(existing);
  const partial = looksPartial(description);
  const match = useMemo(() => {
    if (!isOwnResume(resume) || partial) return null;
    const a = analyzeResumeAgainstJD(resume, description, new Map(), excludedSkills);
    return a.totalKeywords >= 4 ? a : null;
  }, [resume, description, excludedSkills, partial]);
  const final = (): IncomingJob => ({ ...job, title: title.trim(), company: company.trim(), description: description.trim() });

  return (
    <Modal label="Save this job" className="save-job" onClose={onClose}>
      <div className="modal-header">
        <h3>{saved ? 'Saved to your board' : before ? 'You already saved this job' : 'Save this job'}</h3>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      {saved ? (
        <>
          <p role="status">
            <Check size={18} strokeWidth={3} aria-hidden="true" /> {[title, company].filter(Boolean).join(', ')} is waiting under Draft. You can close this tab and keep looking.
          </p>
          <div className="guide-row">
            {stuck ? (
              <p role="status">Your browser won’t let us close it. Use the × on the tab.</p>
            ) : (
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => {
                  window.close();
                  // Some sites cut the tie to tabs they open, and then only the person can close this one.
                  window.setTimeout(() => setStuck(true), 300);
                }}
              >
                Close this tab
              </button>
            )}
            <button type="button" className="link-button" onClick={onBoard}>
              See my board
            </button>
          </div>
        </>
      ) : before ? (
        <>
          <p>
            {before.name} is under {STAGES.find((s) => s.id === (before.status || 'draft'))?.name}.
          </p>
          <div className="guide-row">
            <button type="button" className="btn btn-accent" onClick={() => onOpen(before)}>
              Open it
            </button>
            <button type="button" className="link-button" onClick={onBoard}>
              See my board
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (onSave(final())) setSaved(true);
          }}
        >
          <div className="save-job-names">
            <label>
              Job title
              <input className="input-base" required maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label>
              Company
              <input className="input-base" maxLength={140} value={company} onChange={(e) => setCompany(e.target.value)} />
            </label>
          </div>
          {match && (
            <div className="guide-score">
              <strong>{match.atsScore}%</strong>
              <p>
                Your resume has{' '}
                <b>
                  {match.matchedCount} of {match.totalKeywords} skills
                </b>{' '}
                in this advert, before any tailoring.
              </p>
            </div>
          )}
          {partial && <p className="offer-warn">Only a little of the advert came through. Select its text on the page and click the bookmark again, or paste it here.</p>}
          <details open={looksPartial(job.description)}>
            <summary>Check the advert text</summary>
            <textarea className="textarea-base" rows={8} aria-label="Advert text" maxLength={12000} value={description} onChange={(e) => setDescription(e.target.value)} />
          </details>
          <div className="guide-row">
            <button type="submit" className="btn btn-accent" disabled={!title.trim()}>
              Save for later
            </button>
            <button type="button" className="btn btn-primary" disabled={!title.trim() || !description.trim()} onClick={() => onTailor(final())}>
              Tailor my resume now
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** How to get the bookmark, shown on the board. */
export function SaveAnywhere({ href, onCopied }: { href: string; onCopied: () => void }) {
  return (
    <details className="save-anywhere">
      <summary>Save jobs from other websites</summary>
      <div className="save-anywhere-computer">
        <Bookmarklet href={href} className="save-anywhere-button" onCopied={onCopied}>
          Save to TailorCraftedCV
        </Bookmarklet>
        <ol>
          <li>
            Show your bookmarks bar: <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>B</kbd>, or <kbd>⌘</kbd> <kbd>Shift</kbd> <kbd>B</kbd> on a Mac.
          </li>
          <li>Drag the button onto it.</li>
          <li>Open any job advert and click it. The job comes here for you to save.</li>
        </ol>
      </div>
      <p className="save-anywhere-phone">This needs a computer. On a phone, copy the job’s link and paste it under Job.</p>
    </details>
  );
}
