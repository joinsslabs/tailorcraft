/** The code from a friend's link, kept until this person signs in, for up to 30 days. */
const KEY = 'tailorcraftedcv:invited';
const KEEP = 30 * 86_400_000;

const params = new URLSearchParams(window.location.search);
const via = params.get('via');
let code: string | null = null;

if (via !== null) {
  // Out of the address at once, so sharing the page later doesn't pass on someone else's link.
  params.delete('via');
  const rest = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);
}
if (via && /^[a-z2-9]{10}$/.test(via)) {
  code = via;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Storage is blocked. It still counts if they sign in now.
  }
} else {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { code: string; at: number } | null;
    if (kept && Date.now() - kept.at < KEEP) code = kept.code;
    else localStorage.removeItem(KEY);
  } catch {
    // Nothing usable was kept.
  }
}

export const invitedBy = () => code;
export const clearInvited = () => {
  code = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
};
