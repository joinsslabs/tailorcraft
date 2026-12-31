import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bookmark, Check, ExternalLink, MapPin, Search, X } from 'lucide-react';
import { newPreparation } from '../engine/applyAssistant';
import { assessJob, COUNTRIES, markSkills, searchSimilarRoles, suggestedSearches, type DiscoveredJob, type JobListing } from '../engine/jobFinder';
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
  /** Jobs saved or being prepared, which outlive the search that found them. */
  kept: JobListing[];
  onKeep: (update: (prev: JobListing[]) => JobListing[]) => void;
  onFind: (find: FindState) => void;
  onDetails: (details: ApplicantDetails) => void;
  onPreps: (update: (prev: Preparation[]) => Preparation[]) => void;
  onClose: () => void;
  onLoadRole: (job: DiscoveredJob) => void;
  onTrack: (job: DiscoveredJob, applied: boolean, resume: ResumeData) => void;
  onNotify: (msg: string) => void;
}

const MAX_PREPS = 20;
const MAX_KEPT = 60;

const STATUS = { draft: 'Started', applied: 'Applied', interviewing: 'Interviewing', offer: 'Offer' };

const listing = ({ id, title, company, location, url, description, source, sourceUrl, salary, remote, visa, visaNote, postedAt, relevance }: JobListing): JobListing => ({
  id, title, company, location, url, description, source, sourceUrl, salary, remote, visa, visaNote, postedAt, relevance,
});

const fitOf = (score: number | null) =>
  score === null
    ? { level: 'none', label: 'Too little detail to score' }
    : score >= 60
      ? { level: 'high', label: 'Strong match' }
      : score >= 35
        ? { level: 'mid', label: 'Fair match' }
        : { level: 'low', label: 'Weak match' };

const JobTags = ({ job }: { job: JobListing }) =>
  (job.remote || job.visa) && (
    <span className="job-tags">
      {job.remote && <b className="tag-remote">Fully remote</b>}
      {job.visa === 'stated' && <b className="tag-visa">Visa help offered</b>}
      {job.visa === 'possible' && <b className="tag-ask">Visa possible, ask</b>}
    </span>
  );

/** Employers that hire from abroad but whose own sites can't be searched from here. */
const ELSEWHERE = [
  ['KPMG Malta', 'https://kpmgmalta.peoplehr.net/jobboard'],
  ['ASML', 'https://www.asml.com/en/careers'],
  ['Booking.com', 'https://careers.booking.com/'],
  ['Philips', 'https://www.careers.philips.com/global/en'],
  ['Emirates Group', 'https://www.emiratesgroupcareers.com/'],
];

const Dial = ({ score }: { score: number }) => (
  <svg className={`job-dial fit-${fitOf(score).level}`} viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="33" pathLength="100" />
    <circle cx="40" cy="40" r="33" pathLength="100" strokeDasharray={`${score} 100`} transform="rotate(-90 40 40)" />
    <text x="40" y="47" textAnchor="middle">
      {score}%
    </text>
  </svg>
);

/** The advert as sent starts with "Title — Company", which the page already shows. */
const advertBody = (job: JobListing) =>
  job.description.replace(/^[^\n]*\n+/, (first) => (first.startsWith(job.title) ? '' : first)).replace(/\n{3,}/g, '\n\n');

function posted(at: number): string {
  if (!at) return 'Date not given';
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
  kept,
  onKeep,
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
  const [place, setPlace] = useState<'any' | 'remote' | 'stated' | 'possible'>('any');
  const [days, setDays] = useState(0);
  const [order, setOrder] = useState<'match' | 'newest'>('match');
  const [now] = useState(() => Date.now());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [script, setScript] = useState<string | null>(null);
  const [active, setActive] = useState<DiscoveredJob | null>(null);
  const [view, setView] = useState<'find' | 'mine'>('find');
  const [openId, setOpenId] = useState<string | null>(null);
  const detail = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    api<{ script: string }>('/api/autofill-script')
      .then((r) => setScript(r.script))
      .catch((err: Error) => setError(err.message));
  }, []);

  const statusOf = (job: DiscoveredJob) => sessions.find((s) => s.jobUrl === job.url)?.status;

  const search = async (words: string, where: string) => {
    if (words.length < 2) return;
    setLoading(true);
    setError(null);
    setView('find');
    setOpenId(null);
    try {
      const jobs = await searchSimilarRoles(words, where, resume, excludedSkills);
      onFind({ query: words, country: where, jobs });
      list.current?.scrollTo(0, 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // The first visit starts with jobs for this resume rather than an empty page.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || find.jobs) return;
    started.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void search(find.query.trim(), find.country);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isKept = (job: JobListing) => kept.some((k) => k.id === job.id);
  const isStarted = (job: JobListing) => preps.some((p) => p.jobId === job.id);
  const keep = (job: DiscoveredJob) => {
    if (isKept(job)) {
      onKeep((prev) => prev.filter((k) => k.id !== job.id));
      return;
    }
    if (kept.length >= MAX_KEPT) {
      onNotify('Your list is full. Remove a job to save another.');
      return;
    }
    onKeep((prev) => [listing(job), ...prev]);
  };

  const prepare = (job: DiscoveredJob) => {
    onPreps((prev) =>
      prev.some((p) => p.jobId === job.id)
        ? prev
        : [newPreparation(job, resume, details), ...prev].slice(0, MAX_PREPS)
    );
    // Kept so it can be finished another day, after this search is gone.
    onKeep((prev) => (prev.some((k) => k.id === job.id) ? prev : [listing(job), ...prev]));
    setActive(job);
  };

  const prep = active && preps.find((p) => p.jobId === active.id);
  const { jobs } = find;
  const mine = useMemo(() => kept.map((k) => assessJob(k, resume, excludedSkills)), [kept, resume, excludedSkills]);
  const searches = suggestedSearches(resume);
  const visible = (jobs ?? [])
    .filter((j) => place === 'any' || (place === 'remote' ? j.remote : j.visa === place))
    .filter((j) => !days || now - j.postedAt <= days * 86_400_000);
  if (order === 'newest') visible.sort((a, b) => b.postedAt - a.postedAt);
  const shown = view === 'mine' ? mine : visible;
  // Wide screens always show one advert. A phone shows the list until a job is tapped.
  const open = shown.find((j) => j.id === openId) ?? shown[0];
  const openFit = open && fitOf(open.matchScore);
  const skills = open ? open.matched.length + open.missing.length : 0;

  return (
    <Modal label="Find and apply" className="modal-xl modal-finder" onClose={onClose}>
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
          <div className="finder-tabs" role="group" aria-label="Jobs to show">
            <button type="button" aria-pressed={view === 'find'} onClick={() => { setView('find'); setOpenId(null); }}>
              Find jobs
            </button>
            <button type="button" aria-pressed={view === 'mine'} onClick={() => { setView('mine'); setOpenId(null); }}>
              My jobs{kept.length > 0 && ` (${kept.length})`}
            </button>
          </div>

          {view === 'find' && (
            <>
          <form className="job-search-bar" onSubmit={(e) => { e.preventDefault(); void search(query.trim(), country); }}>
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
          {searches.length > 0 && (
            <div className="finder-ideas">
              <span>From your resume:</span>
              {searches.map((title) => (
                <button key={title} type="button" disabled={loading} aria-pressed={title === find.query} onClick={() => { setQuery(title); void search(title, country); }}>
                  {title}
                </button>
              ))}
            </div>
          )}
            </>
          )}

          {error && (
            <div className="modal-error" role="alert">
              {error}
            </div>
          )}

          {view === 'find' && !loading && jobs && jobs.length > 0 && (
            <div className="job-filters">
              <strong role="status">
                {visible.length} {visible.length === 1 ? 'job' : 'jobs'}
              </strong>
              <select className="select-sm" aria-label="Remote or visa" value={place} onChange={(e) => setPlace(e.target.value as typeof place)}>
                <option value="any">Remote or visa</option>
                <option value="remote">Fully remote</option>
                <option value="stated">Visa help offered</option>
                <option value="possible">Visa possible, ask</option>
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

          {loading && view === 'find' ? (
            <div className="finder" role="status" aria-label="Searching for jobs">
              <div className="finder-list finder-wait">
                {[0, 1, 2, 3, 4].map((n) => (
                  <i key={n} />
                ))}
              </div>
              <div className="finder-wait finder-wait-detail">
                <i />
              </div>
            </div>
          ) : !open ? (
            <div className="finder-empty">
              <h4>
                {view === 'mine' ? 'No saved jobs yet' : jobs?.length ? 'No jobs fit these filters' : jobs ? 'No matching jobs right now' : 'Search live jobs'}
              </h4>
              <p>
                {view === 'mine'
                  ? 'Save a job, or start an application, and it stays here.'
                  : jobs?.length
                    ? 'Loosen a filter to see the rest.'
                    : jobs
                      ? 'Only fully remote jobs and jobs with a visa route are shown. Try a shorter title, or any country.'
                      : 'Fully remote jobs and jobs with a visa route, scored against your resume.'}
              </p>
              {view === 'mine' ? (
                <button type="button" className="btn btn-primary" onClick={() => setView('find')}>
                  Find jobs
                </button>
              ) : (
                jobs && !jobs.length && find.country && (
                  <button type="button" className="btn btn-primary" onClick={() => { setCountry(''); void search(find.query, ''); }}>
                    Search every country
                  </button>
                )
              )}
            </div>
          ) : (
            <div className={`finder ${openId ? 'has-open' : ''}`}>
              <ul className="finder-list" ref={list}>
                {shown.map((job) => {
                  const fit = fitOf(job.matchScore);
                  const status = statusOf(job);
                  return (
                    <li key={job.id}>
                      <button
                        type="button"
                        className="job-row"
                        aria-current={job === open || undefined}
                        onClick={() => {
                          setOpenId(job.id);
                          detail.current?.scrollTo(0, 0);
                        }}
                      >
                        <span className="job-row-main">
                          <strong>{job.title}</strong>
                          <span>{job.company}</span>
                          <span className="job-row-place">
                            {job.location}
                          </span>
                          <JobTags job={job} />
                          {(status || isStarted(job) || (view === 'find' && isKept(job))) && (
                            <em>{status ? STATUS[status] : isStarted(job) ? 'Started' : 'Saved'}</em>
                          )}
                        </span>
                        <span className={`job-row-fit fit-${fit.level}`}>
                          {job.matchScore === null ? 'No score' : `${job.matchScore}%`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="finder-detail" ref={detail} tabIndex={0} role="region" aria-label="Job advert">
                <button type="button" className="link-button finder-back" onClick={() => setOpenId(null)}>
                  <ArrowLeft size={15} /> All jobs
                </button>
                <header>
                  <div>
                    <h4>{open.title}</h4>
                    <p>{open.company}</p>
                    <p className="job-facts">
                      <MapPin size={14} aria-hidden="true" /> {open.location}
                    </p>
                    <p className="job-facts">
                      {[open.salary, posted(open.postedAt)].filter(Boolean).join('. ')}. From {open.source}
                    </p>
                  </div>
                  {open.matchScore !== null && <Dial score={open.matchScore} />}
                </header>
                <JobTags job={open} />
                {open.visaNote && <p className="job-visa-note">{open.visaNote}</p>}
                <div className="finder-actions">
                  <button type="button" className="btn btn-accent" onClick={() => prepare(open)}>
                    {isStarted(open) ? (statusOf(open) && statusOf(open) !== 'draft' ? 'View application' : 'Continue applying') : 'Prepare application'}
                  </button>
                  <button type="button" className="btn btn-quiet" aria-pressed={isKept(open)} onClick={() => keep(open)}>
                    <Bookmark size={16} fill={isKept(open) ? 'currentColor' : 'none'} /> {isKept(open) ? 'Saved' : 'Save'}
                  </button>
                  <a className="btn btn-quiet" href={open.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={16} /> Original
                  </a>
                </div>
                <section className="finder-fit">
                  <h5>
                    {openFit?.label}
                    {open.matchScore !== null && `: you show ${open.matched.length} of ${skills} skills`}
                  </h5>
                  {open.warnings.map((w) => (
                    <p key={w} className="assistant-warning">
                      {w}
                    </p>
                  ))}
                  <ul>
                    {open.matched.map((t) => (
                      <li key={t} className="has">
                        <Check size={13} strokeWidth={3} aria-label="On your resume:" /> {t}
                      </li>
                    ))}
                    {open.missing.map((t) => (
                      <li key={t} className="lacks">
                        <X size={13} strokeWidth={3} aria-label="Not on your resume:" /> {t}
                      </li>
                    ))}
                  </ul>
                  {open.missing.length > 0 && (
                    <button type="button" className="link-button" onClick={() => onLoadRole(open)}>
                      Close these gaps in the editor
                    </button>
                  )}
                </section>
                <div className="finder-advert">
                  {markSkills(advertBody(open), open.matched, open.missing).map((part, i) =>
                    part.mark ? (
                      <mark key={i} className={part.mark}>
                        {part.text}
                      </mark>
                    ) : (
                      part.text
                    )
                  )}
                </div>
              </div>
            </div>
          )}
          <p className="job-credit">
            Worth checking yourself:{' '}
            {ELSEWHERE.map(([name, url], i) => (
              <React.Fragment key={name}>
                {i > 0 && ', '}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {name}
                </a>
              </React.Fragment>
            ))}
            .
            <br />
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
