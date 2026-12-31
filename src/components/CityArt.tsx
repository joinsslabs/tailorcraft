import { LOOKS } from './looks';
import { Person } from './Person';

/** The night city on the landing page. Everything but people and furniture takes its colours from the theme. */

const STARS = Array.from({ length: 70 }, (_, i) => [(i * 397) % 1440, (i * 151 + ((i * i) % 47)) % 430, i % 7 === 0 ? 2 : 1.1]).filter(
  ([x, y]) => Math.hypot(x - 560, y - 92) > 40
);

const windows = (x: number, top: number, w: number, seed: number, keep: (n: number) => boolean) => {
  let d = '';
  for (let r = 0, y = top + 16; y < 505; y += 22, r++)
    for (let c = 0, wx = x + 11; wx < x + w - 14; wx += 17, c++) if (keep((r * 7 + c * 5 + seed * 3 + r * c) % 11)) d += `M${wx} ${y}h8v11h-8z`;
  return d;
};

/** [x, width, height, roof shape] */
const BACK: [number, number, number, number][] = [
  [-20, 110, 300, 0], [80, 70, 410, 1], [160, 130, 260, 2], [300, 80, 360, 3], [390, 120, 300, 0], [520, 74, 430, 1], [604, 130, 270, 2],
  [744, 86, 380, 3], [840, 120, 290, 0], [970, 74, 440, 1], [1054, 130, 310, 2], [1194, 84, 400, 3], [1288, 170, 280, 0],
];
const FRONT: [number, number, number, number][] = [
  [-10, 150, 170, 2], [150, 100, 240, 0], [262, 140, 150, 3], [414, 92, 215, 1], [518, 150, 165, 0], [680, 110, 230, 2], [802, 140, 150, 0],
  [954, 96, 225, 3], [1062, 150, 170, 0], [1224, 100, 250, 1], [1336, 120, 180, 2],
];

function Block({ b: [x, w, h, roof], i, layer }: { b: [number, number, number, number]; i: number; layer: string }) {
  const y = 520 - h * 0.64;
  const mid = x + w / 2;
  return (
    <g>
      <path d={`M${x} ${y}h${w}v${h}h-${w}z`} className={layer} />
      <path d={`M${x + w * 0.78} ${y}h${w * 0.22}v${h}h-${w * 0.22}z`} className="shade-side" />
      {roof === 1 && <path d={`M${mid - 18} ${y}v-14h36v14zM${mid - 1.5} ${y - 14}v-34h3v34z`} className={layer} />}
      {roof === 2 && <path d={`M${x + 16} ${y}v-10h26v10zM${x + w - 40} ${y}v-6h22v6z`} className={layer} />}
      {roof === 3 && <path d={`M${mid - 13} ${y - 8}v-20l13-9 13 9v20zM${mid - 10} ${y}v-8h3v8zM${mid + 7} ${y}v-8h3v8z`} className={layer} />}
      <path d={windows(x, y, w, i, (n) => n === 1 || n === 4 || n === 6)} className="glint" />
      <path d={windows(x, y, w, i, (n) => n === 9)} className="glint warm" />
      {roof === 1 && layer === 'far' && <circle cx={mid} cy={y - 48} r="2.6" fill="#ff6a5c" />}
    </g>
  );
}

/** Sky and skyline that sit behind the page content. */
export const Skyline = () => (
  <>
    <svg className="sky" viewBox="0 0 1440 700" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      {STARS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.35 + (i % 4) * 0.15} />
      ))}
      <g className="moon" transform="translate(560 92)">
        <circle r="74" fill="#fff" opacity=".05" />
        <circle r="54" fill="#fff" opacity=".07" />
        <circle r="34" fill="#fdf3d3" />
        <path d="M10-32.5A34 34 0 0 1 10 32.5 40 40 0 0 0 10-32.5z" fill="#d9cba6" />
        <g fill="#e6d8b2">
          <circle cx="-12" cy="-9" r="6" />
          <circle cx="4" cy="12" r="8" />
          <circle cx="-16" cy="12" r="3.5" />
          <circle cx="8" cy="-14" r="3" />
        </g>
      </g>
      <g className="cloud">
        <path d="M150 118h190a20 20 0 0 0-14-34 38 38 0 0 0-70-14 26 26 0 0 0-42 12 20 20 0 0 0-64 36z" />
        <path d="M600 140h120a13 13 0 0 0-10-22 26 26 0 0 0-48-8 17 17 0 0 0-28 8 13 13 0 0 0-34 22z" />
      </g>
    </svg>
    <svg className="skyline" viewBox="0 0 1440 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {BACK.map((b, i) => (
        <Block key={i} b={b} i={i} layer="back" />
      ))}
      {FRONT.map((b, i) => (
        <Block key={i} b={b} i={i + 5} layer="far" />
      ))}
    </svg>
  </>
);

const Lamp = ({ x, warm = '#ffe9a8' }: { x: number; warm?: string }) => (
  <>
    <path d={`M${x - 15} 32h30l22 74h-74z`} fill="#fff6d6" opacity=".16" />
    <path d={`M${x} 0v17`} className="line" />
    <path d={`M${x - 16} 32c0-10 7-16 16-16s16 6 16 16z`} fill={warm} />
    <path d={`M${x + 5} 17c7 2 11 8 11 15h-8c0-6-1-11-3-15z`} fill="#120a2c" opacity=".14" />
    <path d={`M${x - 6} 32a6 5 0 0 0 12 0z`} fill="#fff" />
  </>
);

const Plant = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0-10C-3-24-14-24-15-31c9 0 14 5 15 12 0-10 2-18 9-22 4 8 0 17-5 22 4-5 9-7 14-6-2 8-9 11-15 15z" fill="#3fae85" />
    <path d="M0-10C2-20 5-28 8-38M0-10c-3-9-7-14-12-18" stroke="#25785a" strokeWidth="1.5" fill="none" />
    <path d="M-8-11H8L6 0H-6z" fill="#e8734e" />
    <path d="M-9-13H9v4H-9z" fill="#f38a66" />
  </g>
);

const Books = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0-14h5V0H0z" fill="#ff7d6b" />
    <path d="M6-17h4V0H6z" fill="#fff" />
    <path d="M11-12h6V0h-6z" fill="#48c9b0" />
    <path d="M20-15l5 1L22 0h-4z" fill="#ffb054" />
    <path d="M-3 0h32v3H-3z" className="wood" />
  </g>
);

const Laptop = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-17-23a2 2 0 0 1 2-2h30a2 2 0 0 1 2 2V-3h-34z" className="laptop" />
    <circle cy="-14" r="2.5" fill="#fff" opacity=".7" />
    <path d="M-21-3h42l-2 4h-38z" fill="#cfd3e8" />
  </g>
);

const Bench = () => (
  <>
    <path d="M0 98h118v6H0z" className="wood" />
    <path d="M0 104h118v18H0z" fill="#120a2c" opacity=".35" />
  </>
);

/** What is going on in one 118 x 122 window. */
function Room({ kind, n }: { kind: string; n: number }) {
  const who = LOOKS[n % LOOKS.length];
  const other = LOOKS[(n + 3) % LOOKS.length];
  if (kind === 'dark')
    return (
      <>
        <path d="M0 0h118v122H0z" className="dark" />
        <path d="M12 122L74 0h20L32 122zM46 122L108 0h7L53 122z" fill="#fff" opacity=".045" />
        <path d="M0 98h118v24H0z" fill="#000" opacity=".25" />
      </>
    );
  return (
    <>
      <path d="M0 0h118v122H0z" className={`on-${n % 3}`} />
      <path d="M92 0h26v122H80z" fill="#120a2c" opacity=".1" />
      {kind === 'worker' && (
        <>
          <Books x={10} y={34} />
          <rect x="84" y="14" width="24" height="18" fill="#fff" opacity=".85" />
          <path d="M87 29l6-8 4 5 3-3 5 6z" fill="#48c9b0" />
          <path d="M34 60a10 10 0 0 1 10-10h30a10 10 0 0 1 10 10v44H34z" fill="#120a2c" opacity=".35" />
          <Person x={59} y={52} look={who} scale={0.9} />
          <Bench />
          <Laptop x={54} y={98} />
          <path d="M92 88h9v10h-9zM101 90a3 3 0 0 1 0 6" fill="#fff" stroke="#fff" />
        </>
      )}
      {kind === 'meeting' && (
        <>
          <rect x="29" y="10" width="60" height="38" rx="2" fill="#fff" />
          <path d="M37 40v-9h7v9zM49 40V25h7v15zM61 40V29h7v11z" className="brandfill" />
          <path d="M73 40V18h7v22z" className="accentfill" />
          <Person x={30} y={62} look={who} scale={0.78} />
          <Person x={88} y={60} look={other} scale={0.78} />
          <Bench />
          <path d="M48 95h22l3 3H45z" fill="#fff" />
        </>
      )}
      {kind === 'lamp' && (
        <>
          <Lamp x={59} />
          <Books x={12} y={62} />
          <rect x="78" y="40" width="26" height="30" fill="#fff" opacity=".8" />
          <path d="M82 46h18M82 52h18M82 58h12" stroke="#120a2c" strokeOpacity=".4" strokeWidth="2" />
          <Bench />
          <Laptop x={50} y={98} />
          <Plant x={98} y={98} />
        </>
      )}
      {kind === 'stand' && (
        <>
          <Plant x={20} y={98} />
          <path d="M8 98h26v24H8z" className="wood" />
          <Person x={70} y={48} look={who} scale={1.05} />
          <path d="M42 112c0-14 6-22 14-26l8 9-8 27H42z" fill={who.shirt} stroke="#120a2c" strokeOpacity=".2" />
          <path d="M54 78h12v13H54zM66 81a4 4 0 0 1 0 7" fill="#fff" stroke="#fff" strokeWidth="1.5" />
          <path d="M58 74c-2-4 2-5 0-9M63 74c-2-4 2-5 0-9" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" fill="none" />
          <circle cx="59" cy="92" r="6" fill={who.skin} />
        </>
      )}
      {kind === 'blinds' && (
        <>
          <Person x={59} y={82} look={who} scale={0.95} />
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d={`M0 ${i * 7.5}h118v5H0z`} fill="#fff" opacity={0.5} />
          ))}
          <path d="M0 59h118v4H0z" fill="#fff" opacity=".8" />
          <path d="M104 0v80" stroke="#fff" strokeOpacity=".7" />
        </>
      )}
      <path d="M0 0h118v5H0zM0 0h4v122H0z" fill="#120a2c" opacity=".22" />
    </>
  );
}

/** The lit room, 158 x 162: an empty desk, or someone at it. */
function Desk({ taken }: { taken?: boolean }) {
  return (
    <>
      <path d="M-8-8h174v178H-8z" className="roof" />
      <path d="M0 0h158v162H0z" className="lit" />
      <path d="M0 134h158v28H0z" fill="#a8602c" />
      <path d="M0 134h158v3H0zM38 137l-10 25M80 137v25M122 137l10 25" stroke="#7d431b" strokeWidth="1.5" fill="#7d431b" />
      <path d="M58 40h42l42 94H16z" fill="#fff" opacity=".42" />
      <path d="M68 40h22l22 94H46z" fill="#fff" opacity=".35" />

      <rect x="10" y="16" width="32" height="26" rx="1.5" fill="#fff" />
      <path d="M13 39l8-11 6 7 4-5 8 9z" fill="#48c9b0" />
      <circle cx="33" cy="24" r="3" fill="#ff7d6b" />
      <rect x="10" y="16" width="32" height="26" rx="1.5" fill="none" stroke="#7d431b" strokeWidth="2.5" />
      <circle cx="132" cy="26" r="12" fill="#fff" stroke="#17153b" strokeWidth="2.5" />
      <path d="M132 18v8l5 4" stroke="#17153b" strokeWidth="2" fill="none" strokeLinecap="round" />
      <g transform="translate(116 66)">
        <Books x={4} y={0} />
      </g>

      <path d="M79 0v20" stroke="#17153b" strokeWidth="2.5" />
      <path d="M54 42c0-15 11-23 25-23s25 8 25 23z" fill="#e8472b" />
      <path d="M86 20c11 3 18 11 18 22H92c0-9-2-16-6-22z" fill="#b8321b" />
      <path d="M62 36c1-7 5-11 10-13" stroke="#ff9d85" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      <path d="M70 42a9 7 0 0 0 18 0z" fill="#fffbe8" />

      <path d="M62 80a9 9 0 0 1 9-9h30a9 9 0 0 1 9 9v34H62z" fill="#2747b8" />
      <path d="M102 71a9 9 0 0 1 8 9v34H99V78c0-3 1-5 3-7z" fill="#1a318a" />
      <path d="M69 78h26M69 85h26" stroke="#5a78e0" strokeWidth="2" strokeLinecap="round" />
      {!taken && <path d="M83 114h6v26h-6zM72 143h28l-3-5H75z" fill="#17153b" />}
      {taken && (
        <>
          <svg width="158" height="119" viewBox="0 0 158 119">
            <Person x={86} y={70} look={{ ...LOOKS[4], shirt: '#ff7d6b' }} scale={0.98} />
          </svg>
          <path d="M60 116c0-8 6-12 14-13l3 7-8 8zM112 116c0-8-6-12-12-13l-3 7 5 8z" fill="#ff7d6b" stroke="#120a2c" strokeOpacity=".2" />
          <circle cx="66" cy="115" r="4.5" fill={LOOKS[4].skin} />
        </>
      )}

      <path d="M10 116h138v7H10z" fill="#9a5624" />
      <path d="M10 116h138v2.5H10z" fill="#c97a3d" />
      {taken ? (
        <>
          {/* A closed front, so nothing shows under the desk once someone sits at it. */}
          <path d="M14 123h130v33H14z" fill="#8c4d1e" />
          <path d="M14 123h130v3H14z" fill="#6f3a13" />
          <path d="M14 152h130v4H14z" fill="#6f3a13" />
        </>
      ) : (
        <>
          <path d="M16 123h34v31H16z" fill="#824617" />
          <path d="M19 126h28v11H19zM19 140h28v11H19z" fill="#9a5624" />
          <path d="M29 131h8M29 145h8" stroke="#ffd9a0" strokeWidth="2" strokeLinecap="round" />
          <path d="M137 123h7v31h-7z" fill="#824617" />
        </>
      )}

      <path d="M22 91a3 3 0 0 1 3-3h36a3 3 0 0 1 3 3v23H22z" fill="#17153b" />
      <circle cx="43" cy="101" r="3.5" fill="#fff" opacity=".85" />
      <path d="M17 113h52l-2 4H19z" fill="#d9dcec" />
      <path d="M96 109h34v7H96z" fill="#17153b" />
      <text x="113" y="115" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#fff">
        You
      </text>
      <path d="M134 104h9v12h-9z" fill="#fff" />
      <path d="M143 107a3 3 0 0 1 0 6" stroke="#fff" strokeWidth="1.8" fill="none" />
      <path d="M137 101c-2-3 2-4 0-7M141 101c-2-3 2-4 0-7" stroke="#fff" strokeWidth="1.3" fill="none" opacity=".9" />
      {!taken && (
        <>
          <path d="M72 113l18-1 3 4H70z" fill="#fff" />
          <path d="M75 114.5h13" stroke="#17153b" strokeOpacity=".4" />
        </>
      )}
      <g transform="translate(148 154) scale(1.05)">
        <Plant x={0} y={0} />
      </g>
      <path d="M0 0h158v162H0z" className="frame" />
      <path d="M-12 166h182v8H-12z" className="ledge" />
    </>
  );
}

const ROOMS = [
  ['worker', 'blinds', 'lamp', 'stand'],
  ['meeting', '', 'dark', 'worker'],
  ['lamp', 'worker', 'stand', 'dark'],
  ['dark', 'stand', 'meeting', 'lamp'],
  ['worker', 'dark', 'blinds', 'worker'],
];
const COLS = [30, 172, 314, 456];

const Pane = ({ x, y, kind, n }: { x: number; y: number; kind: string; n: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M-5-5h128v132H-5z" className="casing" />
    <svg width="118" height="122" viewBox="0 0 118 122">
      <Room kind={kind} n={n} />
    </svg>
    <path d="M0 22h118" className="mullion" />
    <path d="M-9 125h136v7H-9z" className="ledge" />
    <path d="M-9 132h136v3H-9z" fill="#000" opacity=".3" />
  </g>
);

const Glow = ({ id }: { id: string }) => (
  <radialGradient id={id}>
    <stop offset="0.25" className="glow-stop" stopOpacity=".4" />
    <stop offset="0.6" className="glow-stop" stopOpacity=".16" />
    <stop offset="1" className="glow-stop" stopOpacity="0" />
  </radialGradient>
);

export const TowerArt = () => (
  <svg
    className="tower"
    viewBox="0 -92 690 892"
    role="img"
    aria-label="An office building at night. People are at work in the windows, and one brightly lit room has an empty desk with a name plate that says You."
  >
    <defs>
      <Glow id="glow-hero" />
    </defs>

    <g className="rooftop">
      <path d="M70 0v-20h6V0zM126 0v-20h6V0zM98 0v-20h5V0z" className="dark" />
      <path d="M60-20v-42h82v42z" className="roof" />
      <path d="M120-62h22v42h-22z" className="shade-side" />
      <path d="M54-62l47-24 47 24z" className="casing" />
      <path d="M60-50h82M60-34h82" className="mullion" />
      <path d="M250 0v-26h70V0z" className="casing" />
      <circle cx="270" cy="-13" r="9" className="dark" />
      <circle cx="300" cy="-13" r="9" className="dark" />
      <path d="M262-13h16M270-21v16M292-13h16M300-21v16" className="mullion" />
      <path d="M470 0v-44h96V0z" className="roof" />
      <path d="M540-44h26V0h-26z" className="shade-side" />
      <path d="M484 0v-32h22V0z" className="dark" />
      <path d="M462-50h112v7H462z" className="casing" />
      <path d="M619 0v-84h4V0zM607-60h28v3h-28zM611-46h20v3h-20z" className="casing" />
      <circle cx="621" cy="-86" r="12" fill="#ff6a5c" opacity=".25" />
      <circle cx="621" cy="-86" r="4.5" fill="#ff6a5c" />
      <path d="M340-2v-16h110v16M362-18v16M384-18v16M406-18v16M428-18v16" className="mullion" />
    </g>

    <path d="M604 14h76v786h-76z" className="side" />
    {[48, 204, 360, 516, 672].map((y, i) => (
      <g key={y}>
        <path d={`M618 ${y + 4}l20-3v112l-20 4zM648 ${y}l20-3v112l-20 3z`} className={i % 2 ? 'dark' : 'on-1'} />
        <path d={`M604 ${y + 142}l76-6v4l-76 6z`} className="mullion" />
      </g>
    ))}
    <path d="M0 14h604v786H0z" className="front" />
    <path d="M0 14h12v786H0zM592 14h12v786h-12zM155 14h8v786h-8zM297 14h8v786h-8zM439 14h8v786h-8z" className="pier" />
    <path d="M-10 0h700v18H-10z" className="roof" />
    <path d="M-10 0h700v4H-10z" className="casing" />
    <path d="M0 18h604v8H0z" fill="#000" opacity=".3" />

    {ROOMS.map((row, r) =>
      row.map((kind, c) => kind && <Pane key={`${r}${c}`} x={COLS[c]} y={48 + r * 156} kind={kind} n={r * 3 + c * 2 + (r > 2 ? 1 : 0)} />)
    )}
    <circle cx="231" cy="265" r="270" fill="url(#glow-hero)" className="glow" />
    <g className="desk" transform="translate(152 184)">
      <Desk />
    </g>
  </svg>
);

/** The same window at the end of the page, with the desk taken. */
export const DeskTakenArt = () => (
  <svg className="tower desk-taken" viewBox="0 0 560 360" role="img" aria-label="The same lit room, now with someone smiling at the desk">
    <defs>
      <Glow id="glow-end" />
    </defs>
    <path d="M0 0h560v360H0z" className="front" />
    <path d="M118 0h12v360h-12zM430 0h12v360h-12z" className="pier" />
    <path d="M0 0h560v14H0z" className="roof" />
    <Pane x={-32} y={42} kind="meeting" n={1} />
    <Pane x={-32} y={212} kind="lamp" n={2} />
    <Pane x={474} y={42} kind="stand" n={5} />
    <Pane x={474} y={212} kind="worker" n={3} />
    <circle cx="280" cy="180" r="270" fill="url(#glow-end)" />
    <g transform="translate(133 22) scale(1.86)">
      <Desk taken />
    </g>
  </svg>
);
