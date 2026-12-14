import React, { useEffect, useState } from 'react';
import { Check, Crown, PlayCircle, X } from 'lucide-react';
import { buyPass, buyPassCashfree, formatPrice, getPassConfig, planLabel, restorePass, type PassConfig, type PassPlan } from '../../premium/checkout';
import { rewardedMode, showGamRewarded } from '../../premium/rewarded';
import { formatLeft, PRO_FOR_EVERYONE, REWARD_MINUTES, usePremium, useProStatus } from '../../premium/usePremium';
import { FREE_LIMITS } from '../../premium/features';

const FEATURES = [
  'Advanced strategy rules: change win chance or multiplier, switch sides, change game settings mid-run',
  'Profit conditions (if session profit ≥ X, then …)',
  `Backtests up to 100 seeds, 1,000,000 bets and "to bust" (free: ${FREE_LIMITS.seeds} seeds, ${FREE_LIMITS.horizon.toLocaleString('en-US')} bets)`,
];

export const PaywallModal: React.FC = () => {
  const { open, reason } = usePremium((s) => s.paywall);
  const close = usePremium((s) => s.closePaywall);
  const grantRewarded = usePremium((s) => s.grantRewarded);
  const setPass = usePremium((s) => s.setPass);
  const paymentId = usePremium((s) => s.passPaymentId);
  const status = useProStatus();
  const [cfg, setCfg] = useState<PassConfig | null>(null);
  const [planId, setPlanId] = useState<PassPlan['id']>('month');
  const plan = cfg?.plans.find((p) => p.id === planId) ?? cfg?.plans[0];
  const [busy, setBusy] = useState<'' | 'ad' | 'buy' | 'restore'>('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [sim, setSim] = useState(0);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [cfOpen, setCfOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [restoreId, setRestoreId] = useState('');
  const mode = rewardedMode();

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    getPassConfig().then(setCfg);
  }, [open]);

  // Timed ad: the simulated ad in dev / ?adpreview.
  // The countdown only runs while the tab is visible, so it can't be skipped by switching tabs.
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  useEffect(() => {
    if (sim <= 0 || hidden) return;
    const t = setTimeout(() => {
      if (sim === 1) {
        grantRewarded();
        setBusy('');
        setMsg({ tone: 'ok', text: `Pro unlocked for ${REWARD_MINUTES} minutes.` });
      }
      setSim(sim - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [sim, hidden, grantRewarded]);

  if (!open) return null;

  const watchAd = async () => {
    setMsg(null);
    if (mode === 'simulated') { setBusy('ad'); setSim(10); return; }
    setBusy('ad');
    const r = await showGamRewarded();
    setBusy('');
    if (r === 'granted') { grantRewarded(); setMsg({ tone: 'ok', text: `Pro unlocked for ${REWARD_MINUTES} minutes.` }); }
    else if (r === 'dismissed') setMsg({ tone: 'warn', text: 'The ad was closed before the end, so nothing was unlocked.' });
    else setMsg({ tone: 'warn', text: 'No ad is available right now (or an ad blocker stopped it). Try again in a minute.' });
  };

  const buy = async () => {
    setMsg(null);
    setBusy('buy');
    try {
      if (!plan) return;
      const token = await buyPass(plan);
      if (token && (await setPass(token))) setMsg({ tone: 'ok', text: 'Payment received. Pro is active and ads are off. Thank you!' });
      else if (token) setMsg({ tone: 'warn', text: 'Payment received but the pass could not be checked. Use "Restore" with your payment id.' });
    } catch (e) {
      setMsg({ tone: 'warn', text: (e as Error).message });
    }
    setBusy('');
  };

  const rzpOn = Boolean(cfg?.providers ? cfg.providers.razorpay : cfg?.ready);
  const cfOn = Boolean(cfg?.providers?.cashfree);
  const payCashfree = async () => {
    if (!plan) return;
    setMsg(null);
    setBusy('buy');
    try {
      const { token, orderId } = await buyPassCashfree(plan, phone);
      if (token && (await setPass(token))) { setMsg({ tone: 'ok', text: 'Payment received. Pro is active and ads are off. Thank you!' }); setCfOpen(false); }
      else if (token) setMsg({ tone: 'warn', text: `Payment received but the pass could not be checked. Use "Restore" with ${orderId}.` });
    } catch (e) {
      setMsg({ tone: 'warn', text: (e as Error).message });
    }
    setBusy('');
  };

  const restore = async () => {
    setMsg(null);
    setBusy('restore');
    try {
      const token = await restorePass(restoreId);
      if (await setPass(token)) { setMsg({ tone: 'ok', text: 'Pro pass restored on this device.' }); setRestoreOpen(false); }
      else setMsg({ tone: 'warn', text: 'The pass could not be verified.' });
    } catch (e) {
      setMsg({ tone: 'warn', text: (e as Error).message });
    }
    setBusy('');
  };

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget && !sim) close(); }}>
      <div className="modal paywall" role="dialog" aria-labelledby="pw-title">
        <button type="button" className="close-btn pw-close" aria-label="Close" onClick={close} disabled={sim > 0}><X size={18} /></button>
        <div className="pw-head">
          <span className="pw-crown"><Crown size={22} /></span>
          <div>
            <h2 id="pw-title">{status.pro ? 'PaperBet Pro is active' : 'Unlock PaperBet Pro'}</h2>
            <p className="hint">
              {status.pro
                ? `${formatLeft(status.msLeft)} left${status.pass ? ' · Pro pass, no ads' : ' · from a rewarded ad'}`
                : reason || 'Advanced strategy tools for serious testing.'}
            </p>
          </div>
        </div>

        <ul className="pw-features">
          {FEATURES.map((f) => <li key={f}><Check size={15} /> {f}</li>)}
          <li><Check size={15} /> Pro pass only: no ads anywhere</li>
        </ul>

        {sim > 0 ? (
          <div className="pw-sim">
              <>
                <div className="pw-sim-box">Simulated ad (dev preview)<b>{sim}s</b></div>
                <p className="hint">In production this is a real ad.</p>
              </>
          </div>
        ) : (
          <div className="pw-options">
            <div className="pw-option">
              <div className="pw-opt-title"><PlayCircle size={16} /> Watch a short ad</div>
              <div className="pw-opt-price">Free</div>
              <div className="hint">Pro for {REWARD_MINUTES} minutes. Ads stay on.</div>
              <button type="button" className="sec-btn accent" disabled={mode === 'none' || busy !== ''} onClick={watchAd}>
                {busy === 'ad' ? 'Loading ad…' : mode === 'none' ? 'Not available yet' : 'Watch ad'}
              </button>
            </div>
            <div className="pw-option best">
              <div className="pw-opt-title"><Crown size={16} /> Pro pass</div>
              {cfg && cfg.plans.length > 1 && (
                <div className="pw-plans" role="group" aria-label="Pass length">
                  {cfg.plans.map((p) => (
                    <button key={p.id} type="button" aria-pressed={p.id === plan?.id} onClick={() => setPlanId(p.id)}>
                      {planLabel(p)}
                    </button>
                  ))}
                </div>
              )}
              <div className="pw-opt-price">{plan ? formatPrice(plan.amount, plan.currency) : '…'} <span>/ {plan ? planLabel(plan) : '30 days'}</span></div>
              <div className="hint">All Pro features, no ads. One-time payment, no auto-renewal. {cfg?.region === 'INTL' ? 'Cards in US dollars.' : 'UPI, cards, wallets.'}</div>
              {(rzpOn || !cfOn) && (
                <button type="button" className="primary-btn" disabled={!rzpOn || !plan || busy !== ''} onClick={buy}>
                  {busy === 'buy' && !cfOpen ? 'Opening checkout…' : cfg && !cfg.ready ? 'Payments coming soon' : status.pass ? `Add ${plan ? planLabel(plan) : 'more time'}` : 'Get Pro'}
                </button>
              )}
              {cfOn && (cfOpen ? (
                <form className="pw-cf" onSubmit={(e) => { e.preventDefault(); payCashfree(); }}>
                  <label htmlFor="pw-phone">Mobile number for the Cashfree receipt</label>
                  <div className="pw-restore">
                    <input id="pw-phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit mobile" maxLength={14} value={phone} onChange={(e) => setPhone(e.target.value)} />
                    <button type="submit" className={rzpOn ? 'sec-btn sm' : 'primary-btn'} disabled={busy !== '' || phone.replace(/\D/g, '').length < 10}>
                      {busy === 'buy' ? 'Opening…' : 'Pay'}
                    </button>
                  </div>
                </form>
              ) : (
                <button type="button" className={rzpOn ? 'link-btn' : 'primary-btn'} disabled={busy !== ''} onClick={() => setCfOpen(true)}>
                  {rzpOn ? 'Or pay with Cashfree' : status.pass ? `Add ${plan ? planLabel(plan) : 'more time'}` : 'Get Pro'}
                </button>
              ))}
            </div>
          </div>
        )}

        {msg && <div className={`status-line ${msg.tone === 'ok' ? 'ok' : 'warn'}`}>{msg.text}</div>}

        <div className="pw-foot">
          {restoreOpen ? (
            <div className="pw-restore">
              <input aria-label="Payment id" placeholder="pay_… or pb_…" value={restoreId} onChange={(e) => setRestoreId(e.target.value)} />
              <button type="button" className="sec-btn sm" disabled={busy !== '' || !restoreId} onClick={restore}>
                {busy === 'restore' ? 'Checking…' : 'Restore'}
              </button>
            </div>
          ) : (
            <button type="button" className="link-btn" onClick={() => setRestoreOpen(true)}>
              Bought Pro on another device? Restore with your payment id
            </button>
          )}
          {paymentId && <span className="hint">Your payment id: <code>{paymentId}</code> (keep it to restore Pro)</span>}
          <span className="hint">Paper money only. Pro unlocks software features; it never buys paper balance or anything you can win.</span>
        </div>
      </div>
    </div>
  );
};

/** Top bar button: "Go Pro" or the remaining Pro time. */
export const ProButton: React.FC = () => {
  const status = useProStatus();
  const openPaywall = usePremium((s) => s.openPaywall);
  if (PRO_FOR_EVERYONE) return null; // every feature is free during launch: nothing to sell here
  return (
    <button type="button" className={`top-tool-btn pro-btn ${status.pro ? 'active' : ''}`} onClick={() => openPaywall()}>
      <Crown size={14} />
      <span>{status.pro ? `PRO · ${formatLeft(status.msLeft)}` : 'Go Pro'}</span>
    </button>
  );
};
