import type { Look } from './looks';

const CAP = 'M-15 1c-2-13 6-19 15-19s17 6 15 19c-2-7-5-10-9-12-6 3-14 3-17 0-2 3-3 7-4 12z';

/** A drawn person, head centred on the origin and about 100 units tall with shoulders. */
export function Person({ x, y, look, scale = 1 }: { x: number; y: number; look: Look; scale?: number }) {
  const { skin, hair, shirt, style, glasses } = look;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {style === 'afro' && <circle cy="-6" r="22" fill={hair} />}
      {style === 'long' && <path d="M-18 27c-3-12-1-20-1-29a19 19 0 0 1 38 0c0 9 2 17-1 29z" fill={hair} />}
      {style === 'bun' && <circle cy="-21" r="8" fill={hair} />}
      <path d="M-30 62V44c0-13 11-19 22-21H8c11 2 22 8 22 21v18z" fill={shirt} />
      <path d="M14 24c9 3 16 9 16 20v18H18c2-14 1-26-4-38z" fill="#120a2c" opacity=".16" />
      <path d="M-18 62V48M19 62V48" stroke="#120a2c" strokeOpacity=".25" strokeWidth="2" />
      <path d="M-6 11H6v13c-3 6-9 6-12 0z" fill={skin} />
      <path d="M-6 15c4 4 8 4 12 0v5c-4 3-8 3-12 0z" fill="#120a2c" opacity=".22" />
      <path d="M-8 23l8 9 8-9 4 2-7 13-5-5-5 5-7-13z" fill={shirt} stroke="#120a2c" strokeOpacity=".2" />
      <circle cx="-14" cy="2" r="3.4" fill={skin} />
      <circle cx="14" cy="2" r="3.4" fill={skin} />
      <path d="M-14-3a14 14 0 0 1 28 0v5c0 9-7 15-14 15S-14 11-14 2z" fill={skin} />
      <path d="M6-15c6 3 8 7 8 12v5c0 8-6 14-12 15 6-6 8-20 4-32z" fill="#120a2c" opacity=".08" />
      {style === 'beard' && <path d="M-14 1c1 5 4 6 7 5 4-2 10-2 14 0 3 1 6 0 7-5 0 12-6 18-14 18S-14 13-14 1z" fill={hair} />}
      <path d="M-8-4.5q2.5-2 5 0M3-4.5q2.5-2 5 0" className="ln" stroke={hair} strokeWidth="1.5" />
      <circle cx="-5.5" cy="0" r="1.7" fill="#1a1020" />
      <circle cx="5.5" cy="0" r="1.7" fill="#1a1020" />
      <path d="M0 1.5l1.5 4H-1" className="ln" stroke="#120a2c" strokeOpacity=".35" strokeWidth="1.2" />
      <path d="M-4.5 9q4.5 4.5 9 0" className="ln" stroke={style === 'beard' ? '#f3c9ab' : '#5a1f24'} strokeWidth="1.8" />
      {style === 'scarf' ? (
        <>
          <path
            fillRule="evenodd"
            d="M-19 4C-21-14-10-22 0-22s21 8 19 26c0 12 3 20 9 26-16 12-40 12-56 0 6-6 9-14 9-26zM-12 0c0 10 6 16 12 16s12-6 12-16c0-9-5-12-12-12s-12 3-12 12z"
            fill={hair}
          />
          <path d="M-15 17c9 9 21 8 30-1M-20 27c12 7 26 7 38 0" className="ln" stroke="#120a2c" strokeOpacity=".3" strokeWidth="1.6" />
        </>
      ) : (
        <path d={CAP} fill={hair} />
      )}
      {style === 'long' && <path d="M-15 2c0-9 5-13 12-15 6 6 12 7 18 7-1-9-7-13-15-13S-17-13-15 2z" fill={hair} />}
      {glasses && (
        <g className="ln" stroke="#1a1020" strokeWidth="1.5">
          <circle cx="-5.5" cy="0" r="4.3" />
          <circle cx="5.5" cy="0" r="4.3" />
          <path d="M-1.2-.5h2.4" />
        </g>
      )}
    </g>
  );
}
