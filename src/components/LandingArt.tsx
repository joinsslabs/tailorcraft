import { Building2, Check, Headphones, Users } from 'lucide-react';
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

const Chip = ({ x, y, w, children, off }: { x: number; y: number; w: number; children: string; off?: boolean }) => (
  <g>
    <rect x={x} y={y} width={w} height="36" rx="8" className={off ? 'chip-off' : 'chip'} />
    <text x={x + 13} y={y + 24} fontSize="18" fontWeight="700" className={off ? 'chip-off-text' : 'chip-text'}>
      {children}
    </text>
  </g>
);

const Dots = () => (
  <g className="dots">
    {Array.from({ length: 96 }, (_, i) => (
      <circle key={i} cx={28 + (i % 12) * 54} cy={26 + Math.floor(i / 12) * 57} r="2" />
    ))}
  </g>
);

export const CompareArt = () => (
  <svg className="art-svg on-brand" viewBox="0 0 650 450" role="img" aria-label="Skills in a payroll job post joined by lines to the same skills on a resume. SAP is missing.">
    <Dots />
    <Sheet x={36} y={34} w={236} h={382} />
    <rect x="58" y="56" width="42" height="42" rx="9" className="brandfill" />
    <path d="M69 88V70l10-6 10 6v18zM76 88v-8h6v8z" fill="#fff" fillRule="evenodd" />
    <T x={112} y={75} size={19} bold>Payroll Officer</T>
    <Rows x={112} y={86} widths={[84]} />
    <T x={58} y={138} size={15} fill="#596176">Must have</T>
    <Chip x={58} y={150} w={116}>Budgeting</Chip>
    <Chip x={58} y={198} w={84}>Payroll</Chip>
    <Chip x={58} y={246} w={72}>Excel</Chip>
    <T x={58} y={314} size={15} fill="#596176">Nice to have</T>
    <Chip x={58} y={326} w={66} off>SAP</Chip>
    <Rows x={58} y={380} widths={[184, 130]} gap={12} />

    <Sheet x={378} y={34} w={236} h={382} />
    <Photo x={422} y={78} r={24} who={4} id="photo-a" />
    <T x={456} y={74} size={19} bold>Zainab Musa</T>
    <Rows x={456} y={84} widths={[112]} />
    <path d="M400 114h192" className="rule" />
    <Rows x={400} y={128} widths={[186, 150]} />
    <Chip x={400} y={160} w={72}>Excel</Chip>
    <Rows x={482} y={175} widths={[92]} />
    <Rows x={400} y={212} widths={[176]} />
    <Chip x={400} y={230} w={116}>Budgeting</Chip>
    <Rows x={526} y={245} widths={[58]} />
    <Rows x={400} y={282} widths={[190, 120]} />
    <Chip x={400} y={314} w={84}>Payroll</Chip>
    <Rows x={494} y={329} widths={[84]} />
    <Rows x={400} y={368} widths={[180, 140]} />

    <g className="wire">
      <path d="M174 168C300 168 290 248 400 248" />
      <path d="M142 216C290 216 300 332 400 332" />
      <path d="M130 264C300 264 280 178 400 178" />
      <path d="M124 344C190 344 250 372 306 372" className="off" />
    </g>
    <g className="knot">
      {[[174, 168], [142, 216], [130, 264], [400, 248], [400, 332], [400, 178]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="6.5" />
      ))}
    </g>
    <circle cx="324" cy="372" r="19" className="chip-off" />
    <path d="M317 365l14 14M331 365l-14 14" className="cross" />
  </svg>
);

const Key = ({ x, letter, label, light }: { x: number; letter: string; label: string; light?: boolean }) => (
  <g transform={`translate(${x} 316)`}>
    <rect y="10" width="122" height="100" rx="16" className={light ? 'key-edge light' : 'key-edge'} />
    <rect width="122" height="98" rx="16" className={light ? 'key light' : 'key'} />
    <rect x="9" y="6" width="104" height="80" rx="11" fill="#fff" opacity={light ? 0.75 : 0.09} />
    <text x="61" y="52" textAnchor="middle" fontSize="40" fontWeight="800" className="key-letter" fill={light ? INK : '#fff'}>
      {letter}
    </text>
    <text x="61" y="76" textAnchor="middle" fontSize="16" fontWeight="600" fill={light ? INK : '#fff'}>
      {label}
    </text>
  </g>
);

export const ImproveArt = () => (
  <svg className="art-svg on-accent" viewBox="0 0 650 450" role="img" aria-label="A suggested edit to one line of a resume, with an Accept key and a Reject key">
    <Dots />
    <g className="under">
      <rect x="92" y="52" width="470" height="220" rx="12" transform="rotate(4 327 162)" />
      <rect x="92" y="48" width="470" height="220" rx="12" transform="rotate(1.5 327 158)" />
    </g>
    <g transform="rotate(-2 320 160)">
      <Sheet x={78} y={36} w={490} h={238} />
      <T x={108} y={76} size={20} bold>Customer Support Lead</T>
      <Rows x={108} y={88} widths={[150]} />
      <rect x="440" y="56" width="104" height="32" rx="8" fill="#dff5ea" />
      <T x={452} y={78} size={17} bold fill="#04603f">+6 match</T>
      <path d="M108 112h436" className="rule" />
      <circle cx="113" cy="143" r="4" className="brandfill" />
      <T x={130} y={150} size={22}>Trained 12 new starters</T>
      <rect x="366" y="130" width="156" height="27" rx="4" fill="#fdeef0" />
      <T x={371} y={150} size={22} fill="#b8233f">on the system</T>
      <path d="M369 144h148" stroke="#b8233f" strokeWidth="2" />
      <rect x="126" y="166" width="338" height="30" rx="4" fill="#cdeedd" />
      <T x={131} y={188} size={22} bold fill="#04603f">on Salesforce and our helpdesk</T>
      <circle cx="113" cy="224" r="4" className="brandfill" />
      <Rows x={130} y={221} widths={[380, 260]} gap={18} />
    </g>
    <g transform="translate(560 214) rotate(38)">
      <path d="M-11-118h22V20h-22z" className="brandfill" />
      <path d="M3-118h8V20H3z" fill="#000" opacity=".22" />
      <path d="M-11-130a4 4 0 0 1 4-4H7a4 4 0 0 1 4 4v12h-22z" fill="#ff9d85" />
      <path d="M-11-120h22v8h-22z" fill="#d5d9e8" />
      <path d="M-11 20h22L0 48z" fill="#f3d2ac" />
      <path d="M-4.5 37h9L0 48z" fill="#151b2e" />
    </g>
    <Key x={190} letter="A" label="Accept" />
    <Key x={338} letter="R" label="Reject" light />
  </svg>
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

const JOBS = [
  { title: 'Customer Success Manager', place: 'Remote, Nigeria', score: 81, icon: Users, skills: ['Onboarding', 'Renewals', 'CRM'] },
  { title: 'Account Manager', place: 'Remote, anywhere', score: 67, icon: Building2, skills: ['Accounts', 'Reporting'] },
  { title: 'Support Team Lead', place: 'Remote, Kenya', score: 54, icon: Headphones, skills: ['Helpdesk', 'Coaching'] },
];

export const ApplyArt = () => (
  <div
    className="art-apply"
    role="img"
    aria-label="Example: jobs ranked by match, beside an application form that has been filled in for review"
  >
    <div className="art-jobs" aria-hidden="true">
      {JOBS.map(({ title, place, score, icon: Icon, skills }) => (
        <div key={title} className="art-job-card">
          <span className="art-job-icon">
            <Icon size={24} />
          </span>
          <div>
            <strong>{title}</strong>
            <span>{place}</span>
            <ul>
              {skills.map((s) => (
                <li key={s}>
                  <Check size={13} strokeWidth={3.5} /> {s}
                </li>
              ))}
            </ul>
          </div>
          <svg className="art-dial" viewBox="0 0 80 80">
            <circle cx="40" cy="40" r="33" pathLength="100" />
            <circle cx="40" cy="40" r="33" pathLength="100" strokeDasharray={`${score} 100`} transform="rotate(-90 40 40)" />
            <text x="40" y="47" textAnchor="middle">
              {score}%
            </text>
          </svg>
        </div>
      ))}
    </div>
    <div className="art-form" aria-hidden="true">
      <header>
        <svg viewBox="0 0 64 64">
          <Photo x={32} y={32} r={32} who={2} id="photo-c" />
        </svg>
        <div>
          <strong>Application form</strong>
          <span>Customer Success Manager</span>
        </div>
      </header>
      {[
        ['Full name', 'Tunde Adeyemi'],
        ['Notice period', '4 weeks'],
        ['Relevant experience', 'I looked after 40 accounts and kept 94% of them.'],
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
);
