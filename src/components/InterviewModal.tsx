import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, Plus, TriangleAlert, X } from 'lucide-react';
import { aiReady, draftInterviewAnswers } from '../engine/aiEnhancer';
import { checkAnswer, GROUPS, likelyQuestions, prepNotes, questionsToAsk, type PrepQuestion } from '../engine/interviewPrep';
import type { JobListing } from '../engine/jobFinder';
import { resumeToPlainText } from '../engine/resumeParser';
import type { AISettings, ApplicantDetails, InterviewPrep, ResumeData } from '../types';
import { MockInterview } from './MockInterview';
import { Modal } from './Modal';
import { Recorder } from './Recorder';

interface InterviewModalProps {
  job: JobListing;
  resume: ResumeData;
  excludedSkills: string[];
  details: ApplicantDetails;
  aiSettings: AISettings;
  prep: InterviewPrep;
  onPrep: (update: (prev: InterviewPrep) => InterviewPrep) => void;
  onConnectAI: () => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const TARGET = 120;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Counts up from the moment the question appears. */
function Timer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const from = Date.now();
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={`prep-timer${seconds > TARGET ? ' is-over' : ''}`} role="timer">
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="35" pathLength="100" />
        <circle cx="40" cy="40" r="35" pathLength="100" strokeDasharray={`${Math.min(100, (seconds / TARGET) * 100)} 100`} transform="rotate(-90 40 40)" />
      </svg>
      <span>{clock(seconds)}</span>
    </div>
  );
}

export const InterviewModal: React.FC<InterviewModalProps> = ({ job, resume, excludedSkills, details, aiSettings, prep, onPrep, onConnectAI, onClose, onNotify }) => {
  const questions = useMemo<PrepQuestion[]>(
    () => [
      ...likelyQuestions(job, resume, excludedSkills, details),
      ...prep.custom.map((question): PrepQuestion => ({ id: `own-${question}`, group: 'practical', question, why: 'You added this one.', draft: '' })),
    ],
    [job, resume, excludedSkills, details, prep.custom]
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState('');
  const [round, setRound] = useState<{ ids: string[]; at: number } | null>(null);
  const [mock, setMock] = useState(false);
  const [shown, setShown] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isReady = (id: string) => prep.ready.includes(id);
  const answerOf = (q: PrepQuestion) => prep.answers[q.id] ?? q.draft;
  const done = questions.filter((q) => isReady(q.id)).length;
  const open = questions.find((q) => q.id === openId) ?? questions[0];
  const asking = round && questions.find((q) => q.id === round.ids[round.at]);

  const mark = (id: string, ready: boolean) =>
    onPrep((p) => ({ ...p, ready: ready ? [...new Set([...p.ready, id])] : p.ready.filter((r) => r !== id) }));
  const begin = () => {
    const left = questions.filter((q) => !isReady(q.id));
    setShown(false);
    setError(null);
    setRound({ ids: (left.length ? left : questions).map((q) => q.id), at: 0 });
  };
  const next = (ready: boolean) => {
    if (!round || !asking) return;
    mark(asking.id, ready);
    setShown(false);
    setError(null);
    setRound({ ...round, at: round.at + 1 });
  };

  const draftAll = async () => {
    setDrafting(true);
    setError(null);
    // Anything the person wrote stays theirs.
    const blank = questions.filter((q) => prep.answers[q.id] === undefined);
    try {
      const drafts = await draftInterviewAnswers(resumeToPlainText(resume), job, blank.map((q) => q.question), aiSettings);
      onPrep((p) => ({ ...p, answers: { ...Object.fromEntries(blank.map((q, i) => [q.id, drafts[i] || q.draft])), ...p.answers } }));
      onNotify('Drafts ready. Check every line is true before you use it.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not draft these. Please try again.');
    } finally {
      setDrafting(false);
    }
  };

  const copyNotes = async () => {
    try {
      await navigator.clipboard.writeText(prepNotes(job, questions, prep));
      onNotify('Your interview notes are copied');
    } catch {
      setError('Your browser blocked copying. Allow clipboard access and try again.');
    }
  };

  const add = () => {
    const question = adding.trim();
    if (!question || prep.custom.includes(question)) return;
    onPrep((p) => ({ ...p, custom: [...p.custom, question] }));
    setOpenId(`own-${question}`);
    setAdding('');
  };

  return (
    <Modal label="Interview prep" className="prep-modal" onClose={onClose}>
      <div className="modal-header">
        <h3>
          Interview prep <span className="pro-badge">PRO</span>
        </h3>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      {error && (
        <div className="modal-error" role="alert">
          {error}
        </div>
      )}

      {mock ? (
        <MockInterview
          job={job}
          resume={resume}
          questions={questions}
          prep={prep}
          aiSettings={aiSettings}
          onPrep={onPrep}
          onConnectAI={onConnectAI}
          onLeave={() => setMock(false)}
          onNotify={onNotify}
        />
      ) : round ? (
        <div className="prep-stage">
          <button type="button" className="link-button" onClick={() => setRound(null)}>
            <ArrowLeft size={15} /> All questions
          </button>
          {asking ? (
            <div className="prep-ask" key={asking.id}>
              <p className="prep-count">
                Question {round.at + 1} of {round.ids.length}
              </p>
              <h4>{asking.question}</h4>
              <Timer />
              <p className="prep-hint">Answer out loud. {asking.tip ?? 'Aim for under two minutes.'}</p>
              <Recorder onError={setError} />
              {shown ? (
                <blockquote>{answerOf(asking) || 'You haven’t written an answer yet.'}</blockquote>
              ) : (
                <button type="button" className="link-button" onClick={() => setShown(true)}>
                  Show my notes
                </button>
              )}
              <div className="prep-rate">
                <button type="button" className="btn btn-quiet" onClick={() => next(false)}>
                  Practise it again
                </button>
                <button type="button" className="btn btn-accent" onClick={() => next(true)}>
                  I’m ready for this one
                </button>
              </div>
            </div>
          ) : (
            <div className="prep-ask">
              <h4>{done === questions.length ? 'You’re ready for all of them' : `${done} of ${questions.length} ready`}</h4>
              <p className="prep-hint">
                {done === questions.length ? 'Read your notes once more on the day, and get some sleep.' : 'Another round covers only the ones you’re not ready for.'}
              </p>
              <div className="prep-rate">
                <button type="button" className="btn btn-quiet" onClick={() => setRound(null)}>
                  Back to my notes
                </button>
                <button type="button" className="btn btn-accent" onClick={begin}>
                  {done === questions.length ? 'Go again' : 'Another round'}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="compare-verdict">
            <div>
              <strong>
                {job.title}
                {job.company && `, ${job.company}`}
              </strong>
              <p>
                {done} of {questions.length} questions ready. They’re based on this advert and your resume, so they’re likely, not certain.
              </p>
              <div className="prep-bar" aria-hidden="true">
                <i style={{ width: `${(done / questions.length) * 100}%` }} />
              </div>
            </div>
            <div className="track-adds">
              <button
                type="button"
                className="btn btn-accent"
                onClick={() => {
                  setError(null);
                  setMock(true);
                }}
              >
                Mock interview
              </button>
              <button type="button" className="btn track-ghost" onClick={begin}>
                Start practice
              </button>
              <button type="button" className="btn track-ghost" onClick={copyNotes}>
                <Copy size={15} /> Copy notes
              </button>
            </div>
          </div>

          <div className={`prep-panes${openId ? ' has-open' : ''}`}>
            <nav aria-label="Questions">
              {GROUPS.map((g) => {
                const mine = questions.filter((q) => q.group === g.id);
                return (
                  mine.length > 0 && (
                    <section key={g.id}>
                      <h4>{g.name}</h4>
                      {mine.map((q) => (
                        <button key={q.id} type="button" className="prep-row" aria-current={q === open || undefined} onClick={() => setOpenId(q.id)}>
                          <i className={isReady(q.id) ? 'is-ready' : undefined}>{isReady(q.id) && <Check size={13} strokeWidth={3} aria-label="Ready" />}</i>
                          <span>{q.question}</span>
                        </button>
                      ))}
                    </section>
                  )
                );
              })}
              <form
                className="prep-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  add();
                }}
              >
                <input className="input-base" aria-label="Add your own question" placeholder="Add your own question" maxLength={200} value={adding} onChange={(e) => setAdding(e.target.value)} />
                <button type="submit" className="btn btn-quiet" aria-label="Add question" disabled={!adding.trim()}>
                  <Plus size={16} />
                </button>
              </form>
            </nav>

            <div className="prep-detail">
              <button type="button" className="link-button prep-back" onClick={() => setOpenId(null)}>
                <ArrowLeft size={15} /> All questions
              </button>
              <h4>{open.question}</h4>
              <p>{open.why}</p>
              <label htmlFor="prep-answer">Your answer</label>
              <textarea
                id="prep-answer"
                key={open.id}
                className="textarea-base"
                rows={9}
                placeholder="Write what you’d say"
                value={answerOf(open)}
                onChange={(e) => onPrep((p) => ({ ...p, answers: { ...p.answers, [open.id]: e.target.value } }))}
              />
              <ul className="prep-checks">
                {checkAnswer(answerOf(open)).map((c) => (
                  <li key={c.text} className={c.good ? 'is-good' : undefined}>
                    {c.good ? <Check size={15} /> : <TriangleAlert size={15} />} {c.text}
                  </li>
                ))}
              </ul>
              {open.tip && <p className="prep-tip">{open.tip}</p>}
              <div className="prep-actions">
                <button type="button" className={isReady(open.id) ? 'btn btn-quiet' : 'btn btn-primary'} aria-pressed={isReady(open.id)} onClick={() => mark(open.id, !isReady(open.id))}>
                  <Check size={16} /> {isReady(open.id) ? 'Ready' : 'Mark as ready'}
                </button>
                {open.draft && prep.answers[open.id] !== undefined && prep.answers[open.id] !== open.draft && (
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => onPrep((p) => ({ ...p, answers: Object.fromEntries(Object.entries(p.answers).filter(([id]) => id !== open.id)) }))}
                  >
                    Go back to the draft
                  </button>
                )}
                {open.id.startsWith('own-') && (
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      onPrep((p) => ({ ...p, custom: p.custom.filter((c) => `own-${c}` !== open.id) }));
                      setOpenId(null);
                    }}
                  >
                    Remove question
                  </button>
                )}
              </div>
              {aiReady(aiSettings) ? (
                <p className="prep-ai">
                  <button type="button" className="btn-secondary-sm" disabled={drafting} onClick={draftAll}>
                    {drafting ? 'Drafting…' : 'Draft all with AI'}
                  </button>{' '}
                  Sends your resume and this advert to the AI provider you chose. Answers you’ve edited stay as they are.
                </p>
              ) : (
                <p className="prep-ai">Drafts use only your resume. For fuller ones, add an AI key under AI Tailor.</p>
              )}
              <div className="prep-theirs">
                <h5>Ask them</h5>
                <ul>
                  {questionsToAsk(job).map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
};
