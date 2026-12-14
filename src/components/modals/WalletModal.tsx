import React, { useEffect, useState } from 'react';
import { CURRENCIES, getCurrencyMeta, type CurrencyCode } from '../../engine/currencies';
import { formatINR, formatInputNum, round8 } from '../../engine/math';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const WalletModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.walletModalOpen);
  const balance = useSimulatorStore((s) => s.balance);
  const vaultBalance = useSimulatorStore((s) => s.vaultBalance);
  const wallets = useSimulatorStore((s) => s.wallets);
  const curCode = useSimulatorStore((s) => s.settings.currencyCode);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const lastFaucetClaimAt = useSimulatorStore((s) => s.lastFaucetClaimAt);
  const openWalletModal = useSimulatorStore((s) => s.openWalletModal);
  const depositToVault = useSimulatorStore((s) => s.depositToVault);
  const withdrawFromVault = useSimulatorStore((s) => s.withdrawFromVault);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const resetVault = useSimulatorStore((s) => s.resetVault);
  const claimFaucet = useSimulatorStore((s) => s.claimFaucet);
  const switchCurrency = useSimulatorStore((s) => s.switchCurrency);
  const convertCurrency = useSimulatorStore((s) => s.convertCurrency);

  const curMeta = getCurrencyMeta(curCode, sym);

  const [tab, setTab] = useState<'vault' | 'paper' | 'swap'>('vault');
  const [depVal, setDepVal] = useState('0');
  const [witVal, setWitVal] = useState('0');
  const [customBal, setCustomBal] = useState(formatInputNum(balance));
  const [faucetStatus, setFaucetStatus] = useState<string | null>(null);

  const [swapFrom, setSwapFrom] = useState<CurrencyCode>(curMeta.code);
  const [swapTo, setSwapTo] = useState<CurrencyCode>(curMeta.code === 'BTC' ? 'USD' : 'BTC');
  const [swapAmt, setSwapAmt] = useState('100');
  const [swapMsg, setSwapMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCustomBal(formatInputNum(balance));
      setFaucetStatus(null);
      setSwapMsg(null);
      setSwapFrom(curMeta.code);
      if (swapTo === curMeta.code) {
        setSwapTo(curMeta.code === 'BTC' ? 'USD' : 'BTC');
      }
    }
  }, [open, balance, curMeta.code]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) openWalletModal(false);
      }}
    >
      <div className="modal" style={{ maxWidth: 520 }}>
        <div className="modal-header">
          <h2>
            {curMeta.code} ({sym}) Wallet, Vault &amp; FX
          </h2>
          <button type="button" className="close-btn" onClick={() => openWalletModal(false)}>
            &times;
          </button>
        </div>

        <div className="vault-summary-grid">
          <div className="vault-stat-box">
            <small>Active wallet</small>
            <b style={{ color: 'var(--green)' }}>{formatINR(balance, sym)}</b>
          </div>
          <div className="vault-stat-box">
            <small>Vault balance</small>
            <b style={{ color: '#8cc4ff' }}>{formatINR(vaultBalance, sym)}</b>
          </div>
          <div className="vault-stat-box">
            <small>Total net worth</small>
            <b>{formatINR(round8(balance + vaultBalance), sym)}</b>
          </div>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab ${tab === 'vault' ? 'active' : ''}`}
            onClick={() => setTab('vault')}
          >
            Vault Deposit / Withdraw
          </button>
          <button
            type="button"
            className={`modal-tab ${tab === 'paper' ? 'active' : ''}`}
            onClick={() => {
              setCustomBal(formatInputNum(balance));
              setTab('paper');
            }}
          >
            {curMeta.code} Top-Up / Faucet
          </button>
          <button
            type="button"
            className={`modal-tab ${tab === 'swap' ? 'active' : ''}`}
            onClick={() => setTab('swap')}
          >
            Currencies &amp; Swap
          </button>
        </div>

        {tab === 'vault' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-group">
              <div className="field-header"><span>Deposit from Wallet → Vault ({sym})</span></div>
              <div className="input-box">
                <span className="input-prefix">{sym}</span>
                <input type="number" min="0" step="any" value={depVal} onChange={(e) => setDepVal(e.target.value)} />
                <div className="bet-actions">
                  <button type="button" onClick={() => setDepVal(formatInputNum(balance))}>
                    Max
                  </button>
                </div>
                <button
                  type="button"
                  className="sec-btn accent"
                  style={{ borderRadius: 0, height: 35 }}
                  onClick={() => {
                    if (depositToVault(Number.parseFloat(depVal) || 0)) setDepVal('0');
                  }}
                >
                  Deposit
                </button>
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>Withdraw from Vault → Wallet ({sym})</span></div>
              <div className="input-box">
                <span className="input-prefix">{sym}</span>
                <input type="number" min="0" step="any" value={witVal} onChange={(e) => setWitVal(e.target.value)} />
                <div className="bet-actions">
                  <button type="button" onClick={() => setWitVal(formatInputNum(vaultBalance))}>
                    Max
                  </button>
                </div>
                <button
                  type="button"
                  className="sec-btn"
                  style={{ borderRadius: 0, height: 35 }}
                  onClick={() => {
                    if (withdrawFromVault(Number.parseFloat(witVal) || 0)) setWitVal('0');
                  }}
                >
                  Withdraw
                </button>
              </div>
            </div>

            <p className="hint">
              Vaulted funds are isolated from bets so losing streaks on your active wallet cannot touch saved profits.
            </p>
          </div>
        ) : tab === 'paper' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                padding: '10px 12px',
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Hourly Free {curMeta.code} Faucet</div>
                <div className="hint">
                  {faucetStatus ??
                    (lastFaucetClaimAt && Date.now() - lastFaucetClaimAt < 3600000
                      ? 'Cooldown active (once per hour).'
                      : `Claim +${formatINR(curMeta.faucetAmount, sym)} added directly to active wallet.`)}
                </div>
              </div>
              <button
                type="button"
                className="sec-btn accent"
                onClick={() => {
                  const res = claimFaucet();
                  if (res.ok) {
                    setFaucetStatus(`Added +${formatINR(res.amount ?? curMeta.faucetAmount, sym)}!`);
                  } else if (res.waitSec) {
                    setFaucetStatus(`Wait ${Math.ceil(res.waitSec / 60)} min.`);
                  }
                }}
              >
                + {formatINR(curMeta.faucetAmount, sym)} Faucet
              </button>
            </div>

            <p className="hint">
              Or set your virtual {curMeta.code} wallet balance directly, or clear Vault back to {formatINR(0, sym)}.
            </p>
            <div className="btn-row">
              {curMeta.presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="sec-btn"
                  onClick={() => {
                    setBalance(preset);
                    openWalletModal(false);
                  }}
                >
                  Set {formatINR(preset, sym).replace(/\.0+$/, '')}
                </button>
              ))}
              <button type="button" className="sec-btn danger" onClick={resetVault}>
                Reset Vault {sym}0
              </button>
            </div>
            <div className="field-group">
              <div className="field-header"><span>Custom active wallet balance ({curMeta.code})</span></div>
              <div className="input-box">
                <span className="input-prefix">{sym}</span>
                <input type="number" min="0" step="any" value={customBal} onChange={(e) => setCustomBal(e.target.value)} />
                <button
                  type="button"
                  className="sec-btn accent"
                  style={{ borderRadius: 0, height: 35 }}
                  onClick={() => {
                    setBalance(Number.parseFloat(customBal) || 0);
                    openWalletModal(false);
                  }}
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 7, maxHeight: 190, overflowY: 'auto' }}>
              {CURRENCIES.map((c) => {
                const isActive = c.code === curMeta.code;
                const w = isActive ? { balance } : wallets[c.code] ?? { balance: c.starterBalance };
                return (
                  <button
                    key={c.code}
                    type="button"
                    className={`curr-grid-pill ${isActive ? 'active' : ''}`}
                    onClick={() => switchCurrency(c.code)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="coin-badge" style={{ color: c.color, background: c.iconBg }}>
                        {c.symbol}
                      </span>
                      <b>{c.code}</b>
                    </div>
                    <small>{formatINR(w.balance, c.symbol)}</small>
                  </button>
                );
              })}
            </div>

            <div className="cond-card">
              <div style={{ fontWeight: 700, fontSize: 13 }}>Instant FX / Crypto Swap</div>
              <div className="form-row-2">
                <div className="field-group">
                  <div className="field-header"><span>From</span></div>
                  <div className="input-box">
                    <select
                      value={swapFrom}
                      onChange={(e) => setSwapFrom(e.target.value as CurrencyCode)}
                      style={{ flex: 1, background: 'transparent', border: 'none', color: '#fff', padding: '0 8px' }}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code} style={{ background: '#171920' }}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field-group">
                  <div className="field-header"><span>To</span></div>
                  <div className="input-box">
                    <select
                      value={swapTo}
                      onChange={(e) => setSwapTo(e.target.value as CurrencyCode)}
                      style={{ flex: 1, background: 'transparent', border: 'none', color: '#fff', padding: '0 8px' }}
                    >
                      {CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code} style={{ background: '#171920' }}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="field-group">
                <div className="field-header">
                  <span>Amount ({swapFrom})</span>
                  <span>
                    Est:{' '}
                    {formatINR(
                      round8(
                        ((Number.parseFloat(swapAmt) || 0) * getCurrencyMeta(swapFrom).usdPrice) /
                          getCurrencyMeta(swapTo).usdPrice
                      ),
                      getCurrencyMeta(swapTo).symbol
                    )}
                  </span>
                </div>
                <div className="input-box">
                  <span className="input-prefix">{getCurrencyMeta(swapFrom).symbol}</span>
                  <input type="number" min="0" step="any" value={swapAmt} onChange={(e) => setSwapAmt(e.target.value)} />
                  <button
                    type="button"
                    className="sec-btn accent"
                    style={{ borderRadius: 0, height: 35 }}
                    onClick={() => {
                      const amt = Number.parseFloat(swapAmt) || 0;
                      const ok = convertCurrency(swapFrom, swapTo, amt);
                      setSwapMsg(ok ? `Swapped ${swapFrom} → ${swapTo}!` : 'Insufficient balance or invalid pair.');
                    }}
                  >
                    Swap Now
                  </button>
                </div>
              </div>
              {swapMsg && <div className="hint" style={{ color: 'var(--green)' }}>{swapMsg}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
