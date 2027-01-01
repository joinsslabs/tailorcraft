import type { JobListing } from '../engine/jobFinder';

/** How a match score reads, and the colour it takes. */
// oxlint-disable-next-line react/only-export-components
export const fitOf = (score: number | null) =>
  score === null
    ? { level: 'none', label: 'Too little detail to score' }
    : score >= 60
      ? { level: 'high', label: 'Strong match' }
      : score >= 35
        ? { level: 'mid', label: 'Fair match' }
        : { level: 'low', label: 'Weak match' };

export const JobTags = ({ job }: { job: Pick<JobListing, 'remote' | 'visa'> }) =>
  (job.remote || job.visa) && (
    <span className="job-tags">
      {job.remote && <b className="tag-remote">Fully remote</b>}
      {job.visa === 'stated' && <b className="tag-visa">Visa help offered</b>}
      {job.visa === 'possible' && <b className="tag-ask">Visa possible, ask</b>}
    </span>
  );

export const Dial = ({ score }: { score: number }) => (
  <svg className={`job-dial fit-${fitOf(score).level}`} viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="33" pathLength="100" />
    <circle cx="40" cy="40" r="33" pathLength="100" strokeDasharray={`${score} 100`} transform="rotate(-90 40 40)" />
    <text x="40" y="47" textAnchor="middle">
      {score}%
    </text>
  </svg>
);
