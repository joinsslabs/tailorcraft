import React, { useMemo, useState } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import { bestFit, compare, FEW_SKILLS, skillCount, skillRows, suggestColumns, type Candidate, type Compared } from '../engine/compareJobs';
import { yearsWorked } from '../engine/jobFinder';
import type { ResumeData } from '../types';
import { Dial, fitOf, JobTags } from './JobBits';
import { Modal } from './Modal';

interface CompareModalProps {
  resume: ResumeData;
  excludedSkills: string[];
  candidates: Candidate[];
  onClose: () => void;
  onFindJobs: () => void;
  onOpen: (candidate: Candidate) => void;
}

const COLUMNS = 3;
const ROWS = 10;
const FROM = { active: 'Active job', saved: 'Saved job', found: 'From your last search' };
const nameOf = (c: Compared) => (c.job.company ? `${c.job.title}, ${c.job.company}` : c.job.title);

export const CompareModal: React.FC<CompareModalProps> = ({ resume, excludedSkills, candidates, onClose, onFindJobs, onOpen }) => {
  const all = useMemo(() => compare(candidates, resume, excludedSkills), [candidates, resume, excludedSkills]);
  const [keys, setKeys] = useState<string[]>(() => suggestColumns(all, COLUMNS));
  const [showAll, setShowAll] = useState(false);

  const columns = keys.flatMap((k) => all.find((c) => c.key === k) ?? []);
  const best = bestFit(columns);
  const active = columns.find((c) => c.from === 'active');
  const rows = skillRows(columns);
  const shared = rows.filter((r) => !r.has && r.asked.filter(Boolean).length > 1).slice(0, 3);
  const worked = yearsWorked(resume);
  const unused = all.filter((c) => !keys.includes(c.key));

  const swap = (at: number, key: string) => setKeys((prev) => prev.map((k, i) => (i === at ? key : k)));

  const verdict = () => {
    if (columns.length < 2) return 'Add another job to compare';
    if (!best) return 'These jobs are too close to call';
    if (best === active) return 'Your active job is the best fit';
    return `${nameOf(best)} is the better fit`;
  };
  const reason = () => {
    if (columns.length < 2) return 'Search for jobs or save one, and it appears here next to your active job.';
    if (!best) return 'The scores are within a few points, so let pay, location and visa decide.';
    const { matched, missing } = best.fit;
    const ahead = active && active !== best && active.fit.matchScore !== null ? `, ${best.fit.matchScore! - active.fit.matchScore} points above your active job` : '';
    return `You show ${matched.length} of the ${matched.length + missing.length} skills it asks for${ahead}.${skillCount(best) < FEW_SKILLS ? ' Its advert lists few skills, so treat the score as a rough guide.' : ''}`;
  };

  return (
    <Modal label="Compare jobs" className="compare-modal" onClose={onClose}>
      <div className="modal-header">
        <h3>Which job fits you best?</h3>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      <div className="compare-verdict">
        <div>
          <strong>{verdict()}</strong>
          <p>{reason()}</p>
          {shared.length > 0 && (
            <p>
              Missing from more than one of these jobs: <b>{shared.map((r) => r.skill).join(', ')}</b>. If you have them, add them to your resume first.
            </p>
          )}
        </div>
        <button type="button" className="btn btn-accent" onClick={onFindJobs}>
          Find better matches
        </button>
      </div>

      {columns.length > 0 && (
        <div className="compare-scroll" tabIndex={0} role="region" aria-label="Job comparison">
          <table className="compare-table">
            <thead>
              <tr>
                <td />
                {columns.map((c, i) => (
                  <th key={c.key} scope="col" className={c === best ? 'is-best' : undefined}>
                    <span className="compare-from">{c === best ? 'Best fit' : FROM[c.from]}</span>
                    {c.fit.matchScore === null ? <span className="compare-none">No score</span> : <Dial score={c.fit.matchScore} />}
                    <span className="compare-name">{c.job.title}</span>
                    {c.job.company && <span className="compare-company">{c.job.company}</span>}
                    <JobTags job={c.job} />
                    {unused.length > 0 && (
                      <select className="select-sm" aria-label={`Change job ${i + 1}`} value={c.key} onChange={(e) => swap(i, e.target.value)}>
                        <option value={c.key}>Change job</option>
                        {unused.map((o) => (
                          <option key={o.key} value={o.key}>
                            {o.fit.matchScore === null ? '' : `${o.fit.matchScore}% `}
                            {nameOf(o)}
                          </option>
                        ))}
                      </select>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Match</th>
                {columns.map((c) => (
                  <td key={c.key}>{fitOf(c.fit.matchScore).label}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Location</th>
                {columns.map((c) => (
                  <td key={c.key}>{c.job.location || 'Not listed'}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Pay</th>
                {columns.map((c) => (
                  <td key={c.key}>{c.job.salary || 'Not listed'}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">Experience</th>
                {columns.map((c) => (
                  <td key={c.key}>
                    {c.years === null ? 'Not stated' : `${c.years}+ years`}
                    {c.years !== null && worked !== null && <small>You show about {Math.round(worked)}</small>}
                  </td>
                ))}
              </tr>
              {(showAll ? rows : rows.slice(0, ROWS)).map((r) => (
                <tr key={r.skill}>
                  <th scope="row">{r.skill}</th>
                  {r.asked.map((asked, i) => (
                    <td key={columns[i].key}>
                      {!asked ? (
                        <span className="compare-off">Not asked</span>
                      ) : r.has ? (
                        <span className="compare-has">
                          <Check size={15} /> You have it
                        </span>
                      ) : (
                        <span className="compare-lacks">
                          <X size={15} /> Missing
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="compare-actions">
                <td />
                {columns.map((c) => (
                  <td key={c.key}>
                    {c.from === 'active' ? (
                      <span>Open in the editor now</span>
                    ) : (
                      <button type="button" className="btn btn-primary" onClick={() => onOpen(c)}>
                        {c.from === 'saved' && !c.key.startsWith('kept-') ? 'Open this application' : 'Tailor for this job'}
                      </button>
                    )}
                    {/^https?:/.test(c.job.url) && (
                      <a href={c.job.url} target="_blank" rel="noopener noreferrer">
                        Advert <ExternalLink size={13} />
                      </a>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
      {rows.length > ROWS && (
        <button type="button" className="compare-more" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Show fewer skills' : `Show all ${rows.length} skills`}
        </button>
      )}
    </Modal>
  );
};
