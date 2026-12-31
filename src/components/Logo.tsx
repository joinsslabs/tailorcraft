import React from 'react';

/** A desk lamp shining on a resume. Same art as public/icons. */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="10" fill="var(--brand)" />
    <path d="M22 4h4v7h-4zM14 26h20v17H14z" fill="#fff" />
    <path d="M8 23a16 14 0 0 1 32 0z" fill="var(--accent)" />
    <path d="M18 30.5h12v3H18zM18 36.5h8v3h-8z" fill="var(--brand)" />
  </svg>
);

export const Logo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <span className="logo">
    <LogoMark size={size} />
    <span className="logo-word">TailorCraftedCV</span>
  </span>
);
