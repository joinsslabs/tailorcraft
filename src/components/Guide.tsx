import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2, Upload, X } from 'lucide-react';
import { parseUploadedResumeFile } from '../engine/fileUploadParser';
import { editsLeft, isOwnJob, isOwnResume, readingProblem, STEPS, type Step } from '../engine/guide';
import { parseRawResumeText } from '../engine/resumeParser';
import type { AnalysisResult, ResumeData } from '../types';
import { Modal } from './Modal';

interface GuideProps {
  start: 1 | 2;
  resume: ResumeData;
  jobDescription: string;
  analysis: AnalysisResult;
  pending: number;
  pro: boolean;
  onResume: (resume: ResumeData) => void;
  onBlank: () => void;
  /** Loads the advert behind a link. Rejects with a message when the site won't allow it. */
  onJobLink: (url: string) => Promise<void>;
  onJobText: (text: string) => void;
  onNoJob: () => void;
  onFindJobs: () => void;
  onReview: () => void;
  onClose: () => void;
}

const TITLES = ['Start with your resume', 'Now the job you want', 'Here’s how you match'];

/** Resume, job, result: the shortest way to a first tailored resume. */
export function Guide({ start, resume, jobDescription, analysis, pending, pro, onResume, onBlank, onJobLink, onJobText, onNoJob, onFindJobs, onReview, onClose }: GuideProps) {
  const own = isOwnResume(resume);
  const [step, setStep] = useState<1 | 2 | 3>(start);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [link, setLink] = useState('');
  const [advert, setAdvert] = useState(isOwnJob(jobDescription) ? jobDescription : '');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  useEffect(() => heading.current?.focus(), [step]);

  const go = (next: 1 | 2 | 3) => {
    setError(null);
    if (next === 1) setNotice(null);
    setStep(next);
  };

  const keep = (next: ResumeData) => {
    const problem = readingProblem(next);
    if (problem?.includes('jobs or skills')) {
      setError(problem);
      return;
    }
    if (own && !window.confirm('This replaces the resume you are working on. Continue?')) return;
    onResume(next);
    setPasting(false);
    go(2);
    const jobs = next.experience.length;
    const skills = next.skills.reduce((n, g) => n + g.items.length, 0);
    setNotice(problem ?? `Found ${jobs} ${jobs === 1 ? 'job' : 'jobs'} and ${skills} ${skills === 1 ? 'skill' : 'skills'} in your resume.`);
  };

  const read = async (f: File | undefined) => {
    if (!f || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { resume: parsed } = await parseUploadedResumeFile(f);
      if (!gone.current) keep(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That file couldn’t be read. Try another, or paste the text.');
    } finally {
      setBusy(false);
    }
  };

  const loadLink = async () => {
    if (!/^https?:\/\/\S+/i.test(link.trim())) {
      setError('Paste the full link, starting with https://');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onJobLink(link.trim());
      if (!gone.current) go(3);
    } catch {
      setError('That site wouldn’t let us read the advert. Open it, copy the text and paste it below.');
    } finally {
      setBusy(false);
    }
  };

  const missing = analysis.keywords.filter((k) => !k.presentInResume && k.category !== 'action').slice(0, 5);

  return (
    <Modal label="Getting started" className="guide" onClose={onClose}>
      <header className="guide-head">
        <ol aria-label={`Step ${step} of 3`}>
          {['Resume', 'Job', 'Match'].map((name, i) => (
            <li key={name} className={i + 1 <= step ? 'is-on' : undefined} aria-current={i + 1 === step ? 'step' : undefined}>
              {name}
            </li>
          ))}
        </ol>
        <button type="button" className="guide-close" aria-label="Close" onClick={onClose}>
          <X size={20} />
        </button>
        <h3 ref={heading} tabIndex={-1}>
          {TITLES[step - 1]}
        </h3>
      </header>

      <div className="guide-body">
        {error && (
          <div className="modal-error" role="alert">
            {error}
          </div>
        )}
        {step === 2 && notice && <p role="status">{notice}</p>}

        {step === 1 && (
          <>
            <p>It’s read here in your browser, not on our servers.</p>
            {pasting ? (
              <>
                <textarea className="textarea-base" rows={9} aria-label="Your resume text" placeholder="Paste everything from your resume" value={pasted} onChange={(e) => setPasted(e.target.value)} />
                <div className="guide-row">
                  <button type="button" className="btn btn-accent" disabled={!pasted.trim()} onClick={() => keep(parseRawResumeText(pasted))}>
                    Use this text
                  </button>
                  <button type="button" className="link-button" onClick={() => setPasting(false)}>
                    Upload a file instead
                  </button>
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className={`guide-drop ${dragging ? 'is-over' : ''}`}
                  disabled={busy}
                  onClick={() => file.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    void read(e.dataTransfer.files[0]);
                  }}
                >
                  {busy ? <Loader2 size={30} className="spin" /> : <Upload size={30} />}
                  <strong>{busy ? 'Reading your resume…' : 'Choose your resume'}</strong>
                  <span>PDF or Word. On a computer you can drop it here.</span>
                </button>
                <input
                  ref={file}
                  type="file"
                  hidden
                  aria-label="Resume file"
                  accept=".pdf,.docx,.txt,.md,.json"
                  onChange={(e) => {
                    void read(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <div className="guide-row">
                  {own && (
                    <button type="button" className="btn btn-primary" onClick={() => go(2)}>
                      Keep {resume.name ? `${resume.name}’s resume` : 'the one I have'}
                    </button>
                  )}
                  <button type="button" className="link-button" onClick={() => setPasting(true)}>
                    Paste the text
                  </button>
                  {!own && (
                    <button type="button" className="link-button" onClick={onBlank}>
                      I don’t have one yet
                    </button>
                  )}
                </div>
              </>
            )}
            <footer>
              <button type="button" className="link-button" onClick={onClose}>
                {own ? 'Close' : 'Look around first'}
              </button>
            </footer>
          </>
        )}

        {step === 2 && (
          <>
            <form
              className="guide-link"
              onSubmit={(e) => {
                e.preventDefault();
                if (!busy) void loadLink();
              }}
            >
              <label>
                Link to the advert
                <input type="url" className="input-base" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy || !link.trim()}>
                {busy ? <Loader2 size={17} className="spin" aria-label="Loading" /> : 'Load it'}
              </button>
            </form>
            <label className="guide-paste">
              Or paste the advert
              <textarea className="textarea-base" rows={7} placeholder="The whole advert works best, including the requirements" value={advert} onChange={(e) => setAdvert(e.target.value)} />
            </label>
            <div className="guide-row">
              <button
                type="button"
                className="btn btn-accent"
                disabled={!advert.trim() || busy}
                onClick={() => {
                  if (advert.trim() !== jobDescription.trim()) onJobText(advert);
                  go(3);
                }}
              >
                See how I match <ArrowRight size={17} />
              </button>
              <button type="button" className="link-button" onClick={pro ? onFindJobs : onNoJob}>
                {pro ? 'Find a job for me' : 'I don’t have a job in mind yet'}
              </button>
            </div>
            <footer>
              <button type="button" className="link-button" onClick={() => go(1)}>
                <ArrowLeft size={15} /> Back
              </button>
            </footer>
          </>
        )}

        {step === 3 &&
          (analysis.totalKeywords === 0 ? (
            <>
              <p>We couldn’t find any skills in that advert. It may be too short, or only part of it was copied.</p>
              <button type="button" className="btn btn-accent" onClick={() => go(2)}>
                Try another advert
              </button>
            </>
          ) : (
            <>
              <div className="guide-score">
                <strong>{analysis.atsScore}%</strong>
                <p>
                  <b>
                    {analysis.matchedCount} of {analysis.totalKeywords} skills
                  </b>{' '}
                  in the advert are already in your resume.
                </p>
              </div>
              {missing.length > 0 && (
                <p>
                  Not in your resume: <b>{missing.map((k) => k.term).join(', ')}</b>
                  {analysis.missingCount > missing.length && ` and ${analysis.missingCount - missing.length} more`}.
                </p>
              )}
              <p>
                {pending > 0
                  ? `We’ve suggested ${pending} ${pending === 1 ? 'edit' : 'edits'}. Each one says something about you, so accept it only if it’s true. Skipping is fine.`
                  : 'There’s nothing to edit. Your resume is ready to download.'}
              </p>
              <div className="guide-row">
                <button type="button" className="btn btn-accent" onClick={onReview}>
                  {pending > 0 ? 'Go through the edits' : 'See my resume'} <ArrowRight size={17} />
                </button>
              </div>
              <footer>
                <button type="button" className="link-button" onClick={() => go(2)}>
                  <ArrowLeft size={15} /> Back
                </button>
              </footer>
            </>
          ))}
      </div>
    </Modal>
  );
}

interface NextStepProps {
  done: Step[];
  reviewed: number;
  pending: number;
  onDo: (step: Step) => void;
  onLetter: () => void;
  onHide: () => void;
}

/** One line above the edits saying what to do next, until the first resume is out of the door. */
export function NextStepBar({ done, reviewed, pending, onDo, onLetter, onHide }: NextStepProps) {
  const next = STEPS.find((s) => !done.includes(s));
  const left = editsLeft({ reviewed, pending });
  const words: Record<Step, [text: string, button: string | null]> = {
    resume: ['Add your own resume', 'Add resume'],
    job: ['Add a job you want', 'Add job'],
    edits: [`Accept or reject ${left} more ${left === 1 ? 'edit' : 'edits'} below`, null],
    download: ['Download your tailored resume', 'Download'],
    save: ['Save it, so you can track this application', 'Save'],
  };
  const [text, button] = next ? words[next] : ['Your first tailored resume is done', null];
  return (
    <div className={`next-step ${next === 'edits' ? 'is-edits' : ''}`} role="region" aria-label="Getting started">
      <div>
        <span aria-label={`${done.length} of ${STEPS.length} done`}>
          {STEPS.map((s) => (
            <i key={s} className={done.includes(s) ? 'is-done' : undefined} />
          ))}
        </span>
        <p>
          {!next && <Check size={16} strokeWidth={3} aria-hidden="true" />} {text}
        </p>
      </div>
      {next && button && (
        <button type="button" className="btn btn-accent" onClick={() => onDo(next)}>
          {button}
        </button>
      )}
      {!next && (
        <button type="button" className="btn btn-accent" onClick={onLetter}>
          Write the cover letter
        </button>
      )}
      <button type="button" className="next-step-hide" aria-label="Hide getting started" onClick={onHide}>
        <X size={17} />
      </button>
    </div>
  );
}
