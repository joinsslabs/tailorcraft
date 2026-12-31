import React from 'react';

/** A tower at night with one window lit. Same art as public/icons. */
export const LogoMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect width="48" height="48" rx="10" fill="var(--brand)" />
    <path d="M11 48V18L37 8v40z" fill="var(--brand-track)" />
    <path d="M16 23h7v7h-7zM16 34h7v7h-7zM26 34h7v7h-7z" fill="var(--brand)" />
    <path d="M26 19h7v11h-7z" fill="var(--accent)" />
  </svg>
);

export const Logo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <span className="logo">
    <LogoMark size={size} />
    <span className="logo-word">TailorCraftedCV</span>
  </span>
);
