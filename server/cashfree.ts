/**
 * Cashfree Payments: second way to buy the Pro pass, rupee plans only (Cashfree's new-merchant 0% offer is
 * domestic only). Same stateless design as Razorpay: we create an order, the browser pays in Cashfree's modal,
 * then we read the order back from Cashfree and sign a pass token. Nothing is stored on our side.
 *
 * Secrets (Cloudflare Pages → Settings → Variables and secrets):
 *   CASHFREE_APP_ID, CASHFREE_SECRET_KEY; CASHFREE_ENV=sandbox for test keys (default production).
 * Whitelist the site's domain in the Cashfree dashboard, or checkout will not open.
 */
import { findPlan, type Plan } from './plans';

export interface CashfreeEnv {
  CASHFREE_APP_ID?: string;
  CASHFREE_SECRET_KEY?: string;
  CASHFREE_ENV?: string;
}

export const CF_API_VERSION = '2025-01-01';
export const cashfreeReady = (env: CashfreeEnv) => Boolean(env.CASHFREE_APP_ID && env.CASHFREE_SECRET_KEY);
export const cashfreeMode = (env: CashfreeEnv): 'sandbox' | 'production' => (env.CASHFREE_ENV === 'sandbox' ? 'sandbox' : 'production');
/** Our order ids: pb_<plan>_<time>_<random>. Also what a buyer types to restore a pass. */
export const CF_ORDER_RE = /^pb_(week|month)_\d{10,14}_[a-z0-9]{6,12}$/;

export class CashfreeError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function cf<T>(env: CashfreeEnv, path: string, body?: unknown): Promise<T> {
  const base = cashfreeMode(env) === 'sandbox' ? 'https://sandbox.cashfree.com/pg' : 'https://api.cashfree.com/pg';
  const res = await fetch(`${base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      'x-client-id': env.CASHFREE_APP_ID!,
      'x-client-secret': env.CASHFREE_SECRET_KEY!,
      'x-api-version': CF_API_VERSION,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404) throw new CashfreeError(404, 'No Cashfree order with that id.');
  if (!res.ok) throw new CashfreeError(502, `Cashfree error ${res.status}`);
  return (await res.json()) as T;
}

interface CfOrder {
  order_id: string;
  order_status: string;
  order_amount: number;
  order_currency: string;
  payment_session_id?: string;
  order_tags?: Record<string, string> | null;
}
interface CfPayment { cf_payment_id: string | number; payment_status: string; payment_amount: number; payment_currency: string; payment_completion_time?: string; payment_time?: string }

export async function createCashfreeOrder(env: CashfreeEnv, planId: unknown, phone: unknown, origin: string) {
  const plan = findPlan('IN', planId ?? 'month');
  if (!plan) throw new CashfreeError(400, 'Unknown plan.');
  const digits = String(phone ?? '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  if (!/^[6-9]\d{9}$/.test(digits)) throw new CashfreeError(400, 'Enter a 10-digit Indian mobile number.');
  const rand = crypto.getRandomValues(new Uint32Array(2)).reduce((s, n) => s + n.toString(36), '').slice(0, 10).padEnd(6, '0');
  const orderId = `pb_${plan.id}_${Date.now()}_${rand}`;
  const order = await cf<CfOrder>(env, '/orders', {
    order_id: orderId,
    order_amount: plan.amount / 100,
    order_currency: plan.currency,
    customer_details: { customer_id: `pb${rand}`, customer_phone: digits },
    order_meta: { return_url: `${origin}/?cf_order={order_id}` },
    order_note: `PaperBet Pro pass, ${plan.days} days`,
    order_tags: { product: 'paperbet-pro', plan: plan.id, days: String(plan.days) },
  });
  if (!order.payment_session_id) throw new CashfreeError(502, 'Cashfree did not return a checkout session.');
  return { orderId: order.order_id, sessionId: order.payment_session_id, mode: cashfreeMode(env) };
}

/** Reads a paid order back from Cashfree; returns what the pass token needs. */
export async function paidCashfreeOrder(env: CashfreeEnv, orderId: string): Promise<{ pid: string; paidAt: number; days: number }> {
  if (!CF_ORDER_RE.test(orderId)) throw new CashfreeError(400, 'That is not a PaperBet Cashfree order id (starts with pb_).');
  const order = await cf<CfOrder>(env, `/orders/${encodeURIComponent(orderId)}`);
  const planId = orderId.split('_')[1];
  const plan: Plan | undefined = findPlan('IN', planId);
  if (!plan || order.order_tags?.product !== 'paperbet-pro') throw new CashfreeError(400, 'Payment is not for a PaperBet Pro order.');
  if (order.order_status !== 'PAID') throw new CashfreeError(402, order.order_status === 'ACTIVE' ? 'Payment not completed yet.' : `Order status is ${order.order_status}.`);
  if (order.order_currency !== plan.currency || Math.round(order.order_amount * 100) < plan.amount) throw new CashfreeError(400, 'Payment amount does not match.');
  const payments = await cf<CfPayment[]>(env, `/orders/${encodeURIComponent(orderId)}/payments`);
  const ok = payments.find((p) => p.payment_status === 'SUCCESS');
  if (!ok) throw new CashfreeError(402, 'No successful payment on this order.');
  const t = Date.parse(ok.payment_completion_time || ok.payment_time || '');
  return { pid: orderId, paidAt: Number.isFinite(t) ? t : Date.now(), days: plan.days };
}
