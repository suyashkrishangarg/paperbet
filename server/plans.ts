/**
 * Pro pass plans. One-time passes, no auto-renewal. Amounts are in the currency's smallest unit (paise, cents).
 * Visitors in India pay in rupees; everyone else pays in US dollars (needs Razorpay international payments
 * switched on, then PASS_INTERNATIONAL=true). Shared by the server, the app and the prerendered pricing page.
 */
export type Region = 'IN' | 'INTL';
export type PlanId = 'week' | 'month';
export interface Plan { id: PlanId; region: Region; currency: 'INR' | 'USD'; amount: number; days: number }

export const PLANS: Plan[] = [
  { id: 'week', region: 'IN', currency: 'INR', amount: 1000, days: 7 },
  { id: 'month', region: 'IN', currency: 'INR', amount: 4900, days: 30 },
  { id: 'week', region: 'INTL', currency: 'USD', amount: 100, days: 7 },
  { id: 'month', region: 'INTL', currency: 'USD', amount: 200, days: 30 },
];

export const plansFor = (region: Region): Plan[] => PLANS.filter((p) => p.region === region);
export const findPlan = (region: Region, id: unknown): Plan | undefined => plansFor(region).find((p) => p.id === id);

/** "₹10", "₹49", "$1", "$2" */
export const formatPrice = (amount: number, currency: string): string => {
  const n = (amount / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
  return currency === 'INR' ? `₹${n}` : currency === 'USD' ? `$${n}` : `${n} ${currency}`;
};

export const planLabel = (p: { days: number }): string => (p.days === 7 ? '1 week' : `${p.days} days`);
