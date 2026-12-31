import React, { useEffect, useRef } from 'react';

interface BookmarkletProps {
  href: string;
  className: string;
  onCopied: () => void;
  children: React.ReactNode;
}

/** React refuses to render javascript: links, so the address is set on the element directly. */
export const Bookmarklet: React.FC<BookmarkletProps> = ({ href, className, onCopied, children }) => {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => ref.current?.setAttribute('href', href), [href]);
  return (
    <a
      ref={ref}
      className={className}
      title="Drag this to your bookmarks bar"
      onClick={(e) => {
        e.preventDefault();
        navigator.clipboard.writeText(href).then(onCopied, () => {});
      }}
    >
      {children}
    </a>
  );
};
