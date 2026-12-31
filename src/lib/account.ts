import { api } from './api';

export interface User {
  id: string;
  email: string;
  pro: boolean;
  subscription: { status: string | null; paidUntil: number } | null;
}

export interface Plan {
  amount: number;
  currency: string;
  interval: string;
}

export const fetchMe = () => api<{ user: User | null }>('/api/me').then((r) => r.user);

let planRequest: Promise<Plan | null> | undefined;
export const fetchPlan = () =>
  (planRequest ??= api<{ plan: Plan | null }>('/api/billing/plan').then(
    (r) => r.plan,
    () => null
  ));

export function formatPlan(plan: Plan): string {
  // Paystack amounts are in the currency's smallest unit.
  const price = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: plan.currency,
    minimumFractionDigits: plan.amount % 100 ? 2 : 0,
  }).format(plan.amount / 100);
  return `${price} billed ${plan.interval}`;
}

/** Sends the browser to Paystack's hosted checkout. */
export async function startCheckout() {
  const { url } = await api<{ url: string }>('/api/billing/checkout', {});
  window.location.assign(url);
}

export async function openBillingPortal() {
  const { url } = await api<{ url: string }>('/api/billing/manage', {});
  window.location.assign(url);
}
