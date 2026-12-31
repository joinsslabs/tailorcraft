import { useState } from 'react';
import { Chip, Dots, Photo, Sheet, T } from './LandingArt';

/** Tap a skill to see where the job asks for it and where the resume shows it. The job and person are made up. */
const SKILLS = [
  { name: 'Payroll', wire: 'M218 148C340 148 290 250 392 250', note: 'You cover this. It’s in your Finance Assistant role.' },
  { name: 'Budgeting', wire: 'M236 222C340 222 300 326 392 326', note: 'You cover this. You planned budgets for two branches.' },
  { name: 'Excel', wire: 'M218 296C340 296 290 174 392 174', note: 'You cover this. You built Excel reports for six teams.' },
  { name: 'SAP', wire: 'M116 384C200 384 250 392 304 392', note: 'Not on your resume. Add it only if you’ve used it.', missing: true },
];

export function GapFinder() {
  const [picked, setPicked] = useState('SAP');
  const skill = SKILLS.find((s) => s.name === picked)!;
  const chip = (name: string) => ({ off: name === 'SAP', dim: name !== picked });
  return (
    <div className="gaps">
      <svg
        className="art-svg on-brand"
        viewBox="0 0 650 450"
        role="img"
        aria-label="A payroll job post beside a resume. Payroll, budgeting and Excel appear in both. SAP is only in the job post."
      >
        <Dots />
        <Sheet x={30} y={28} w={250} h={394} />
        <rect x="52" y="48" width="42" height="42" rx="9" className="brandfill" />
        <path d="M63 80V62l10-6 10 6v18zM70 80v-8h6v8z" fill="#fff" fillRule="evenodd" />
        <T x={106} y={67} size={19} bold>Payroll Officer</T>
        <T x={106} y={87} size={15} fill="#596176">Must have</T>
        <path d="M52 106h206" className="rule" />
        <T x={52} y={154}>Monthly</T>
        <Chip x={130} y={130} w={86} {...chip('Payroll')}>payroll</Chip>
        <T x={52} y={190}>for 120 staff</T>
        <T x={52} y={228}>Careful</T>
        <Chip x={122} y={204} w={112} {...chip('Budgeting')}>budgeting</Chip>
        <T x={52} y={264}>across four teams</T>
        <T x={52} y={302}>Reports in</T>
        <Chip x={146} y={278} w={70} {...chip('Excel')}>Excel</Chip>
        <path d="M52 330h206" className="rule" />
        <T x={52} y={354} size={15} fill="#596176">Nice to have</T>
        <Chip x={52} y={366} w={62} {...chip('SAP')}>SAP</Chip>

        <Sheet x={370} y={28} w={250} h={394} />
        <Photo x={416} y={70} r={24} who={4} id="photo-a" />
        <T x={450} y={67} size={19} bold>Zainab Musa</T>
        <T x={450} y={87} size={15} fill="#596176">Accra</T>
        <path d="M392 106h206" className="rule" />
        <T x={392} y={138} bold>Finance Assistant</T>
        <Chip x={392} y={156} w={70} {...chip('Excel')}>Excel</Chip>
        <T x={472} y={180}>reports for</T>
        <T x={392} y={214}>six teams</T>
        <Chip x={392} y={232} w={86} {...chip('Payroll')}>Payroll</Chip>
        <T x={488} y={256}>for 80</T>
        <T x={392} y={290}>people</T>
        <Chip x={392} y={308} w={112} {...chip('Budgeting')}>Budgeting</Chip>
        <T x={514} y={332}>for two</T>
        <T x={392} y={366}>branches</T>
        <path d="M392 382h206" className="rule" />
        <T x={392} y={406} size={15} fill="#596176">BSc Accounting</T>

        <g className="wire">
          {[...SKILLS].sort((a, b) => Number(a.name === picked) - Number(b.name === picked)).map((s) => (
            <path key={s.name} d={s.wire} className={`${s.missing ? 'off' : ''} ${s.name === picked ? '' : 'dim'}`} />
          ))}
        </g>
        <g className={picked === 'SAP' ? '' : 'dim'}>
          <circle cx="324" cy="392" r="19" className="chip-off" />
          <path d="M317 385l14 14M331 385l-14 14" className="cross" />
        </g>
      </svg>
      <div className="gaps-bar">
        <div role="group" aria-label="Skills in the job post">
          {SKILLS.map((s) => (
            <button key={s.name} type="button" className={s.missing ? 'missing' : ''} aria-pressed={s.name === picked} onClick={() => setPicked(s.name)}>
              {s.name}
            </button>
          ))}
        </div>
        <p aria-live="polite">{skill.note}</p>
      </div>
    </div>
  );
}
