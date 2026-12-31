import type { ReactNode } from 'react';

/** The night city on the landing page. Everything but the people takes its colours from the theme. */

const SHIRTS = ['#ff7d6b', '#48c9b0', '#f2a7d8', '#7fb4ff', '#ffb054'];
const SKIN = ['#8f5439', '#e8b48f', '#5e3726', '#c98b62'];
const HAIR = [
  'M-19 2a19 20 0 0 1 38 0c-8-9-30-9-38 0z',
  'M-20 24V0a20 20 0 0 1 40 0v24h-7V2c-8-7-18-7-26 0v22z',
  'M-22-3a11 11 0 0 1 6-15 16 16 0 0 1 32 0 11 11 0 0 1 6 15c-11-8-33-8-44 0z',
];

function Person({ x, y, look }: { x: number; y: number; look: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-31 60V46a31 27 0 0 1 62 0v14z" fill={SHIRTS[look % 5]} />
      <circle r="18" fill={SKIN[look % 4]} />
      <path d={HAIR[look % 3]} fill="#1a1230" />
    </g>
  );
}

/** Skyline that sits behind the page content, along the bottom edge. */
export const Skyline = () => (
  <svg className="skyline" viewBox="0 0 1440 520" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    {[
      [0, 130, 270], [140, 90, 390], [240, 150, 220], [400, 100, 340], [510, 130, 250], [650, 110, 310],
      [770, 140, 210], [920, 90, 360], [1020, 150, 260], [1180, 100, 400], [1290, 150, 290],
    ].map(([x, w, h], i) => (
      <g key={x}>
        <rect x={x} y={520 - h} width={w} height={h} className="far" />
        {Array.from({ length: 10 }, (_, k) => (
          <rect
            key={k}
            x={x + 14 + ((k * 37 + i * 13) % (w - 34))}
            y={520 - h + 20 + ((k * 53 + i * 29) % (h - 40))}
            width="8"
            height="12"
            className="glint"
          />
        ))}
      </g>
    ))}
  </svg>
);

const Lamp = ({ x, y }: { x: number; y: number }) => (
  <>
    <path d={`M${x} ${y}v22`} className="line" />
    <path d={`M${x - 19} ${y + 37}a19 16 0 0 1 38 0z`} className="shade" />
  </>
);

/** An empty desk under a lit lamp, or someone working at it. */
function Desk({ children }: { children?: ReactNode }) {
  return (
    <g className="desk">
      <rect width="158" height="162" rx="5" className="lit" />
      <path d="M54 44h50l28 84H26z" className="beam" />
      <path d="M79 0v24" className="line" />
      <path d="M54 44a25 21 0 0 1 50 0z" fill="#e8472b" />
      {children ?? <path d="M92 86h30a8 8 0 0 1 8 8v30H84V94a8 8 0 0 1 8-8z" className="chair" />}
      <path d="M14 124h130v8H14zM22 132h7v30h-7zM129 132h7v30h-7z" fill="#8a4b1f" />
      <path d="M28 90h44v30H28zM22 120h56v4H22z" className="laptop" />
      <rect x="3" y="3" width="152" height="156" rx="4" className="frame" />
    </g>
  );
}

const COLS = [30, 172, 314, 456];

export const TowerArt = () => (
  <svg
    className="tower"
    viewBox="0 0 690 800"
    role="img"
    aria-label="An office building at night. People are at work, and one brightly lit window shows an empty desk."
  >
    <path d="M604 14h76v786h-76z" className="side" />
    <path d="M0 14h604v786H0z" className="front" />
    <path d="M-10 0h700v18H-10z" className="roof" />
    {Array.from({ length: 5 }, (_, r) =>
      COLS.map((x, c) => {
        if (r === 1 && c === 1) return null;
        const y = 48 + r * 156;
        const kind = (r * 3 + c * 5) % 4;
        return (
          <g key={`${r}${c}`}>
            <rect x={x} y={y} width="118" height="122" rx="4" className={kind === 1 ? 'dark' : `on-${(r + c) % 3}`} />
            {kind !== 1 &&
              ((r + c) % 2 === 0 ? (
                <Person x={x + 59} y={y + 64} look={r * 4 + c * 3 + 1} />
              ) : (
                <>
                  <Lamp x={x + 59} y={y} />
                  <path d={`M${x + 42} ${y + 70}h34v22h-34zM${x + 16} ${y + 92}h86v6h-86z`} className="laptop" />
                </>
              ))}
            {kind !== 1 && <rect x={x} y={y + 108} width="118" height="14" className="sill" />}
          </g>
        );
      })
    )}
    <circle cx="231" cy="265" r="225" className="glow" />
    <circle cx="231" cy="265" r="150" className="glow" />
    <g transform="translate(152 184)">
      <Desk />
    </g>
  </svg>
);

/** The same window at the end of the page, with the desk taken. */
export const DeskTakenArt = () => (
  <svg
    className="tower desk-taken"
    viewBox="0 0 520 300"
    role="img"
    aria-label="The same lit window, now with someone working at the desk"
  >
    <path d="M0 0h520v300H0z" className="front" />
    <rect x="-40" y="70" width="140" height="160" rx="5" className="on-0" />
    <Person x={36} y={156} look={3} />
    <rect x="-40" y="212" width="140" height="18" className="sill" />
    <rect x="420" y="70" width="140" height="160" rx="5" className="on-1" />
    <Person x={484} y={156} look={7} />
    <rect x="420" y="212" width="140" height="18" className="sill" />
    <circle cx="260" cy="150" r="190" className="glow" />
    <g transform="translate(142 28) scale(1.5)">
      <Desk>
        <Person x={102} y={70} look={5} />
      </Desk>
    </g>
  </svg>
);
