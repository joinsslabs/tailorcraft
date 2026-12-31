import { Check, FileText, Mail } from 'lucide-react';
import type { ReactNode } from 'react';

/** Pictures on the landing page. The people, jobs and scores in them are made up. */
function Art({ label, className, children }: { label: string; className: string; children: ReactNode }) {
  return (
    <div className={`art ${className}`} role="img" aria-label={label}>
      <div aria-hidden="true">{children}</div>
    </div>
  );
}

function Ring({ percent }: { percent: number }) {
  return (
    <svg className="art-ring" viewBox="0 0 400 400">
      <circle cx="200" cy="200" r="168" pathLength="100" />
      <circle cx="200" cy="200" r="168" pathLength="100" strokeDasharray={`${percent} 100`} />
    </svg>
  );
}

const Lines = ({ widths }: { widths: number[] }) => (
  <>
    {widths.map((w, i) => (
      <i key={i} className="art-line" style={{ width: `${w}%` }} />
    ))}
  </>
);

export const HeroArt = () => (
  <Art className="art-hero" label="Example: a resume with matching skills highlighted, scoring 82% against a data analyst job">
    <Ring percent={82} />
    <div className="art-sheet art-resume">
      <strong>Amara Bello</strong>
      <span>Data Analyst, Lagos</span>
      <h4>Experience</h4>
      <p>
        Built <mark>SQL</mark> reports that cut month-end close from five days to two.
      </p>
      <p>
        Ran weekly <mark>stakeholder</mark> reviews with finance and sales.
      </p>
      <Lines widths={[94, 72]} />
      <h4>Skills</h4>
      <p>
        <mark>Power BI</mark>, <mark>Excel</mark>, Python, <mark>forecasting</mark>
      </p>
      <Lines widths={[88, 96, 60]} />
    </div>
    <div className="art-sheet art-job">
      <strong>Senior Data Analyst</strong>
      <ul>
        {['SQL', 'Power BI', 'Forecasting'].map((s) => (
          <li key={s}>
            <Check size={15} strokeWidth={3.5} /> {s}
          </li>
        ))}
        <li className="off">Snowflake</li>
      </ul>
    </div>
    <div className="art-score">
      82<small>%</small>
    </div>
  </Art>
);

export const CompareArt = () => (
  <Art className="art-compare" label="Words in a job post joined by lines to the same words on a resume">
    <svg viewBox="0 0 520 360" preserveAspectRatio="none">
      <path d="M215 92C265 92 255 150 305 150" />
      <path d="M215 150C265 150 255 236 305 236" />
      <path d="M215 208C265 208 255 92 305 92" />
      <path className="off" d="M215 266C250 266 250 300 262 300" />
    </svg>
    <div className="art-sheet">
      <strong>The job</strong>
      {['Budgeting', 'Payroll', 'Excel'].map((s) => (
        <b key={s}>{s}</b>
      ))}
      <b className="off">SAP</b>
    </div>
    <div className="art-sheet">
      <strong>Your resume</strong>
      {['Excel', 'Budgeting'].map((s) => (
        <b key={s}>{s}</b>
      ))}
      <Lines widths={[80]} />
      <b>Payroll</b>
      <Lines widths={[92, 64]} />
    </div>
  </Art>
);

export const ImproveArt = () => (
  <Art className="art-improve" label="A suggested edit with keys to accept or reject it">
    <div className="art-sheet" />
    <div className="art-sheet" />
    <div className="art-sheet">
      <p>
        Trained 12 new starters <del>on the system</del> <ins>on Salesforce and our onboarding steps</ins>.
      </p>
    </div>
    <kbd>
      A<small>Accept</small>
    </kbd>
    <kbd>
      R<small>Reject</small>
    </kbd>
  </Art>
);

export const ExportArt = () => (
  <Art className="art-export" label="A resume in PDF and Word with a matching cover letter">
    <div className="art-sheet">
      <Mail size={26} />
      <strong>Cover letter</strong>
      <Lines widths={[90, 96, 84, 92, 50]} />
    </div>
    <div className="art-sheet">
      <FileText size={26} />
      <strong>Word</strong>
      <Lines widths={[70, 94, 88, 96, 62]} />
    </div>
    <div className="art-sheet">
      <FileText size={26} />
      <strong>PDF</strong>
      <Lines widths={[60, 96, 90, 82, 94, 70]} />
      <em>Fits one page</em>
    </div>
  </Art>
);

const JOBS: [string, string, number][] = [
  ['Customer Success Manager', 'Remote, Nigeria', 81],
  ['Account Manager', 'Remote, anywhere', 67],
  ['Support Team Lead', 'Remote, Kenya', 54],
];

export const ApplyArt = () => (
  <Art className="art-apply" label="Example: jobs ranked by match, beside an application form that has been filled in for review">
    <div className="art-jobs">
      {JOBS.map(([title, place, score]) => (
        <div key={title} className="art-sheet">
          <div>
            <strong>{title}</strong>
            <span>{place}</span>
          </div>
          <b>{score}%</b>
        </div>
      ))}
    </div>
    <div className="art-sheet art-form">
      <strong>Application form</strong>
      {[
        ['Full name', 'Tunde Adeyemi'],
        ['Notice period', '4 weeks'],
        ['Relevant experience', 'I looked after 40 accounts and kept 94% of them.'],
      ].map(([k, v]) => (
        <label key={k}>
          {k}
          <span>{v}</span>
        </label>
      ))}
      <em>Filled for you. You check it and press submit.</em>
    </div>
  </Art>
);
