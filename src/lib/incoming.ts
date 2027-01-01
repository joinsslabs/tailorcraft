import { readIncoming, type IncomingJob } from '../engine/saveJob';

const take = () => {
  const job = window.location.pathname === '/app' ? readIncoming(window.location.hash) : null;
  // Taken out of the address at once, so a reload or a shared link doesn't bring it back.
  if (window.location.hash.startsWith('#save=')) window.history.replaceState(null, '', window.location.pathname);
  return job;
};

/** Read as the page loads and kept in memory, because someone signed out has to sign in first. */
let arrived: IncomingJob | null = take();
export const arrivedJob = () => arrived;
export const clearArrivedJob = () => {
  arrived = null;
};
