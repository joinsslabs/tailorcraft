import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Mic, MicOff, Volume2 } from 'lucide-react';
import { aiReady, askFollowUp, reviewInterview } from '../engine/aiEnhancer';
import type { PrepQuestion } from '../engine/interviewPrep';
import type { JobListing } from '../engine/jobFinder';
import { delivery, pickQuestions, plainFollowUp, plainReport, VERDICTS, type Report, type Turn } from '../engine/mockInterview';
import { resumeToPlainText } from '../engine/resumeParser';
import { canListen, canSpeak, listen, say } from '../lib/voice';
import type { AISettings, InterviewPrep, ResumeData } from '../types';

interface MockInterviewProps {
  job: JobListing;
  resume: ResumeData;
  questions: PrepQuestion[];
  prep: InterviewPrep;
  aiSettings: AISettings;
  onPrep: (update: (prev: InterviewPrep) => InterviewPrep) => void;
  onConnectAI: () => void;
  onLeave: () => void;
  onNotify: (msg: string) => void;
}

type Stage = 'setup' | 'asking' | 'answering' | 'thinking' | 'reviewing' | 'report';
type Asked = Pick<Turn, 'questionId' | 'group' | 'question' | 'followUp'>;

const MAX_KEPT = 10;
const asAsked = (q: PrepQuestion): Asked => ({ questionId: q.id, group: q.group, question: q.question, followUp: false });

export function MockInterview({ job, resume, questions, prep, aiSettings, onPrep, onConnectAI, onLeave, onNotify }: MockInterviewProps) {
  const [stage, setStage] = useState<Stage>('setup');
  const [count, setCount] = useState(5);
  const [aloud, setAloud] = useState(canSpeak);
  const [speak, setSpeak] = useState(canListen);
  const [queue, setQueue] = useState<Asked[]>([]);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [byAI, setByAI] = useState(false);
  const ai = aiReady(aiSettings);

  const quiet = useRef(() => {});
  const stopListening = useRef(() => {});
  const spoken = useRef({ since: 0, total: 0, edited: false });
  /** Goes up whenever the interview moves on, so a late reply can't land on the wrong question. */
  const step = useRef(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const hush = () => {
    quiet.current();
    stopListening.current();
    stopListening.current = () => {};
    if (spoken.current.since) spoken.current.total += Date.now() - spoken.current.since;
    spoken.current.since = 0;
    setListening(false);
  };
  useEffect(
    () => () => {
      step.current++;
      quiet.current();
      stopListening.current();
    },
    []
  );
  useEffect(() => {
    if (stage === 'asking' || stage === 'report') heading.current?.focus();
  }, [stage, asked]);

  const startListening = (before: string) => {
    setProblem(null);
    setListening(true);
    spoken.current.since = Date.now();
    if (before) spoken.current.edited = true;
    stopListening.current = listen(
      (heard) => setText([before, heard].filter(Boolean).join(' ')),
      (message) => {
        hush();
        setSpeak(false);
        setProblem(message);
        box.current?.focus();
      }
    );
  };

  const ask = async (next: Asked, useVoice = speak) => {
    const mine = ++step.current;
    setAsked(next);
    setText('');
    setStage('asking');
    spoken.current = { since: 0, total: 0, edited: false };
    if (aloud) {
      const line = say(next.question);
      quiet.current = line.stop;
      await line.done;
    }
    if (mine !== step.current) return;
    setStage('answering');
    if (useVoice) startListening('');
    else window.setTimeout(() => box.current?.focus());
  };

  const review = async (all: Turn[]) => {
    const mine = ++step.current;
    hush();
    setProblem(null);
    setAsked(null);
    if (!all.length) {
      setStage('setup');
      return;
    }
    setStage('reviewing');
    let result = plainReport(all);
    let fromAI = false;
    if (ai && all.some((t) => t.answer)) {
      try {
        result = await reviewInterview(resumeToPlainText(resume), job, all, aiSettings);
        fromAI = true;
      } catch (err) {
        if (mine === step.current) setProblem(`${err instanceof Error ? err.message : 'The AI didn’t answer.'} Here’s the basic feedback instead.`);
      }
    }
    if (mine !== step.current) return;
    setReport(result);
    setByAI(fromAI);
    setStage('report');
    return result;
  };
  const finish = async (all: Turn[]) => {
    const result = await review(all);
    if (!result) return;
    const entry = { at: Date.now(), asked: all.length, strong: result.turns.filter((t) => t.verdict === 'strong').length };
    onPrep((p) => ({ ...p, mocks: [entry, ...(p.mocks ?? [])].slice(0, MAX_KEPT) }));
  };

  const begin = (list: PrepQuestion[]) => {
    const [first, ...rest] = list.map(asAsked);
    if (!first) return;
    setTurns([]);
    setReport(null);
    setProblem(null);
    setQueue(rest);
    void ask(first);
  };

  const answer = async (said: string) => {
    if (!asked) return;
    hush();
    const mine = ++step.current;
    const { total, edited } = spoken.current;
    const turn: Turn = { ...asked, answer: said.trim(), seconds: total && !edited ? total / 1000 : null };
    const all = [...turns, turn];
    setTurns(all);
    // One follow-up at most, so the interview keeps moving.
    if (turn.answer && !turn.followUp) {
      let more = plainFollowUp(turn);
      if (ai) {
        setStage('thinking');
        try {
          more = await askFollowUp(job, all, aiSettings);
        } catch {
          // The simple follow-up already worked out will do.
        }
        if (mine !== step.current) return;
      }
      if (more) return void ask({ ...asked, question: more, followUp: true });
    }
    const [next, ...rest] = queue;
    if (!next) return void finish(all);
    setQueue(rest);
    void ask(next);
  };

  const keep = (questionId: string, better: string) => {
    const mine = prep.answers[questionId]?.trim();
    if (mine && mine !== better && !window.confirm('Replace the notes you already have for this question?')) return;
    onPrep((p) => ({ ...p, answers: { ...p.answers, [questionId]: better } }));
    onNotify('Saved to your notes for this question');
  };

  const total = new Set([...turns, ...queue, ...(asked ? [asked] : [])].map((t) => t.questionId)).size;
  const at = new Set([...turns, ...(asked ? [asked] : [])].map((t) => t.questionId)).size;
  const weak = report ? [...new Set(turns.filter((_, i) => report.turns[i].verdict !== 'strong').map((t) => t.questionId))] : [];
  const last = prep.mocks?.[report ? 1 : 0];

  return (
    <div className="prep-stage">
      <button
        type="button"
        className="link-button"
        onClick={() => {
          step.current++;
          hush();
          onLeave();
        }}
      >
        <ArrowLeft size={15} /> All questions
      </button>
      {problem && (
        <div className="modal-error" role="alert">
          {problem}
        </div>
      )}

      {stage === 'setup' && (
        <div className="prep-ask mock-setup">
          <h4>Mock interview</h4>
          <p className="prep-hint">You’ll be asked about this job and your resume, one question at a time, with follow-ups. Feedback comes at the end.</p>
          <div className="mock-options">
            <label>
              Questions
              <select className="select-sm" value={count} onChange={(e) => setCount(Number(e.target.value))}>
                <option value={3}>3, about 5 minutes</option>
                <option value={5}>5, about 10 minutes</option>
                <option value={8}>8, about 20 minutes</option>
              </select>
            </label>
            {canSpeak() && (
              <label>
                <input type="checkbox" checked={aloud} onChange={(e) => setAloud(e.target.checked)} /> Read questions aloud
              </label>
            )}
            {canListen() && (
              <label>
                <input type="checkbox" checked={speak} onChange={(e) => setSpeak(e.target.checked)} /> Answer by speaking
              </label>
            )}
          </div>
          <button type="button" className="btn btn-accent" onClick={() => begin(pickQuestions(questions, prep.ready, count))}>
            Start interview
          </button>
          {last && (
            <p className="prep-hint">
              Last time, {last.strong} of {last.asked} answers were strong.
            </p>
          )}
          <p className="mock-small">
            {canListen()
              ? 'Your browser turns speech into text, and most send the sound to their maker (such as Google or Apple) to do it. We never receive it. Untick speaking to type instead.'
              : 'This browser can’t turn speech into text, so you’ll type your answers. Chrome, Edge and Safari can listen.'}
          </p>
          <p className="mock-small">
            {ai ? (
              'Your answers, resume and this advert go to the AI provider you chose, for follow-ups and feedback.'
            ) : (
              <>
                Without AI, follow-ups and feedback use simple checks.{' '}
                <button type="button" className="link-button" onClick={onConnectAI}>
                  Connect an AI key
                </button>{' '}
                for an interviewer that responds to what you say.
              </>
            )}
          </p>
        </div>
      )}

      {asked && (stage === 'asking' || stage === 'answering' || stage === 'thinking') && (
        <div className="prep-ask">
          <p className="prep-count">{asked.followUp ? 'Follow-up' : `Question ${at} of ${total}`}</p>
          <h4 ref={heading} tabIndex={-1}>
            {asked.question}
          </h4>
          {stage === 'asking' && (
            <>
              <span className="mock-voice" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              <button type="button" className="link-button" onClick={() => quiet.current()}>
                Skip to my answer
              </button>
            </>
          )}
          {stage === 'thinking' && (
            <p className="prep-hint" role="status">
              Thinking about your answer…
            </p>
          )}
          {stage === 'answering' && (
            <>
              <p className="prep-hint" role="status">
                {listening ? 'Listening. Take your time.' : speak ? 'The microphone is off.' : 'Type it the way you’d say it.'}
              </p>
              <textarea
                ref={box}
                className="textarea-base"
                rows={6}
                aria-label="Your answer"
                placeholder={listening ? 'Your words appear here' : 'Your answer'}
                value={text}
                onChange={(e) => {
                  if (listening) hush();
                  spoken.current.edited = true;
                  setText(e.target.value);
                }}
              />
              <div className="prep-rate">
                {canListen() && (
                  <button
                    type="button"
                    className="btn btn-quiet"
                    onClick={() => {
                      if (listening) return hush();
                      setSpeak(true);
                      startListening(text.trim());
                    }}
                  >
                    {listening ? <MicOff size={16} /> : <Mic size={16} />} {listening ? 'Pause' : 'Speak'}
                  </button>
                )}
                {canSpeak() && !listening && (
                  <button type="button" className="btn btn-quiet" onClick={() => (quiet.current = say(asked.question).stop)}>
                    <Volume2 size={16} /> Hear it again
                  </button>
                )}
                <button type="button" className="btn btn-accent" disabled={!text.trim()} onClick={() => void answer(text)}>
                  Done
                </button>
              </div>
              <div className="mock-exits">
                <button type="button" className="link-button" onClick={() => void answer('')}>
                  Skip
                </button>
                <button type="button" className="link-button" onClick={() => void finish(text.trim() ? [...turns, { ...asked, answer: text.trim(), seconds: null }] : turns)}>
                  End interview
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {stage === 'reviewing' && (
        <div className="prep-ask">
          <h4>That’s the interview</h4>
          <p className="prep-hint" role="status">
            Reading back through your answers…
          </p>
        </div>
      )}

      {stage === 'report' && report && (
        <div className="mock-report">
          <div className="compare-verdict">
            <div>
              <strong ref={heading as React.RefObject<HTMLElement>} tabIndex={-1}>
                {report.turns.filter((t) => t.verdict === 'strong').length} of {turns.length} answers were strong
              </strong>
              <p>
                {report.summary}
                {last && ` Last time it was ${last.strong} of ${last.asked}.`}
              </p>
            </div>
            <div className="track-adds">
              {weak.length > 0 && (
                <button type="button" className="btn btn-accent" onClick={() => begin(questions.filter((q) => weak.includes(q.id)))}>
                  Practise the weak ones
                </button>
              )}
              <button type="button" className={weak.length ? 'btn track-ghost' : 'btn btn-accent'} onClick={() => setStage('setup')}>
                New interview
              </button>
            </div>
          </div>
          <ol>
            {turns.map((t, i) => {
              const f = report.turns[i];
              return (
                <li key={`${t.questionId}-${i}`} className={t.followUp ? 'is-follow' : undefined}>
                  <div className="mock-top">
                    <h5>
                      {t.followUp && <small>Follow-up</small>} {t.question}
                    </h5>
                    <b className={f.verdict === 'strong' ? 'is-strong' : undefined}>
                      {f.verdict === 'strong' && <Check size={14} strokeWidth={3} />} {t.answer ? VERDICTS[f.verdict] : 'Skipped'}
                    </b>
                  </div>
                  {f.good && <p>{f.good}</p>}
                  {f.fix && (
                    <p>
                      {f.quote && <q>{f.quote}</q>} <strong>{f.fix}</strong>
                    </p>
                  )}
                  {delivery(t).map((d) => (
                    <p key={d.text} className="mock-note">
                      {d.text}.
                    </p>
                  ))}
                  {f.better && (
                    <div className="mock-better">
                      <p>{f.better}</p>
                      {!t.followUp && (
                        <button type="button" className="link-button" onClick={() => keep(t.questionId, f.better)}>
                          Save to my notes
                        </button>
                      )}
                    </div>
                  )}
                  {t.answer && (
                    <details>
                      <summary>What you said</summary>
                      <p>{t.answer}</p>
                      {!t.followUp && (
                        <button type="button" className="link-button" onClick={() => keep(t.questionId, t.answer)}>
                          Use this as my notes
                        </button>
                      )}
                    </details>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mock-small">
            {byAI ? 'This feedback was written by AI and can be wrong. Only say what’s true for you.' : 'This feedback comes from simple checks: whether you gave an example, a result and your own part.'} Your answers aren’t kept once you leave, unless you save them to your notes.
          </p>
        </div>
      )}
    </div>
  );
}
