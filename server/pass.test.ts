import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { handlePass, razorpaySignature, signPass, verifyPass, type PassEnv } from './pass';

let env: PassEnv;
let pub: JsonWebKey;

beforeAll(async () => {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  pub = await crypto.subtle.exportKey('jwk', kp.publicKey);
  env = {
    RAZORPAY_KEY_ID: 'rzp_test_x',
    RAZORPAY_KEY_SECRET: 'shh',
    PASS_SIGNING_KEY: JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey)),
  };
});
afterEach(() => vi.unstubAllGlobals());

const post = (action: string, body: unknown) =>
  handlePass(action, new Request(`https://x/api/pass/${action}`, { method: 'POST', body: JSON.stringify(body) }), env);

/** Fake Razorpay API. */
function mockRazorpay(payment: Record<string, unknown>, order: Record<string, unknown>) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith('/orders') && init?.method === 'POST') return new Response(JSON.stringify({ id: 'order_1', amount: 4900, currency: 'INR' }));
    if (u.includes('/payments/')) return new Response(JSON.stringify(payment));
    if (u.includes('/orders/')) return new Response(JSON.stringify(order));
    return new Response('nope', { status: 404 });
  }));
}
const nowSec = () => Math.floor(Date.now() / 1000);
const goodOrder = { id: 'order_1', amount: 4900, amount_paid: 4900, currency: 'INR', notes: { product: 'paperbet-pro', days: '30' } };

describe('pass tokens', () => {
  it('sign → verify round-trips, and rejects tampering and expiry', async () => {
    const t = await signPass({ v: 1, pid: 'pay_A', iat: Date.now(), exp: Date.now() + 1000 }, JSON.parse(env.PASS_SIGNING_KEY!));
    expect((await verifyPass(t, pub))?.pid).toBe('pay_A');
    const [body, sig] = t.split('.');
    const forged = btoa(JSON.stringify({ v: 1, pid: 'pay_B', iat: 0, exp: Date.now() + 9e9 })).replace(/=+$/, '');
    expect(await verifyPass(`${forged}.${sig}`, pub)).toBeNull();
    expect(await verifyPass(`${body}.${sig}`, pub, Date.now() + 5000)).toBeNull();
    expect(await verifyPass('garbage', pub)).toBeNull();
  });
});

describe('pass API', () => {
  it('config reports readiness and the plans for the visitor\'s region', async () => {
    const r = await handlePass('config', new Request('https://x/api/pass/config'), env);
    expect(await r.json()).toMatchObject({
      ready: true, keyId: 'rzp_test_x', region: 'IN',
      plans: [{ id: 'week', currency: 'INR', amount: 1000, days: 7 }, { id: 'month', currency: 'INR', amount: 4900, days: 30 }],
    });
    const intl = { ...env, PASS_INTERNATIONAL: 'true' };
    const us = await handlePass('config', new Request('https://x/api/pass/config', { headers: { 'cf-ipcountry': 'US' } }), intl);
    expect(await us.json()).toMatchObject({ region: 'INTL', plans: [{ id: 'week', currency: 'USD', amount: 100 }, { id: 'month', currency: 'USD', amount: 200 }] });
    const inn = await handlePass('config', new Request('https://x/api/pass/config', { headers: { 'cf-ipcountry': 'IN' } }), intl);
    expect((await inn.json()).region).toBe('IN');
    // International off: everyone sees rupee plans.
    const off = await handlePass('config', new Request('https://x/api/pass/config', { headers: { 'cf-ipcountry': 'US' } }), env);
    expect((await off.json()).region).toBe('IN');
    const r2 = await handlePass('config', new Request('https://x/api/pass/config'), {});
    expect(await r2.json()).toMatchObject({ ready: false, keyId: null });
  });

  it('creates an order for the chosen plan and refuses unknown plans', async () => {
    mockRazorpay({}, {});
    expect(await (await post('order', {})).json()).toMatchObject({ orderId: 'order_1', amount: 4900, keyId: 'rzp_test_x' });
    const f = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    await post('order', { plan: 'week' });
    const sent = JSON.parse(String((f.mock.calls.at(-1)![1] as RequestInit).body));
    expect(sent).toMatchObject({ amount: 1000, currency: 'INR', notes: { plan: 'week', days: '7' } });
    expect((await post('order', { plan: 'year' })).status).toBe(400);
    await handlePass('order', new Request('https://x/api/pass/order', { method: 'POST', headers: { 'cf-ipcountry': 'DE' }, body: JSON.stringify({ plan: 'month' }) }), { ...env, PASS_INTERNATIONAL: 'true' });
    expect(JSON.parse(String((f.mock.calls.at(-1)![1] as RequestInit).body))).toMatchObject({ amount: 200, currency: 'USD', notes: { region: 'INTL', days: '30' } });
  });

  it('verify accepts a USD payment for a USD order and rejects a currency mismatch', async () => {
    const created = nowSec();
    const usdOrder = { id: 'order_1', amount: 200, amount_paid: 200, currency: 'USD', notes: { product: 'paperbet-pro', days: '30' } };
    mockRazorpay({ id: 'pay_US123456', order_id: 'order_1', status: 'captured', amount: 200, currency: 'USD', created_at: created }, usdOrder);
    const ok = await post('restore', { paymentId: 'pay_US123456' });
    expect(ok.status).toBe(200);
    mockRazorpay({ id: 'pay_US123456', order_id: 'order_1', status: 'captured', amount: 200, currency: 'INR', created_at: created }, usdOrder);
    expect((await post('restore', { paymentId: 'pay_US123456' })).status).toBe(400);
  });

  it('verify issues a 30-day token for a correctly signed, captured payment', async () => {
    const created = nowSec();
    mockRazorpay({ id: 'pay_OK123456', order_id: 'order_1', status: 'captured', amount: 4900, currency: 'INR', created_at: created }, goodOrder);
    const signature = await razorpaySignature('order_1', 'pay_OK123456', 'shh');
    const r = await post('verify', { orderId: 'order_1', paymentId: 'pay_OK123456', signature });
    expect(r.status).toBe(200);
    const { token, exp } = (await r.json()) as { token: string; exp: number };
    expect(exp).toBe(created * 1000 + 30 * 86_400_000);
    expect((await verifyPass(token, pub))?.pid).toBe('pay_OK123456');
  });

  it('verify rejects a bad signature', async () => {
    mockRazorpay({ id: 'pay_OK123456', order_id: 'order_1', status: 'captured', amount: 4900, currency: 'INR', created_at: nowSec() }, goodOrder);
    const r = await post('verify', { orderId: 'order_1', paymentId: 'pay_OK123456', signature: 'f'.repeat(64) });
    expect(r.status).toBe(400);
  });

  it('restore works for a valid payment and refuses failed, foreign, short-paid or expired ones', async () => {
    const pay = { id: 'pay_OK123456', order_id: 'order_1', status: 'captured', amount: 4900, currency: 'INR', created_at: nowSec() };
    mockRazorpay(pay, goodOrder);
    expect((await post('restore', { paymentId: 'pay_OK123456' })).status).toBe(200);

    mockRazorpay({ ...pay, status: 'failed' }, goodOrder);
    expect((await post('restore', { paymentId: 'pay_OK123456' })).status).toBe(402);

    mockRazorpay(pay, { ...goodOrder, notes: { product: 'something-else' } });
    expect((await post('restore', { paymentId: 'pay_OK123456' })).status).toBe(400);

    mockRazorpay({ ...pay, amount: 100 }, goodOrder);
    expect((await post('restore', { paymentId: 'pay_OK123456' })).status).toBe(400);

    mockRazorpay({ ...pay, created_at: nowSec() - 31 * 86400 }, goodOrder);
    expect((await post('restore', { paymentId: 'pay_OK123456' })).status).toBe(410);

    expect((await post('restore', { paymentId: 'not-an-id' })).status).toBe(400);
  });

  it('refuses to work when payments are not configured', async () => {
    const r = await handlePass('order', new Request('https://x/api/pass/order', { method: 'POST', body: '{}' }), {});
    expect(r.status).toBe(503);
  });
});
