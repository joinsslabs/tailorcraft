import { api } from './api';

export type Place = 'any' | 'remote' | 'stated' | 'possible';
export interface AlertSearch {
  q: string;
  country: string;
  place: Place;
}
export interface Alerts {
  searches: AlertSearch[];
  every: 'day' | 'week';
  /** When the next email is due, or null while alerts are off. */
  next: number | null;
  canEmail: boolean;
}

export const MAX_ALERTS = 5;
export const PLACES: Record<Place, string> = {
  any: 'Remote or visa',
  remote: 'Fully remote',
  stated: 'Visa help offered',
  possible: 'Visa possible, ask',
};

export const sameSearch = (a: AlertSearch, b: AlertSearch) =>
  a.q.toLowerCase() === b.q.toLowerCase() && a.country === b.country && a.place === b.place;

export const fetchAlerts = () => api<Alerts>('/api/alerts');
export const saveAlerts = (searches: AlertSearch[], every: Alerts['every'], on: boolean) =>
  api<Alerts>('/api/alerts', { searches, every, on, zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
export const sendSample = () => api<{ ok: true }>('/api/alerts/sample', {});

/** The search an alert email linked to. Read as the page loads, because signing in changes the address. */
let arrived: AlertSearch | null = (() => {
  const params = new URLSearchParams(window.location.search);
  const q = params.get('find')?.trim().slice(0, 100);
  const country = params.get('in') ?? '';
  const place = params.get('place') as Place;
  if (window.location.pathname !== '/app' || !q) return null;
  return { q, country: /^[A-Z]{2}$/.test(country) ? country : '', place: place in PLACES ? place : 'any' };
})();
export const arrivedSearch = () => arrived;
export const clearArrival = () => {
  arrived = null;
};
