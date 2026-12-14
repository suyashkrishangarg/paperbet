/** Razorpay checkout for the Pro pass. Talks to functions/api/pass/* (see server/pass.ts). */
import { BRAND } from '../brand';

export interface PassConfig { ready: boolean; keyId: string | null; pricePaise: number; days: number }

let cfg: Promise<PassConfig> | null = null;
export function getPassConfig(): Promise<PassConfig> {
  cfg ||= fetch('/api/pass/config')
    .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : { ready: false, keyId: null, pricePaise: 4900, days: 30 }))
    .catch(() => ({ ready: false, keyId: null, pricePaise: 4900, days: 30 }));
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
export async function buyPass(): Promise<string | null> {
  const [{ orderId, amount, currency, keyId }] = await Promise.all([
    api<{ orderId: string; amount: number; currency: string; keyId: string }>('order', {}),
    loadRazorpay(),
  ]);
  const days = (await getPassConfig()).days;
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

export async function restorePass(paymentId: string): Promise<string> {
  return (await api<{ token: string }>('restore', { paymentId })).token;
}

export const formatRupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
