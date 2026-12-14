/**
 * PaperBet Pro pass: stateless payment backend (Cloudflare Pages Functions + Razorpay).
 *
 * Flow: client asks /api/pass/order → opens Razorpay Checkout → sends the signed result to /api/pass/verify
 * → we check Razorpay's signature and the payment → return a pass token signed with our ECDSA P-256 key.
 * The browser verifies the token with the public key, so no database is needed. /api/pass/restore re-issues
 * a token on any device from the Razorpay payment id (looked up live from Razorpay).
 *
 * Secrets (Cloudflare Pages → Settings → Variables and secrets):
 *   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, PASS_SIGNING_KEY (private JWK from scripts/gen-pass-keys.mjs)
 * Optional: PASS_INTERNATIONAL=true charges visitors outside India in USD (turn on Razorpay international
 *   payments first). Prices and lengths live in server/plans.ts.
 */

export interface PassEnv extends CashfreeEnv {
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  PASS_SIGNING_KEY?: string;
  PASS_INTERNATIONAL?: string;
}

export interface PassPayload {
  v: 1;
  /** Razorpay payment id */
  pid: string;
  iat: number;
  exp: number;
}

import { findPlan, plansFor, type Region } from './plans';
import { CashfreeError, cashfreeReady, createCashfreeOrder, paidCashfreeOrder, type CashfreeEnv } from './cashfree';

const PRODUCT = 'paperbet-pro';
const enc = new TextEncoder();

/** India pays in rupees. Other countries pay in dollars once international payments are on; until then, rupees. */
export function regionFor(request: Request, env: PassEnv): Region {
  if (env.PASS_INTERNATIONAL !== 'true') return 'IN';
  const country = (request as Request & { cf?: { country?: string } }).cf?.country ?? request.headers.get('cf-ipcountry') ?? '';
  return !country || country.toUpperCase() === 'IN' ? 'IN' : 'INTL';
}

/* ── encoding ── */
export const b64url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const fromB64url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Constant-time string compare. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* ── Razorpay ── */
export async function razorpaySignature(orderId: string, paymentId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${orderId}|${paymentId}`)));
}

async function rzp<T>(env: PassEnv, path: string, init?: { method: string; body: unknown }): Promise<T> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: init?.method ?? 'GET',
    headers: {
      Authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`,
      'Content-Type': 'application/json',
    },
    body: init ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) throw new HttpError(502, `Razorpay error ${res.status}`);
  return (await res.json()) as T;
}

interface RzpPayment { id: string; order_id?: string; status: string; amount: number; currency: string; created_at: number }
interface RzpOrder { id: string; amount: number; amount_paid: number; currency: string; notes?: Record<string, string> }

/* ── pass token (ECDSA P-256 / SHA-256) ── */
export async function signPass(payload: PassPayload, privateJwk: JsonWebKey): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(body));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

/** Verifies a pass token; returns the payload if the signature is valid and it hasn't expired. */
export async function verifyPass(token: string, publicJwk: JsonWebKey, now = Date.now()): Promise<PassPayload | null> {
  try {
    const [body, sig] = token.split('.');
    if (!body || !sig) return null;
    const key = await crypto.subtle.importKey('jwk', publicJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromB64url(sig), enc.encode(body));
    if (!ok) return null;
    const p = JSON.parse(new TextDecoder().decode(fromB64url(body))) as PassPayload;
    return p.v === 1 && typeof p.exp === 'number' && p.exp > now ? p : null;
  } catch {
    return null;
  }
}

/* ── handlers ── */
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

function requireConfig(env: PassEnv) {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET || !env.PASS_SIGNING_KEY) throw new HttpError(503, 'Payments are not configured yet.');
}

async function issueToken(env: PassEnv, pid: string, paidAt: number, days: number): Promise<Response> {
  const exp = paidAt + days * 86_400_000;
  if (exp <= Date.now()) throw new HttpError(410, 'This pass has expired.');
  const token = await signPass({ v: 1, pid, iat: paidAt, exp }, JSON.parse(env.PASS_SIGNING_KEY!));
  return json({ token, exp, paymentId: pid });
}

async function issueCashfree(env: PassEnv, orderId: string): Promise<Response> {
  if (!cashfreeReady(env) || !env.PASS_SIGNING_KEY) throw new HttpError(503, 'Cashfree payments are not configured yet.');
  const { pid, paidAt, days } = await paidCashfreeOrder(env, orderId);
  return issueToken(env, pid, paidAt, days);
}

async function issueFor(env: PassEnv, payment: RzpPayment): Promise<Response> {
  if (!payment.order_id) throw new HttpError(400, 'Payment is not for a PaperBet Pro order.');
  if (payment.status !== 'captured' && payment.status !== 'authorized') throw new HttpError(402, `Payment status is ${payment.status}.`);
  const order = await rzp<RzpOrder>(env, `/orders/${payment.order_id}`);
  if (order.notes?.product !== PRODUCT) throw new HttpError(400, 'Payment is not for a PaperBet Pro order.');
  if (payment.amount < order.amount || payment.currency !== order.currency) throw new HttpError(400, 'Payment amount does not match.');
  return issueToken(env, payment.id, payment.created_at * 1000, Number(order.notes?.days) || 30);
}

export async function handlePass(action: string, request: Request, env: PassEnv): Promise<Response> {
  try {
    if (action === 'config' && request.method === 'GET') {
      const razorpay = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.PASS_SIGNING_KEY);
      const region = regionFor(request, env);
      const cashfree = Boolean(cashfreeReady(env) && env.PASS_SIGNING_KEY) && region === 'IN';
      const plans = plansFor(region).map(({ id, currency, amount, days }) => ({ id, currency, amount, days }));
      return json({ ready: razorpay || cashfree, keyId: razorpay ? env.RAZORPAY_KEY_ID : null, region, plans, providers: { razorpay, cashfree } });
    }
    if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed');
    const body = (await request.json().catch(() => ({}))) as Record<string, string>;
    if (action === 'cf-order' || action === 'cf-verify') {
      if (!cashfreeReady(env) || !env.PASS_SIGNING_KEY) throw new HttpError(503, 'Cashfree payments are not configured yet.');
      if (action === 'cf-verify') return await issueCashfree(env, String(body.orderId ?? '').trim());
      if (regionFor(request, env) !== 'IN') throw new HttpError(400, 'Cashfree takes rupee payments only. Use the card checkout.');
      return json(await createCashfreeOrder(env, body.plan, body.phone, new URL(request.url).origin));
    }
    if (action === 'restore' && String(body.paymentId ?? '').trim().startsWith('pb_')) return await issueCashfree(env, String(body.paymentId).trim());
    requireConfig(env);

    if (action === 'order') {
      const region = regionFor(request, env);
      const plan = findPlan(region, body.plan ?? 'month');
      if (!plan) throw new HttpError(400, 'Unknown plan.');
      const order = await rzp<RzpOrder>(env, '/orders', {
        method: 'POST',
        body: { amount: plan.amount, currency: plan.currency, receipt: `pro_${Date.now()}`, notes: { product: PRODUCT, plan: plan.id, region, days: String(plan.days) } },
      });
      return json({ orderId: order.id, amount: order.amount, currency: order.currency, keyId: env.RAZORPAY_KEY_ID });
    }
    if (action === 'verify') {
      const { orderId, paymentId, signature } = body;
      if (!orderId || !paymentId || !signature) throw new HttpError(400, 'Missing payment details.');
      const expected = await razorpaySignature(orderId, paymentId, env.RAZORPAY_KEY_SECRET!);
      if (!safeEqual(expected, signature)) throw new HttpError(400, 'Payment signature is invalid.');
      const payment = await rzp<RzpPayment>(env, `/payments/${encodeURIComponent(paymentId)}`);
      if (payment.order_id !== orderId) throw new HttpError(400, 'Payment does not match the order.');
      return await issueFor(env, payment);
    }
    if (action === 'restore') {
      const paymentId = (body.paymentId ?? '').trim();
      if (!/^pay_[A-Za-z0-9]{6,30}$/.test(paymentId)) throw new HttpError(400, 'Enter a Razorpay payment id (starts with pay_) or a Cashfree order id (starts with pb_).');
      const payment = await rzp<RzpPayment>(env, `/payments/${encodeURIComponent(paymentId)}`);
      return await issueFor(env, payment);
    }
    throw new HttpError(404, 'Not found');
  } catch (e) {
    if (e instanceof HttpError || e instanceof CashfreeError) return json({ error: e.message }, e.status);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
