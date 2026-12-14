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
 * Optional: PASS_PRICE_PAISE (default 4900 = ₹49), PASS_DAYS (default 30)
 */

export interface PassEnv {
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  PASS_SIGNING_KEY?: string;
  PASS_PRICE_PAISE?: string;
  PASS_DAYS?: string;
}

export interface PassPayload {
  v: 1;
  /** Razorpay payment id */
  pid: string;
  iat: number;
  exp: number;
}

const PRODUCT = 'paperbet-pro';
const enc = new TextEncoder();

export const passPrice = (env: PassEnv) => Math.max(100, Number(env.PASS_PRICE_PAISE) || 4900);
export const passDays = (env: PassEnv) => Math.max(1, Number(env.PASS_DAYS) || 30);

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

async function issueFor(env: PassEnv, payment: RzpPayment): Promise<Response> {
  if (!payment.order_id) throw new HttpError(400, 'Payment is not for a PaperBet Pro order.');
  if (payment.status !== 'captured' && payment.status !== 'authorized') throw new HttpError(402, `Payment status is ${payment.status}.`);
  const order = await rzp<RzpOrder>(env, `/orders/${payment.order_id}`);
  if (order.notes?.product !== PRODUCT) throw new HttpError(400, 'Payment is not for a PaperBet Pro order.');
  if (payment.amount < order.amount || payment.currency !== 'INR') throw new HttpError(400, 'Payment amount does not match.');
  const days = Number(order.notes?.days) || passDays(env);
  const iat = payment.created_at * 1000;
  const exp = iat + days * 86_400_000;
  if (exp <= Date.now()) throw new HttpError(410, 'This pass has expired.');
  const token = await signPass({ v: 1, pid: payment.id, iat, exp }, JSON.parse(env.PASS_SIGNING_KEY!));
  return json({ token, exp, paymentId: payment.id });
}

export async function handlePass(action: string, request: Request, env: PassEnv): Promise<Response> {
  try {
    if (action === 'config' && request.method === 'GET') {
      const ready = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.PASS_SIGNING_KEY);
      return json({ ready, keyId: ready ? env.RAZORPAY_KEY_ID : null, pricePaise: passPrice(env), days: passDays(env) });
    }
    if (request.method !== 'POST') throw new HttpError(405, 'Method not allowed');
    requireConfig(env);
    const body = (await request.json().catch(() => ({}))) as Record<string, string>;

    if (action === 'order') {
      const order = await rzp<RzpOrder>(env, '/orders', {
        method: 'POST',
        body: { amount: passPrice(env), currency: 'INR', receipt: `pro_${Date.now()}`, notes: { product: PRODUCT, days: String(passDays(env)) } },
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
      if (!/^pay_[A-Za-z0-9]{6,30}$/.test(paymentId)) throw new HttpError(400, 'Enter a Razorpay payment id (starts with pay_).');
      const payment = await rzp<RzpPayment>(env, `/payments/${encodeURIComponent(paymentId)}`);
      return await issueFor(env, payment);
    }
    throw new HttpError(404, 'Not found');
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    return json({ error: 'Something went wrong. Please try again.' }, 500);
  }
}
