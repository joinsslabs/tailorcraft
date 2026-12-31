import React from 'react';

/** A sharp-pointed A whose crossbar is a tick: the application that gets a yes. */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="10" fill="#0f3b31" />
    <path d="M23 5 40 42H31.500L23 22 14.500 42H6Z" fill="#f4f7f4" />
    <path d="M15 27.500 22.500 35 41 16" fill="none" stroke="#0f3b31" strokeWidth="8.500" />
    <path d="M15 27.500 22.500 35 41 16" fill="none" stroke="#f6be1a" strokeWidth="5.500" />
  </svg>
);

export const Logo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <span className="logo">
    <LogoMark size={size} />
    <span className="logo-word">ApplySharp</span>
  </span>
);
