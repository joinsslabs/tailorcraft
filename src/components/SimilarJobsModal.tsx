import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { newPreparation } from '../engine/applyAssistant';
import { searchSimilarRoles, type DiscoveredJob } from '../engine/jobFinder';
import { api } from '../lib/api';
import type { AISettings, ApplicantDetails, Preparation, ResumeData, SavedSession } from '../types';
import { ApplyAssistant } from './ApplyAssistant';
import { Modal } from './Modal';

/** The parts of Find & Apply that survive closing the window. */
export interface FindState {
  query: string;
  country: string;
  jobs: DiscoveredJob[] | null;
}

interface SimilarJobsModalProps {
  resume: ResumeData;
  excludedSkills: string[];
  accentColor: string;
  aiSettings: AISettings;
  sessions: SavedSession[];
  find: FindState;
  details: ApplicantDetails;
  preps: Preparation[];
  onFind: (find: FindState) => void;
  onDetails: (details: ApplicantDetails) => void;
  onPreps: (update: (prev: Preparation[]) => Preparation[]) => void;
  onClose: () => void;
  onLoadRole: (job: DiscoveredJob) => void;
  onTrack: (job: DiscoveredJob, applied: boolean, resume: ResumeData) => void;
  onNotify: (msg: string) => void;
}

const COUNTRIES = (() => {
  const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
  const codes =
    'AE AR AT AU BE BG BR CA CH CL CO CR CZ DE DK EE EG ES FI FR GB GH GR HK HR HU ID IE IL IN IT JP KE KR LT LU LV MA MX MY NG NL NO NZ PE PH PK PL PT RO RS RW SA SE SG SI SK TH TN TR TW TZ UA UG US UY VN ZA ZM ZW';
  return codes
    .split(' ')
    .map((code) => ({ code, name: names.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name));
})();

const MAX_PREPS = 20;

function posted(at: number): string {
  const days = Math.floor((Date.now() - at) / 86_400_000);
  if (days < 1) return 'Posted today';
  if (days > 365) return 'Listed over a year ago and still open';
  return days === 1 ? 'Posted yesterday' : `Posted ${days} days ago`;
}

export const SimilarJobsModal: React.FC<SimilarJobsModalProps> = ({
  resume,
  excludedSkills,
  accentColor,
  aiSettings,
  sessions,
  find,
  details,
  preps,
  onFind,
  onDetails,
  onPreps,
  onClose,
  onLoadRole,
  onTrack,
  onNotify,
}) => {
  const [query, setQuery] = useState(find.query);
  const [country, setCountry] = useState(find.country);
  const [place, setPlace] = useState<'any' | 'remote' | 'office'>('any');
  const [days, setDays] = useState(0);
  const [order, setOrder] = useState<'match' | 'newest'>('match');
  const [now] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [script, setScript] = useState<string | null>(null);
  const [active, setActive] = useState<DiscoveredJob | null>(null);

  useEffect(() => {
    api<{ script: string }>('/api/autofill-script')
      .then((r) => setScript(r.script))
      .catch((err: Error) => setError(err.message));
  }, []);

  const statusOf = (job: DiscoveredJob) => sessions.find((s) => s.jobUrl === job.url)?.status;

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const jobs = await searchSimilarRoles(query.trim(), country, resume, excludedSkills);
      onFind({ query: query.trim(), country, jobs });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const prepare = (job: DiscoveredJob) => {
    onPreps((prev) =>
      prev.some((p) => p.jobId === job.id)
        ? prev
        : [newPreparation(job, resume, details), ...prev].slice(0, MAX_PREPS)
    );
    setActive(job);
  };

  const prep = active && preps.find((p) => p.jobId === active.id);
  const { jobs } = find;
  const visible = (jobs ?? [])
    .filter((j) => place === 'any' || j.remote === (place === 'remote'))
    .filter((j) => !days || now - j.postedAt <= days * 86_400_000);
  if (order === 'newest') visible.sort((a, b) => b.postedAt - a.postedAt);

  return (
    <Modal label="Find and apply" className="modal-xl" onClose={onClose}>
      <div className="modal-header">
        <div className="modal-title-wrap">
          <h3>Find & Apply</h3>
          <span className="pro-badge">PRO</span>
        </div>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>

      {active && prep ? (
        <ApplyAssistant
          key={active.id}
          job={active}
          resume={resume}
          excludedSkills={excludedSkills}
          accentColor={accentColor}
          aiSettings={aiSettings}
          details={{ ...details, authorized: prep.authorized, sponsorship: prep.sponsorship }}
          prep={prep}
          script={script}
          applied={['applied', 'interviewing', 'offer'].includes(statusOf(active) ?? '')}
          onDetails={({ authorized, sponsorship, notice, salary }) => {
            onDetails({ notice, salary, authorized: '', sponsorship: '' });
            onPreps((prev) =>
              prev.map((p) => (p.jobId === active.id ? { ...p, authorized, sponsorship } : p))
            );
          }}
          onPrep={(update) =>
            onPreps((prev) => prev.map((p) => (p.jobId === active.id ? update(p) : p)))
          }
          onTrack={(applied, tailored) => onTrack(active, applied, tailored)}
          onBack={() => setActive(null)}
          onNotify={onNotify}
        />
      ) : (
        <>
          <form className="job-search-bar" onSubmit={search}>
            <input
              className="input-base"
              aria-label="Job title"
              placeholder="Job title, such as Nurse or Chef"
              required
              minLength={2}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              className="input-base"
              aria-label="Where you can work from"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
            >
              <option value="">Any country</option>
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="submit" className="btn-primary-sm" disabled={loading}>
              <Search size={14} />
              <span>{loading ? 'Searching…' : 'Search'}</span>
            </button>
          </form>

          {error && (
            <div className="modal-error" role="alert">
              {error}
            </div>
          )}

          {jobs && jobs.length > 0 && (
            <div className="job-filters">
              <strong role="status">
                {visible.length} {visible.length === 1 ? 'job' : 'jobs'}
              </strong>
              <select className="select-sm" aria-label="Workplace" value={place} onChange={(e) => setPlace(e.target.value as typeof place)}>
                <option value="any">Remote or office</option>
                <option value="remote">Remote only</option>
                <option value="office">Office or hybrid</option>
              </select>
              <select className="select-sm" aria-label="Date posted" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                <option value={0}>Any date</option>
                <option value={7}>Past week</option>
                <option value={30}>Past month</option>
              </select>
              <select className="select-sm" aria-label="Order" value={order} onChange={(e) => setOrder(e.target.value as typeof order)}>
                <option value="match">Best match first</option>
                <option value="newest">Newest first</option>
              </select>
            </div>
          )}

          <div className="discovered-list">
            {!visible.length ? (
              <div className="empty-state" style={{ padding: '28px 16px' }}>
                <h3>{jobs?.length ? 'No jobs fit these filters' : jobs ? 'No matching roles right now' : 'Search live jobs'}</h3>
                <p>
                  {jobs?.length
                    ? 'Loosen a filter to see the rest.'
                    : jobs
                    ? 'Try a shorter job title, or any country.'
                    : 'Results are scored against your resume. Pick one and the apply assistant helps you tailor, answer and fill in the form.'}
                </p>
              </div>
            ) : (
              visible.map((job) => {
                const status = statusOf(job);
                return (
                  <article key={job.id} className="job-card">
                    <div>
                      <h4>{job.title}</h4>
                      <p>
                        {job.company}, {job.location}
                      </p>
                      <p className="job-facts">
                        {[job.salary, posted(job.postedAt)].filter(Boolean).join('. ')}. From{' '}
                        <a href={job.url} target="_blank" rel="noopener noreferrer">
                          {job.source}
                        </a>
                      </p>
                      {job.matched.length > 0 && (
                        <p className="job-has">You have: {job.matched.slice(0, 5).join(', ')}</p>
                      )}
                      {job.missing.length > 0 && (
                        <p className="job-lacks">Not on your resume: {job.missing.slice(0, 5).join(', ')}</p>
                      )}
                      {job.warnings.map((w) => (
                        <p key={w} className="assistant-warning">
                          {w}
                        </p>
                      ))}
                    </div>
                    <div className="job-side">
                      <span
                        className={`match-pill ${
                          job.matchScore === null
                            ? 'none'
                            : job.matchScore >= 60
                              ? 'high'
                              : job.matchScore >= 35
                                ? 'mid'
                                : 'low'
                        }`}
                      >
                        {job.matchScore === null ? 'Too little detail to score' : `${job.matchScore}% match`}
                      </span>
                      <button type="button" className="btn-primary-sm" onClick={() => prepare(job)}>
                        {status === 'draft' ? 'Continue applying' : status ? 'View application' : 'Prepare application'}
                      </button>
                      <button type="button" className="btn-secondary-sm" onClick={() => onLoadRole(job)}>
                        Open in editor
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
          <p className="job-credit">
            Jobs from employers’ own careers pages, NHS Jobs,{' '}
            <a href="https://himalayas.app" target="_blank" rel="noopener noreferrer">
              Himalayas
            </a>{' '}
            and{' '}
            <a href="https://jobicy.com" target="_blank" rel="noopener noreferrer">
              Jobicy
            </a>
            .
          </p>
        </>
      )}
    </Modal>
  );
};
