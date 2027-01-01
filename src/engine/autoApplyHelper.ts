/** The auto-fill script holds no personal details. It reads them from the clipboard when clicked. */
export const buildAutoFillBookmarklet = (script: string) =>
  `javascript:${encodeURIComponent(script.replace(/\n/g, ''))}`;
