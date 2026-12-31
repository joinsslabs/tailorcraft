import React from 'react';

/** An A that is also an upward arrow, its right face lit like a sharpened edge. Same art as public/favicon.svg. */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="10" fill="#0f3b31" />
    <path d="M24 5 4.500 41H15.500L24 25Z" fill="#f4f7f4" />
    <path d="M24 5 43.500 41H32.500L24 25Z" fill="#f6be1a" />
  </svg>
);

export const Logo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <span className="logo">
    <LogoMark size={size} />
    <span className="logo-word">ApplySharp</span>
  </span>
);
