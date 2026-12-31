import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, RotateCcw, Undo2, X } from 'lucide-react';

/** A quick game: say which of a job's skills you have, and see your gaps. The jobs are typical examples. */
const JOBS = [
  { title: 'Payroll Officer', skills: ['Payroll', 'Excel', 'Budgeting', 'Tax filing', 'SAP', 'Reporting'] },
  { title: 'Nurse', skills: ['Patient care', 'Triage', 'Giving medication', 'Record keeping', 'Shift handover', 'Infection control'] },
  { title: 'Web Developer', skills: ['JavaScript', 'React', 'SQL', 'Git', 'Testing', 'Cloud hosting'] },
  { title: 'Sales Manager', skills: ['Negotiation', 'CRM', 'Forecasting', 'Coaching a team', 'Reporting', 'Presenting'] },
];

const COUNT = 6;
const R = 178;
const at = (deg: number, r = R) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [210 + r * Math.cos(a), 210 + r * Math.sin(a)].map((n) => n.toFixed(1)).join(' ');
};
const arc = (i: number) => `M${at(i * 60 + 4)}A${R} ${R} 0 0 1 ${at(i * 60 + 56)}`;

const verdict = (have: number) =>
  have === COUNT ? 'Every skill covered' : have >= 4 ? 'You’re close' : have >= 2 ? 'A few gaps to close' : 'A stretch, for now';

export function GapGame({ cta }: { cta: ReactNode }) {
  const [job, setJob] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const result = useRef<HTMLDivElement>(null);
  const { title, skills } = JOBS[job];
  const done = answers.length === COUNT;
  const have = answers.filter(Boolean).length;
  const gaps = skills.filter((_, i) => answers[i] === false);

  // The answer buttons go away at the end, so move the keyboard position to the result.
  useEffect(() => {
    if (done) result.current?.focus({ preventScroll: true });
  }, [done]);

  const start = (next: number) => {
    setJob(next);
    setAnswers([]);
  };
  const answer = (yes: boolean) => setAnswers((a) => (a.length < COUNT ? [...a, yes] : a));

  return (
    <div className="game">
      <div className="game-copy">
        <h2>See the gaps in seconds</h2>
        <p>Pick a job and answer honestly. TailorCraftedCV does the same check on your real resume, for any job you paste in.</p>
        <div className="game-jobs" role="group" aria-label="Choose a job">
          {JOBS.map((j, i) => (
            <button key={j.title} type="button" aria-pressed={i === job} onClick={() => start(i)}>
              {j.title}
            </button>
          ))}
        </div>
      </div>

      <div className="game-play">
        <div className="game-ring">
          <svg viewBox="0 0 420 420" aria-hidden="true">
            {skills.map((s, i) => {
              const state = i < answers.length ? (answers[i] ? 'yes' : 'no') : i === answers.length ? 'now' : '';
              const [x, y] = at(i * 60 + 30).split(' ').map(Number);
              return (
                <g key={`${title}${s}`} className={`seg ${state}`}>
                  <path d={arc(i)} />
                  {state === 'yes' && <Check x={x - 14} y={y - 14} width={28} height={28} strokeWidth={4} />}
                  {state === 'no' && <X x={x - 13} y={y - 13} width={26} height={26} strokeWidth={4} />}
                </g>
              );
            })}
          </svg>
          {done ? (
            <div className="game-face game-pop" ref={result} tabIndex={-1}>
              <b>
                {have}
                <small>of {COUNT}</small>
              </b>
              <span>{verdict(have)}</span>
            </div>
          ) : (
            <div className="game-face" aria-live="polite">
              <span>Experience with</span>
              <strong key={`${job}-${answers.length}`} className="game-pop">
                {skills[answers.length]}?
              </strong>
              <span>
                {answers.length + 1} of {COUNT}
              </span>
            </div>
          )}
        </div>

        {done ? (
          <div className="game-end">
            <p>
              {gaps.length ? (
                <>
                  Missing for {title}: <strong>{gaps.join(', ')}</strong>
                </>
              ) : (
                <>You have what this {title} job asks for. Does your resume say so?</>
              )}
            </p>
            <div className="game-actions">
              {cta}
              <button type="button" className="game-next" onClick={() => start((job + 1) % JOBS.length)}>
                Try {JOBS[(job + 1) % JOBS.length].title}
              </button>
              <button type="button" className="game-icon" aria-label="Play this job again" onClick={() => start(job)}>
                <RotateCcw size={20} />
              </button>
            </div>
          </div>
        ) : (
          <div className="game-actions">
            <button type="button" className="game-no" onClick={() => answer(false)}>
              <X size={22} strokeWidth={3} /> Not yet
            </button>
            <button type="button" className="game-yes" onClick={() => answer(true)}>
              <Check size={22} strokeWidth={3} /> Yes
            </button>
            <button
              type="button"
              className="game-icon"
              aria-label="Undo the last answer"
              disabled={!answers.length}
              onClick={() => setAnswers((a) => a.slice(0, -1))}
            >
              <Undo2 size={20} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
