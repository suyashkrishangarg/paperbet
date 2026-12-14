import React, { useEffect, useState } from 'react';
import { Check, Crown, PlayCircle, X } from 'lucide-react';
import { buyPass, formatRupees, getPassConfig, restorePass, type PassConfig } from '../../premium/checkout';
import { AADS_REWARDED_UNIT, REWARDED_BANNER_SECONDS, rewardedMode, showGamRewarded } from '../../premium/rewarded';
import { formatLeft, REWARD_MINUTES, usePremium, useProStatus } from '../../premium/usePremium';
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
  const [busy, setBusy] = useState<'' | 'ad' | 'buy' | 'restore'>('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [sim, setSim] = useState(0);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreId, setRestoreId] = useState('');
  const mode = rewardedMode();

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    getPassConfig().then(setCfg);
  }, [open]);

  // Timed ad: the A-ADS banner unlock, or the simulated ad in dev / ?adpreview.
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
    if (mode === 'banner') { setBusy('ad'); setSim(REWARDED_BANNER_SECONDS); return; }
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
      const token = await buyPass();
      if (token && (await setPass(token))) setMsg({ tone: 'ok', text: 'Payment received. Pro is active and ads are off. Thank you!' });
      else if (token) setMsg({ tone: 'warn', text: 'Payment received but the pass could not be checked. Use "Restore" with your payment id.' });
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
            {mode === 'banner' ? (
              <>
                <div className="pw-ad-frame">
                  <span className="ad-label">Advertisement</span>
                  <iframe title="Advertisement" data-aa={AADS_REWARDED_UNIT} src={`https://acceptable.a-ads.com/${AADS_REWARDED_UNIT}/?size=Adaptive`}
                    width={300} height={250} scrolling="no" style={{ border: 0, padding: 0, overflow: 'hidden', background: 'transparent', display: 'block', margin: '0 auto' }} />
                </div>
                <p className="hint">
                  {hidden ? 'Paused: keep this tab open to finish.' : <>Pro unlocks in <b>{sim}s</b>. Keep this tab open.</>}
                </p>
              </>
            ) : (
              <>
                <div className="pw-sim-box">Simulated ad (dev preview)<b>{sim}s</b></div>
                <p className="hint">In production this is a real ad.</p>
              </>
            )}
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
              <div className="pw-opt-price">{cfg ? formatRupees(cfg.pricePaise) : '…'} <span>/ {cfg?.days ?? 30} days</span></div>
              <div className="hint">All Pro features, no ads. One-time payment, no auto-renewal. UPI, cards, wallets.</div>
              <button type="button" className="primary-btn" disabled={!cfg?.ready || busy !== ''} onClick={buy}>
                {busy === 'buy' ? 'Opening checkout…' : cfg && !cfg.ready ? 'Payments coming soon' : status.pass ? 'Buy another 30 days' : 'Get Pro'}
              </button>
            </div>
          </div>
        )}

        {msg && <div className={`status-line ${msg.tone === 'ok' ? 'ok' : 'warn'}`}>{msg.text}</div>}

        <div className="pw-foot">
          {restoreOpen ? (
            <div className="pw-restore">
              <input placeholder="pay_XXXXXXXXXXXX" value={restoreId} onChange={(e) => setRestoreId(e.target.value)} />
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
  return (
    <button type="button" className={`top-tool-btn pro-btn ${status.pro ? 'active' : ''}`} onClick={() => openPaywall()}>
      <Crown size={14} />
      <span>{status.pro ? `PRO · ${formatLeft(status.msLeft)}` : 'Go Pro'}</span>
    </button>
  );
};
