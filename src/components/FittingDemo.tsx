import { useMemo, useState } from 'react';
import { analyzeResumeAgainstJD } from '../engine/analyzer';
import type { ResumeData, TailorSuggestion } from '../types';
import { DiffView } from './DiffView';

const JOB = `Operations Analyst
Required
- Strong SQL for weekly branch reporting
- Stakeholder management across two regions
- Data governance for shared dashboards
Preferred
- Agile delivery, with work tracked in Jira`;

const RESUME: ResumeData = {
  name: 'Sample resume',
  headline: 'Operations Associate',
  email: '',
  phone: '',
  location: '',
  links: [],
  summary: '',
  skills: [{ id: 's', category: 'Skills', items: ['SQL', 'Excel'] }],
  experience: [
    {
      id: 'e',
      role: 'Operations Associate',
      company: 'Harbour Foods',
      location: '',
      startDate: '',
      endDate: '',
      bullets: [
        { id: 'b1', text: 'Coordinated a new stock system rollout with the team at 12 sites' },
        { id: 'b2', text: 'Documented supplier records and the monthly audit workflow for finance' },
        { id: 'b3', text: 'Built weekly SQL reports used by 40 branch managers' },
      ],
    },
  ],
  education: [],
  projects: [],
};

function apply(resume: ResumeData, s: TailorSuggestion): ResumeData {
  const next = structuredClone(resume);
  if (s.type === 'add_skill') next.skills[0].items.push(s.afterText);
  const bullet = next.experience[0].bullets.find((b) => b.id === s.targetBulletId);
  if (bullet) bullet.text = s.afterText;
  return next;
}

/** The hero demo runs the product's own scoring engine on a small sample. */
export function FittingDemo() {
  const [resume, setResume] = useState(RESUME);
  const [declined, setDeclined] = useState<string[]>([]);
  const analysis = useMemo(
    () => analyzeResumeAgainstJD(resume, JOB, new Map(), declined),
    [resume, declined]
  );
  // Show a rewrite where there is one, otherwise the plain skill addition.
  const keyword = analysis.suggestions[0]?.keyword;
  const options = analysis.suggestions.filter((s) => s.keyword === keyword);
  const current = options.find((s) => s.type === 'rewrite_bullet') ?? options[0];
  const score = analysis.atsScore;

  return (
    <div className="fitting">
      <div className="fitting-sheets">
        <div className="fitting-job">
          <h2>The job asks for</h2>
          <ul>
            {[...analysis.keywords]
              .sort((a, b) => a.term.localeCompare(b.term))
              .map((k) => (
                <li key={k.id} className={k.presentInResume ? 'on' : ''}>
                  {k.term}
                  <span>{k.presentInResume ? 'on your resume' : declined.includes(k.term) ? 'left out' : 'missing'}</span>
                </li>
              ))}
          </ul>
        </div>
        <div className="fitting-edit" aria-live="polite">
          {current ? (
            <>
              <h2>{current.type === 'add_skill' ? 'Add to skills' : 'Suggested edit'}</h2>
              {current.type === 'add_skill' ? (
                <div className="diff-box">
                  {resume.skills[0].items.join(', ')},{' '}
                  <span className="diff-added">{current.afterText}</span>
                </div>
              ) : (
                <DiffView before={current.beforeText ?? ''} after={current.afterText} />
              )}
              <div className="fitting-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setResume(apply(resume, current))}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => setDeclined([...declined, current.keyword])}
                >
                  Not true of me
                </button>
              </div>
            </>
          ) : (
            <>
              <h2>Fitted</h2>
              <p>
                {declined.length
                  ? `You left out ${declined.join(' and ')}. An honest ${score}% beats a claim you can’t back up.`
                  : 'Every edit was your call, and each one is on the page.'}
              </p>
              <div className="fitting-actions">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setResume(RESUME);
                    setDeclined([]);
                  }}
                >
                  Start over
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <Tape score={score} />
    </div>
  );
}

function Tape({ score }: { score: number }) {
  return (
    <div className="tape" role="img" aria-label={`Keyword match ${score} percent`}>
      <div className="tape-scale" aria-hidden="true">
        {Array.from({ length: 11 }, (_, i) => (
          <span key={i} style={{ left: `${i * 10}%` }}>
            {i * 10}
          </span>
        ))}
        <div className="tape-pin" style={{ left: `${score}%` }}>
          <b>{score}%</b>
        </div>
      </div>
    </div>
  );
}
