import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { aiReady, draftApplication } from '../engine/aiEnhancer';
import {
  autoFillPayload,
  draftAnswer,
  draftLetter,
  isUnfinished,
  tailoredResume,
} from '../engine/applyAssistant';
import { buildAutoFillBookmarklet } from '../engine/autoApplyHelper';
import { downloadResumeDocx } from '../engine/docxExporter';
import { assessJob, type DiscoveredJob } from '../engine/jobFinder';
import { resumeToPlainText } from '../engine/resumeParser';
import type { AISettings, ApplicantDetails, Preparation, ResumeData } from '../types';
import { Bookmarklet } from './Bookmarklet';

interface ApplyAssistantProps {
  job: DiscoveredJob;
  resume: ResumeData;
  excludedSkills: string[];
  accentColor: string;
  aiSettings: AISettings;
  details: ApplicantDetails;
  prep: Preparation;
  /** The auto-fill code, or null while it loads. */
  script: string | null;
  applied: boolean;
  onDetails: (details: ApplicantDetails) => void;
  onPrep: (update: (prev: Preparation) => Preparation) => void;
  onTrack: (applied: boolean, resume: ResumeData) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export function ApplyAssistant({
  job,
  resume,
  excludedSkills,
  accentColor,
  aiSettings,
  details,
  prep,
  script,
  applied,
  onDetails,
  onPrep,
  onTrack,
  onBack,
  onNotify,
}: ApplyAssistantProps) {
  const [drafting, setDrafting] = useState(false);
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tailored = useMemo(() => tailoredResume(resume, prep.confirmed), [resume, prep.confirmed]);
  const current = useMemo(
    () => assessJob(job, tailored, excludedSkills),
    [job, tailored, excludedSkills]
  );
  const letter = prep.coverLetter ?? draftLetter(tailored, current);
  const excluded = new Set(excludedSkills.map((s) => s.toLowerCase()));
  const gaps = job.missing.filter((s) => !excluded.has(s.toLowerCase())).slice(0, 12);
  const unfinished =
    prep.answers.filter((a) => isUnfinished(a.answer)).length + (isUnfinished(letter) ? 1 : 0);

  const setAnswer = (index: number, change: Partial<Preparation['answers'][number]>) =>
    onPrep((p) => ({
      ...p,
      answers: p.answers.map((a, i) => (i === index ? { ...a, ...change } : a)),
    }));

  const draftWithAI = async () => {
    setDrafting(true);
    setError(null);
    const questions = prep.answers.map((a) => a.question).filter((q) => q.trim());
    try {
      const draft = await draftApplication(resumeToPlainText(tailored), job, questions, aiSettings);
      onPrep((p) => ({
        ...p,
        coverLetter: draft.coverLetter || p.coverLetter,
        answers: p.answers.map((a) => ({
          ...a,
          answer: draft.answers[questions.indexOf(a.question)] || a.answer,
        })),
      }));
      onNotify('Drafts ready. Check every line before you use them.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not draft this. Please try again.');
    } finally {
      setDrafting(false);
    }
  };

  const copyAndOpen = async () => {
    setError(null);
    setOpened(true);
    onTrack(false, tailored);
    try {
      // Copy first: a page that has lost focus to a new tab isn't allowed to.
      await navigator.clipboard.writeText(autoFillPayload(tailored, details, letter, prep.answers));
      window.open(job.url, '_blank', 'noopener');
    } catch {
      setError('Your browser blocked copying, so auto-fill won’t have your details. Allow clipboard access and try again.');
    }
  };

  return (
    <div className="assistant">
      <button type="button" className="link-button assistant-back" onClick={onBack}>
        <ArrowLeft size={15} /> All results
      </button>
      <h4>{job.title}</h4>
      <p className="assistant-meta">
        {job.company}, {job.location}
        {job.salary && `, ${job.salary}`}
      </p>
      {error && (
        <div className="modal-error" role="alert">
          {error}
        </div>
      )}

      <section>
        <h5>1. Check the fit</h5>
        <p>
          {current.matchScore === null
            ? 'The advert names too few skills to score.'
            : `Your resume matches ${current.matchScore}% of what the advert asks for.`}
          {current.matched.length > 0 && ` Already covered: ${current.matched.slice(0, 8).join(', ')}.`}
        </p>
        {job.warnings.map((w) => (
          <p key={w} className="assistant-warning">
            {w}
          </p>
        ))}
        <details>
          <summary>Read the advert</summary>
          <div className="assistant-advert">{job.description}</div>
        </details>
      </section>

      <section>
        <h5>2. Tailor your resume</h5>
        {gaps.length > 0 ? (
          <>
            <p>The advert mentions these and your resume doesn’t. Tick only what you’ve really done.</p>
            <div className="assistant-skills">
              {gaps.map((skill) => (
                <label key={skill}>
                  <input
                    type="checkbox"
                    checked={prep.confirmed.includes(skill)}
                    onChange={(e) =>
                      onPrep((p) => ({
                        ...p,
                        confirmed: e.target.checked
                          ? [...p.confirmed, skill]
                          : p.confirmed.filter((s) => s !== skill),
                      }))
                    }
                  />
                  {skill}
                </label>
              ))}
            </div>
          </>
        ) : (
          <p>Your resume already mentions the skills we found in this advert.</p>
        )}
        <button
          type="button"
          className="btn-secondary-sm"
          onClick={() => {
            downloadResumeDocx(tailored, accentColor);
            onNotify(`Downloaded your resume for ${job.company}`);
          }}
        >
          Download this resume (Word)
        </button>
      </section>

      <section>
        <h5>3. Check the letter and answers</h5>
        {aiReady(aiSettings) ? (
          <div className="assistant-ai">
            <button type="button" className="btn-secondary-sm" disabled={drafting} onClick={draftWithAI}>
              {drafting ? 'Drafting…' : 'Draft with AI'}
            </button>
            <span>Sends your resume and this advert to the AI provider you chose, and replaces the drafts below.</span>
          </div>
        ) : (
          <p>These drafts use only your resume. For fuller ones, add an AI key under AI Tailor.</p>
        )}
        <label className="field-label" htmlFor="as-letter">
          Cover letter
        </label>
        <textarea
          id="as-letter"
          className="textarea-base"
          rows={11}
          value={letter}
          onChange={(e) => onPrep((p) => ({ ...p, coverLetter: e.target.value }))}
        />
        {prep.coverLetter !== null && (
          <button
            type="button"
            className="link-button"
            onClick={() => onPrep((p) => ({ ...p, coverLetter: null }))}
          >
            Start the letter again from my resume
          </button>
        )}

        <div className="assistant-details">
          <label>
            Allowed to work in this job’s country?
            <select
              className="input-base"
              value={details.authorized}
              onChange={(e) => onDetails({ ...details, authorized: e.target.value as ApplicantDetails['authorized'] })}
            >
              <option value="">Leave for me</option>
              <option>Yes</option>
              <option>No</option>
            </select>
          </label>
          <label>
            Need visa sponsorship?
            <select
              className="input-base"
              value={details.sponsorship}
              onChange={(e) => onDetails({ ...details, sponsorship: e.target.value as ApplicantDetails['sponsorship'] })}
            >
              <option value="">Leave for me</option>
              <option>Yes</option>
              <option>No</option>
            </select>
          </label>
          <label>
            Notice period or start date
            <input
              className="input-base"
              value={details.notice}
              onChange={(e) => onDetails({ ...details, notice: e.target.value })}
            />
          </label>
          <label>
            Salary expectation
            <input
              className="input-base"
              value={details.salary}
              onChange={(e) => onDetails({ ...details, salary: e.target.value })}
            />
          </label>
        </div>

        {prep.answers.map((a, i) => (
          <div key={i} className="assistant-answer">
            <input
              className="input-base"
              aria-label={`Question ${i + 1}`}
              placeholder="Paste a question from the form"
              value={a.question}
              onChange={(e) => setAnswer(i, { question: e.target.value })}
              onBlur={() => {
                if (a.question.trim() && !a.answer.trim()) {
                  setAnswer(i, { answer: draftAnswer(a.question, tailored, current, details) });
                }
              }}
            />
            <textarea
              className="textarea-base"
              aria-label={`Answer ${i + 1}`}
              rows={3}
              value={a.answer}
              onChange={(e) => setAnswer(i, { answer: e.target.value })}
            />
            <button
              type="button"
              className="link-button"
              onClick={() => onPrep((p) => ({ ...p, answers: p.answers.filter((_, n) => n !== i) }))}
            >
              Remove question
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn-secondary-sm"
          onClick={() => onPrep((p) => ({ ...p, answers: [...p.answers, { question: '', answer: '' }] }))}
        >
          Add a question from the form
        </button>
      </section>

      <section>
        <h5>4. Fill in the form</h5>
        <ol>
          <li>
            Once only, drag this to your bookmarks bar:{' '}
            {script && (
              <Bookmarklet
                href={buildAutoFillBookmarklet(script)}
                className="btn-bookmarklet"
                onCopied={() => onNotify('Bookmark code copied. Paste it as the address of a new bookmark.')}
              >
                TailorCraftedCV Auto-Fill
              </Bookmarklet>
            )}
          </li>
          <li>Copy your details and open the job on {job.source}, then follow its Apply button.</li>
          <li>On the application form, click the bookmark. It fills what it recognises and lists what’s left.</li>
          <li>Check every field, attach your resume and submit it yourself.</li>
        </ol>
        {unfinished > 0 && (
          <p className="assistant-warning">
            {unfinished === 1 ? 'One text still has' : `${unfinished} texts still have`} a part in [brackets] for you
            to finish. Auto-fill leaves {unfinished === 1 ? 'it' : 'them'} out until you do.
          </p>
        )}
        <div className="assistant-actions">
          <button type="button" className="btn btn-primary" onClick={copyAndOpen}>
            Copy details and open the job
          </button>
          {(opened || applied) && (
            <button
              type="button"
              className="btn btn-quiet"
              disabled={applied}
              onClick={() => {
                onTrack(true, tailored);
                onNotify(`Marked as applied: ${job.company}`);
              }}
            >
              {applied ? 'Applied' : 'I’ve submitted it'}
            </button>
          )}
        </div>
        {opened && (
          <p className="assistant-after">
            Job didn’t open?{' '}
            <a href={job.url} target="_blank" rel="noopener noreferrer">
              Open it on {job.source}
            </a>
          </p>
        )}
      </section>
    </div>
  );
}
