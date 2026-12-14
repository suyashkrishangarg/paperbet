/** Razorpay checkout for the Pro pass. Talks to functions/api/pass/* (see server/pass.ts). */
import { BRAND } from '../brand';
import { plansFor, type PlanId, type Region } from '../../server/plans';

export interface PassPlan { id: PlanId; currency: string; amount: number; days: number }
export interface PassConfig {
  ready: boolean;
  keyId: string | null;
  region: Region;
  plans: PassPlan[];
  providers?: { razorpay: boolean; cashfree: boolean };
}

const offline = (): PassConfig => ({ ready: false, keyId: null, region: 'IN', plans: plansFor('IN'), providers: { razorpay: false, cashfree: false } });
let cfg: Promise<PassConfig> | null = null;
export function getPassConfig(): Promise<PassConfig> {
  cfg ||= fetch('/api/pass/config')
    .then(async (r) => {
      if (!r.ok || !r.headers.get('content-type')?.includes('json')) return offline();
      const c = (await r.json()) as Partial<PassConfig>;
      return Array.isArray(c.plans) && c.plans.length ? (c as PassConfig) : offline();
    })
    .catch(offline);
  return cfg;
}

async function api<T>(action: string, body: unknown): Promise<T> {
  const r = await fetch(`/api/pass/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(data.error || 'Payment service unavailable.');
  return data;
}

let rzpScript: Promise<void> | null = null;
const loadRazorpay = () =>
  (rzpScript ||= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => { rzpScript = null; reject(new Error('Could not load Razorpay. Check your connection or ad blocker.')); };
    document.head.appendChild(s);
  }));

interface RzpResponse { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }

/** Opens Razorpay Checkout; resolves with a signed pass token, or null if the user closed it. */
export async function buyPass(plan: PassPlan): Promise<string | null> {
  const [{ orderId, amount, currency, keyId }] = await Promise.all([
    api<{ orderId: string; amount: number; currency: string; keyId: string }>('order', { plan: plan.id }),
    loadRazorpay(),
  ]);
  const days = plan.days;
  const paid = await new Promise<RzpResponse | null>((resolve) => {
    const Rzp = (window as unknown as { Razorpay: new (o: unknown) => { open: () => void } }).Razorpay;
    new Rzp({
      key: keyId,
      amount,
      currency,
      order_id: orderId,
      name: BRAND.name,
      description: `Pro pass · ${days} days`,
      theme: { color: '#2ee6a6' },
      handler: (r: RzpResponse) => resolve(r),
      modal: { ondismiss: () => resolve(null) },
    }).open();
  });
  if (!paid) return null;
  const { token } = await api<{ token: string }>('verify', {
    orderId: paid.razorpay_order_id,
    paymentId: paid.razorpay_payment_id,
    signature: paid.razorpay_signature,
  });
  return token;
}

/* ── Cashfree (rupee plans) ── */
let cfScript: Promise<void> | null = null;
const loadCashfree = () =>
  (cfScript ||= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    s.onload = () => resolve();
    s.onerror = () => { cfScript = null; reject(new Error('Could not load Cashfree. Check your connection or ad blocker.')); };
    document.head.appendChild(s);
  }));

interface CfResult { error?: { message?: string }; redirect?: boolean; paymentDetails?: { paymentMessage?: string } }
type CfFactory = (o: { mode: 'sandbox' | 'production' }) => { checkout: (o: { paymentSessionId: string; redirectTarget: string }) => Promise<CfResult> };

/**
 * Opens Cashfree's checkout in a popup. Resolves with a signed pass token, or null if the user closed it.
 * The payment is always confirmed on our server from Cashfree's order record, never from the popup's result.
 */
export async function buyPassCashfree(plan: PassPlan, phone: string): Promise<{ token: string | null; orderId: string }> {
  const [{ orderId, sessionId, mode }] = await Promise.all([
    api<{ orderId: string; sessionId: string; mode: 'sandbox' | 'production' }>('cf-order', { plan: plan.id, phone }),
    loadCashfree(),
  ]);
  const cashfree = (window as unknown as { Cashfree: CfFactory }).Cashfree({ mode });
  const result = await cashfree.checkout({ paymentSessionId: sessionId, redirectTarget: '_modal' });
  if (result.redirect) return { token: null, orderId }; // the page is moving to Cashfree; we finish on return
  try {
    return { token: (await api<{ token: string }>('cf-verify', { orderId })).token, orderId };
  } catch (e) {
    if (result.error && !result.paymentDetails) return { token: null, orderId }; // closed without paying
    throw e;
  }
}

/** After a full-page Cashfree redirect we land on /?cf_order=pb_…: finish the purchase and tidy the URL. */
export async function finishCashfreeReturn(): Promise<string | null> {
  const url = new URL(window.location.href);
  const orderId = url.searchParams.get('cf_order');
  if (!orderId) return null;
  url.searchParams.delete('cf_order');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  try {
    return (await api<{ token: string }>('cf-verify', { orderId })).token;
  } catch {
    return null;
  }
}

export async function restorePass(paymentId: string): Promise<string> {
  return (await api<{ token: string }>('restore', { paymentId })).token;
}

export { formatPrice, planLabel } from '../../server/plans';
