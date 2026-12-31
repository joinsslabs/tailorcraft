import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Undo2 } from 'lucide-react';

/** A made-up resume that edits itself until the visitor takes over with the buttons or the A and R keys. */
const EDITS = [
  { start: 'Trained 12 new starters ', old: 'on the system', now: 'on Salesforce and our helpdesk', end: '', gain: 6, honest: true },
  { start: 'Shared weekly ', old: 'numbers', now: 'customer satisfaction reports', end: ' with managers', gain: 7, honest: true },
  { start: 'Replied to customers ', old: 'by email', now: 'by email and live chat', end: '', gain: 5, honest: false },
  { start: 'Calmed ', old: 'angry callers', now: 'angry callers through conflict resolution', end: '', gain: 8, honest: true },
];
const START_SCORE = 58;
const READ_MS = 2300;
const PRESS_MS = 260;

const stillMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function EditReel() {
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [pressed, setPressed] = useState<'A' | 'R' | null>(null);
  const [auto, setAuto] = useState(() => !stillMotion());
  const [inView, setInView] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const step = answers.length;
  const done = step === EDITS.length;
  const score = answers.reduce((sum, yes, i) => sum + (yes ? EDITS[i].gain : 0), START_SCORE);

  const answer = useCallback((yes: boolean) => {
    setPressed(yes ? 'A' : 'R');
    setAnswers((a) => (a.length < EDITS.length ? [...a, yes] : a));
  }, []);
  const take = (yes: boolean) => {
    setAuto(false);
    answer(yes);
  };
  const undo = () => {
    setAuto(false);
    setAnswers((a) => a.slice(0, -1));
  };

  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.4 });
    watcher.observe(page.current!);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!pressed) return;
    const timer = setTimeout(() => setPressed(null), PRESS_MS);
    return () => clearTimeout(timer);
  }, [pressed, step]);

  useEffect(() => {
    if (!auto || !inView) return;
    const timer = setTimeout(() => (done ? setAnswers([]) : answer(EDITS[step].honest)), done ? READ_MS * 1.6 : READ_MS);
    return () => clearTimeout(timer);
  }, [auto, inView, done, step, answer]);

  useEffect(() => {
    if (!inView) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const key = e.key.toLowerCase();
      if (key !== 'a' && key !== 'r') return;
      setAuto(false);
      answer(key === 'a');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inView, answer]);

  return (
    <section className="reel">
      <div className="reel-copy">
        <h2>Keep only what’s true</h2>
        <p>Every edit shows the exact words that change. Press A to accept or R to reject, and undo any of them.</p>
        <div className="reel-keys">
          <button type="button" className={`reel-key ${pressed === 'A' ? 'down' : ''}`} disabled={done && !auto} onClick={() => take(true)}>
            <b aria-hidden="true">A</b> Accept
          </button>
          <button type="button" className={`reel-key reel-key-r ${pressed === 'R' ? 'down' : ''}`} disabled={done && !auto} onClick={() => take(false)}>
            <b aria-hidden="true">R</b> Reject
          </button>
        </div>
        <div className="reel-tools">
          <button type="button" disabled={!step} onClick={undo}>
            <Undo2 size={18} /> Undo
          </button>
          {done && !auto ? (
            <button type="button" onClick={() => setAnswers([])}>
              <RotateCcw size={18} /> Start again
            </button>
          ) : (
            <button type="button" onClick={() => setAuto((a) => !a)}>
              {auto ? <Pause size={18} /> : <Play size={18} />} {auto ? 'Pause' : 'Play'}
            </button>
          )}
        </div>
      </div>

      <div className="reel-page" ref={page}>
        <header>
          <div>
            <strong>Customer Support Lead</strong>
            <span>Bluebird Travel, 2021 to now</span>
          </div>
          <div className="reel-score" aria-label={`${score}% match`}>
            <b key={score}>{score}%</b>
            <span>match</span>
          </div>
        </header>
        <div className="reel-meter" aria-hidden="true">
          <i style={{ transform: `scaleX(${score / 100})` }} />
        </div>
        <ul>
          {EDITS.map((e, i) => {
            const state = i > step ? 'later' : i === step ? 'open' : answers[i] ? 'yes' : 'no';
            return (
              <li key={e.old} className={state}>
                <p>
                  {e.start}
                  {state === 'open' && (
                    <>
                      <del>{e.old}</del> <ins>{e.now}</ins>
                    </>
                  )}
                  {state === 'yes' && <mark>{e.now}</mark>}
                  {(state === 'later' || state === 'no') && e.old}
                  {e.end}
                </p>
                <span className="reel-tag">{state === 'yes' ? `+${e.gain}` : state === 'no' ? 'Kept yours' : ''}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
