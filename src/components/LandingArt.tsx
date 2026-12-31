import { useState } from 'react';
import { Calculator, Check, ChefHat, Stethoscope, Zap, type LucideIcon } from 'lucide-react';
import { LOOKS } from './looks';
import { Person } from './Person';

/** Pictures on the landing page. The people, jobs and scores in them are made up. */

const INK = '#151b2e';

const Sheet = ({ x, y, w, h, r = 0 }: { x: number; y: number; w: number; h: number; r?: number }) => (
  <g transform={r ? `rotate(${r} ${x + w / 2} ${y + h / 2})` : undefined}>
    <rect x={x + 6} y={y + 12} width={w} height={h} rx="10" className="drop" />
    <rect x={x} y={y} width={w} height={h} rx="10" fill="#fff" />
  </g>
);

const Rows = ({ x, y, widths, gap = 14, h = 6 }: { x: number; y: number; widths: number[]; gap?: number; h?: number }) => (
  <>
    {widths.map((w, i) => (
      <rect key={i} x={x} y={y + i * gap} width={w} height={h} rx={h / 2} className="row" />
    ))}
  </>
);

const T = ({ x, y, size = 18, bold, fill = INK, children }: { x: number; y: number; size?: number; bold?: boolean; fill?: string; children: string }) => (
  <text x={x} y={y} fontSize={size} fontWeight={bold ? 700 : 500} fill={fill}>
    {children}
  </text>
);

const Photo = ({ x, y, r, who, id }: { x: number; y: number; r: number; who: number; id: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <clipPath id={id}>
      <circle r={r} />
    </clipPath>
    <circle r={r} className="photo" />
    <g clipPath={`url(#${id})`}>
      <Person x={0} y={-r * 0.08} look={LOOKS[who]} scale={r / 31} />
    </g>
  </g>
);

const Dots = () => (
  <g className="dots">
    {Array.from({ length: 96 }, (_, i) => (
      <circle key={i} cx={28 + (i % 12) * 54} cy={26 + Math.floor(i / 12) * 57} r="2" />
    ))}
  </g>
);

export const ExportArt = () => (
  <svg className="art-svg on-pale" viewBox="0 0 650 450" role="img" aria-label="A one-page resume with a matching cover letter and a Word copy">
    <Dots />
    <g transform="rotate(-8 150 250)">
      <Sheet x={36} y={76} w={230} h={326} />
      <rect x="36" y="76" width="230" height="12" rx="6" className="brandfill" />
      <T x={58} y={122} size={20} bold>Cover letter</T>
      <Rows x={58} y={136} widths={[96]} />
      <T x={58} y={178} size={15}>Dear hiring team,</T>
      <Rows x={58} y={194} widths={[140, 128, 142, 118, 136, 90]} gap={17} />
      <path d="M58 340c10-26 18-24 14-4s10-16 16-14-4 16 6 12 12-16 18-10 2 12 26 4" className="ln sign" />
    </g>
    <g transform="rotate(8 500 250)">
      <Sheet x={384} y={76} w={230} h={326} />
      <rect x="384" y="76" width="230" height="12" rx="6" className="brandfill" />
      <T x={500} y={122} size={20} bold>Word</T>
      <Rows x={500} y={138} widths={[90, 70, 92]} />
      <T x={500} y={214} size={15}>Experience</T>
      <Rows x={500} y={228} widths={[94, 80, 92, 60]} gap={16} />
      <T x={500} y={318} size={15}>Skills</T>
      <Rows x={500} y={332} widths={[90, 70]} gap={16} />
    </g>
    <Sheet x={198} y={26} w={254} h={372} />
    <path d="M198 36a10 10 0 0 1 10-10h234a10 10 0 0 1 10 10v70H198z" className="brandfill" />
    <Photo x={240} y={66} r={26} who={5} id="photo-b" />
    <T x={278} y={62} size={20} bold fill="#fff">Clara Jensen</T>
    <T x={278} y={84} size={14} fill="#fff">Project Manager</T>
    <T x={218} y={134} size={15} bold>Experience</T>
    <path d="M218 142h138" className="rule" />
    <Rows x={218} y={154} widths={[100]} h={8} />
    <Rows x={218} y={171} widths={[136, 120, 130]} gap={13} />
    <Rows x={218} y={220} widths={[86]} h={8} />
    <Rows x={218} y={237} widths={[132, 138, 104]} gap={13} />
    <T x={218} y={300} size={15} bold>Education</T>
    <path d="M218 308h138" className="rule" />
    <Rows x={218} y={320} widths={[118, 90]} gap={13} />
    <path d="M370 122v220" className="rule" />
    <T x={382} y={134} size={15} bold>Skills</T>
    {[54, 40, 48, 32, 50].map((w, i) => (
      <g key={i}>
        <Rows x={382} y={150 + i * 28} widths={[40]} />
        <rect x="382" y={161 + i * 28} width="56" height="6" rx="3" className="row" />
        <rect x="382" y={161 + i * 28} width={w} height="6" rx="3" className="accentfill" />
      </g>
    ))}
    <g transform="translate(214 356)">
      <rect y="4" width="180" height="44" rx="10" className="drop" />
      <rect width="180" height="44" rx="10" className="accentfill" />
      <path d="M17 22l7 7 12-14" className="tick" />
      <text x="47" y="29" fontSize="18" fontWeight="700" className="chip-text">
        Fits one page
      </text>
    </g>
  </svg>
);

type Pick = {
  job: string;
  icon: LucideIcon;
  who: number;
  name: string;
  jobs: { title: string; place: string; score: number; skills: string[] }[];
  experience: string;
};
const PICKS: Pick[] = [
  {
    job: 'Nurse',
    icon: Stethoscope,
    who: 4,
    name: 'Amara Bello',
    jobs: [
      { title: 'Registered Nurse, Rehabilitation', place: 'Melbourne, Australia', score: 84, skills: ['Wound Care', 'Triage', 'IV Therapy'] },
      { title: 'Staff Nurse, Surgical Ward', place: 'Leeds, United Kingdom', score: 71, skills: ['Patient Care', 'Discharge Planning'] },
      { title: 'Community Nurse', place: 'Cardiff, United Kingdom', score: 58, skills: ['Care Coordination'] },
    ],
    experience: 'I look after 12 patients a shift on a surgical ward.',
  },
  {
    job: 'Chef',
    icon: ChefHat,
    who: 2,
    name: 'Tunde Adeyemi',
    jobs: [
      { title: 'Chef de Partie', place: 'Sydney, Australia', score: 79, skills: ['Food Safety', 'Stock Control', 'Pastry'] },
      { title: 'Sous Chef', place: 'Dubai, United Arab Emirates', score: 66, skills: ['Menu Planning', 'Cost Control'] },
      { title: 'Demi Chef', place: 'Paris, France', score: 61, skills: ['Food Preparation'] },
    ],
    experience: 'I run the grill section for 180 covers a night.',
  },
  {
    job: 'Electrician',
    icon: Zap,
    who: 2,
    name: 'Kofi Mensah',
    jobs: [
      { title: 'Maintenance Electrician', place: 'Manchester, United Kingdom', score: 82, skills: ['Fault Finding', 'Wiring Regulations'] },
      { title: 'Electrician', place: 'New York, United States', score: 68, skills: ['Electrical Installation', 'Power Tools'] },
      { title: 'Building Services Technician', place: 'Toronto, Canada', score: 53, skills: ['Fire Alarm Systems'] },
    ],
    experience: 'I maintain the power and lighting in 14 buildings.',
  },
  {
    job: 'Accountant',
    icon: Calculator,
    who: 4,
    name: 'Zainab Yusuf',
    jobs: [
      { title: 'Financial Accountant', place: 'Lagos, Nigeria', score: 81, skills: ['IFRS', 'Month-end Close', 'Excel'] },
      { title: 'Senior Accountant', place: 'Remote', score: 69, skills: ['General Ledger', 'Forecasting'] },
      { title: 'Payroll Accountant', place: 'Nairobi, Kenya', score: 57, skills: ['Payroll'] },
    ],
    experience: 'I close the books for three companies in five days.',
  },
];

/** The visitor picks a job and sees what a search and a filled form look like. All of it is made up. */
export function ApplyArt() {
  const [picked, setPicked] = useState(0);
  const { icon: Icon, who, name, jobs, experience } = PICKS[picked];
  return (
    <>
      <div className="find-picks" role="group" aria-label="Pick a job to see an example">
        {PICKS.map((p, i) => (
          <button key={p.job} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)}>
            {p.job}
          </button>
        ))}
      </div>
      <div className="art-apply" key={picked}>
        <div className="art-jobs">
          {jobs.map(({ title, place, score, skills }) => (
            <div key={title} className="art-job-card">
              <span className="art-job-icon">
                <Icon size={24} aria-hidden="true" />
              </span>
              <div>
                <strong>{title}</strong>
                <span>{place}</span>
                <ul>
                  {skills.map((s) => (
                    <li key={s}>
                      <Check size={13} strokeWidth={3.5} aria-hidden="true" /> {s}
                    </li>
                  ))}
                </ul>
              </div>
              <svg className="art-dial" viewBox="0 0 80 80" role="img" aria-label={`${score}% match`}>
                <circle cx="40" cy="40" r="33" pathLength="100" />
                <circle cx="40" cy="40" r="33" pathLength="100" strokeDasharray={`${score} 100`} transform="rotate(-90 40 40)" />
                <text x="40" y="47" textAnchor="middle">
                  {score}%
                </text>
              </svg>
            </div>
          ))}
        </div>
        <div className="art-form" role="img" aria-label={`Example application form for ${jobs[0].title}, filled in for review`}>
          <header>
            <svg viewBox="0 0 64 64">
              <Photo x={32} y={32} r={32} who={who} id="photo-c" />
            </svg>
            <div>
              <strong>Application form</strong>
              <span>{jobs[0].title}</span>
            </div>
          </header>
          {[
            ['Full name', name],
            ['Notice period', '4 weeks'],
            ['Relevant experience', experience],
          ].map(([k, v]) => (
            <label key={k}>
              {k}
              <span>
                {v} <Check size={18} strokeWidth={3} />
              </span>
            </label>
          ))}
          <footer>
            <em>Filled for you. Check it, then submit.</em>
            <b>Submit</b>
          </footer>
        </div>
      </div>
    </>
  );
}
