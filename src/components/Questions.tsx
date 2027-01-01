import { useState, type ReactNode } from 'react';

/** Small pictures drawn in the panel's own text colour, with --pop for the part that moves. */
const Art = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 200 130" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

const QUESTIONS: { q: string; lead: string; more: string; art: ReactNode }[] = [
  {
    q: 'Where does my resume go?',
    lead: 'It stays in your browser, unless you turn on sync.',
    more: 'With Pro you can sync your devices. Your work is then locked on your device first, with a code only you have, so our server holds a copy we can’t read. Our server keeps your email address, your sign-in, your subscription status and any job alerts you set up. If you switch on the optional AI rewrite, your resume text goes to the AI provider you choose, using your own key.',
    art: (
      <Art>
        <rect x="5" y="9" width="186" height="116" rx="14" />
        <path d="M5 37h186M22 23h.1M38 23h.1M54 23h.1" />
        <g className="q-settle">
          <rect x="68" y="50" width="60" height="62" rx="6" fill="var(--pop)" stroke="none" />
          <path d="M82 68h32M82 82h32M82 96h18" stroke="var(--on-pop)" strokeWidth="5" />
        </g>
      </Art>
    ),
  },
  {
    q: 'Will this get me past every ATS?',
    lead: 'No tool can promise that.',
    more: 'The score shows how much of the job’s language appears in your resume. It isn’t a score from any employer’s system.',
    art: (
      <Art>
        <path d="M25 116a75 75 0 0 1 150 0" strokeWidth="16" opacity="0.25" />
        <path d="M25 116a75 75 0 0 1 113-65" strokeWidth="16" stroke="var(--pop)" />
        <path className="q-needle" d="M100 116V58" />
        <circle cx="100" cy="116" r="8" fill="currentColor" stroke="none" />
      </Art>
    ),
  },
  {
    q: 'Does it make things up?',
    lead: 'You decide whether each edit is true.',
    more: 'The built-in suggestions add a keyword in plain words and never invent a number or a result. AI rewrites are told not to, but check them closely. Mark a skill “Never used” and it won’t come back.',
    art: (
      <Art>
        <path d="M14 26h120M14 56h84M14 86h104M14 114h60" opacity="0.3" />
        <path className="q-draw" d="M10 56h94" stroke="var(--pop)" pathLength="1" />
        <circle cx="158" cy="86" r="34" fill="var(--pop)" stroke="none" />
        <path className="q-draw" d="M143 87l11 11 20-23" stroke="var(--on-pop)" strokeWidth="8" pathLength="1" />
      </Art>
    ),
  },
  {
    q: 'Can I cancel Pro?',
    lead: 'Yes, from the account menu at any time.',
    more: 'You keep Pro until the end of the period you’ve paid for.',
    art: (
      <Art>
        <rect x="24" y="20" width="152" height="105" rx="14" />
        <path d="M24 50h152M62 8v22M138 8v22" />
        <path className="q-draw" d="M50 74h100" stroke="var(--pop)" strokeWidth="14" pathLength="1" />
        <path className="q-draw" d="M50 102h58" stroke="var(--pop)" strokeWidth="14" pathLength="1" />
      </Art>
    ),
  },
];

export function Questions() {
  const [open, setOpen] = useState(0);
  return (
    <section className="questions">
      <h2>Before you hand over your resume</h2>
      <div className="q-panels">
        {QUESTIONS.map(({ q, lead, more, art }, i) => (
          <article key={q} className={i === open ? 'q-open' : ''}>
            <h3>
              <button type="button" aria-expanded={i === open} aria-controls={`answer-${i}`} onClick={() => setOpen(i)}>
                {q}
              </button>
            </h3>
            <div className="q-art">{art}</div>
            <div className="q-answer" id={`answer-${i}`} hidden={i !== open}>
              <p className="q-lead">{lead}</p>
              <p>{more}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
