import React from 'react';

/** A T made by a needle (the stem) and the thread passing through its eye (the bar). */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="11" fill="#0f3b31" />
    <path d="M7 19.5C13 13 18 13.5 24 15.5S35 18 41 11.5" fill="none" stroke="#f6be1a" strokeWidth="4.4" strokeLinecap="round" />
    <path fillRule="evenodd" fill="#f4f7f4" d="M24 6.5c2.9 0 4.3 2.3 4.1 5.2L26.2 34 24 43l-2.2-9-1.9-22.3c-.2-2.9 1.2-5.2 4.1-5.2Zm0 4.2c-1 0-1.6 1-1.6 2.3v4.6c0 1.300.6 2.300 1.600 2.300s1.600-1 1.600-2.300V13c0-1.300-.6-2.300-1.600-2.300Z" />
    <path d="M22.400 15.100 25.600 16" stroke="#f6be1a" strokeWidth="4.400" />
  </svg>
);

export const Logo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <span className="logo">
    <LogoMark size={size} />
    <span className="logo-word">TailorCraft</span>
  </span>
);
