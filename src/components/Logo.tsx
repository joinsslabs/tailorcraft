import React from 'react';

/** The match score as a ring, with a tick inside. Same art as public/favicon.svg. */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="10" fill="#0f3b31" />
    <g fill="none">
      <circle cx="24" cy="24" r="16" stroke="#2f6656" strokeWidth="6" />
      <path d="M24 8A16 16 0 1 1 8 24" stroke="#f6be1a" strokeWidth="6" />
      <path d="M16.500 24.500 22 30 32 19" stroke="#f4f7f4" strokeWidth="5" />
    </g>
  </svg>
);

export const Logo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <span className="logo">
    <LogoMark size={size} />
    <span className="logo-word">ApplySharp</span>
  </span>
);
