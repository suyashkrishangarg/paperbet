import { Activity, ChevronDown, Coins, Home, Lock, Menu, Shield, User } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { CURRENCIES, getCurrencyMeta, type CurrencyCode } from '../../engine/currencies';
import { formatINR } from '../../engine/math';
import { ALL_GAMES } from '../../engine/games';
import { useAuthStore } from '../../store/useAuthStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { ProButton } from '../premium/PaywallModal';

interface TopbarProps {
  onOpenMobileMenu: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileMenu }) => {
  const activeView = useSimulatorStore((s) => s.activeView);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const balance = useSimulatorStore((s) => s.balance);
  const vaultBalance = useSimulatorStore((s) => s.vaultBalance);
  const wallets = useSimulatorStore((s) => s.wallets);
  const curCode = useSimulatorStore((s) => s.settings.currencyCode);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const currentUser = useAuthStore((s) => s.currentUser);

  const goHome = useSimulatorStore((s) => s.goHome);
  const switchCurrency = useSimulatorStore((s) => s.switchCurrency);
  const openWalletModal = useSimulatorStore((s) => s.openWalletModal);
  const openBacktestModal = useSimulatorStore((s) => s.openBacktestModal);
  const openRiskCalcModal = useSimulatorStore((s) => s.openRiskCalcModal);
  const openAccountModal = useSimulatorStore((s) => s.openAccountModal);

  const [currMenuOpen, setCurrMenuOpen] = useState(false);
  const [currSearch, setCurrSearch] = useState('');
  const [currFilter, setCurrFilter] = useState<'all' | 'crypto' | 'fiat'>('all');
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!currMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setCurrMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [currMenuOpen]);

  const meta = ALL_GAMES.find((g) => g.id === activeGame) ?? ALL_GAMES[0];
  const curMeta = getCurrencyMeta(curCode, sym);

  const filteredCurrencies = CURRENCIES.filter((c) => {
    if (currFilter !== 'all' && c.kind !== currFilter) return false;
    const q = currSearch.trim().toLowerCase();
    if (!q) return true;
    return c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
  });

  const handleSelectCurrency = (code: CurrencyCode) => {
    switchCurrency(code);
    setCurrMenuOpen(false);
  };

  return (
    <div className="topbar">
      <div className="topbar-left">
        <button type="button" className="mobile-menu-btn" onClick={onOpenMobileMenu} title="Games Menu">
          <Menu size={18} />
        </button>
        {activeView === 'game' ? (
          <>
            <button type="button" className="top-tool-btn" onClick={goHome} title="Back to Lobby">
              <Home size={14} />
              <span>Lobby</span>
            </button>
            <div className="game-title-pill">
              <h1 className="game-title-h1">{meta.name}</h1>
            </div>
            <span className="brand-badge hide-mobile">{meta.rtpLabel}</span>
          </>
        ) : (
          <>
            <div className="game-title-pill">
              <span>Lobby</span>
            </div>
            <span className="brand-badge hide-mobile">Paper money · No deposit</span>
          </>
        )}
      </div>

      <div className="topbar-right">
        <ProButton />
        <button
          type="button"
          className="top-tool-btn highlight hide-mobile"
          onClick={() => openBacktestModal(true)}
          title="100-Seed Parallel Batch & Dry-Run Simulator"
        >
          <Activity size={15} />
          <span>Backtest Lab</span>
        </button>
        <button
          type="button"
          className="top-tool-btn hide-mobile"
          onClick={() => openRiskCalcModal(true)}
          title="Loss Streak Probabilities & Bankroll Survival"
        >
          <Shield size={15} />
          <span>Risk Calc</span>
        </button>

        {/* Multi-currency paper wallet switcher */}
        <div className="wallet-dropdown-anchor" ref={dropdownRef}>
          <div className="wallet-bar">
            <button
              type="button"
              className="wallet-currency-trigger"
              onClick={() => setCurrMenuOpen((o) => !o)}
              title="Switch Currency (Crypto & Fiat)"
            >
              <span
                className="coin-badge"
                style={{ color: curMeta.color, background: curMeta.iconBg, borderColor: `${curMeta.color}44` }}
              >
                {curMeta.symbol}
              </span>
              <span className="wallet-amt-text">{formatINR(balance, curMeta.symbol)}</span>
              <span className="wallet-code-tag">{curMeta.code}</span>
              <ChevronDown size={13} style={{ color: 'var(--text-muted)' }} />
            </button>

            <div className="vault-bal" onClick={() => openWalletModal(true)} title="Open Paper Vault & FX">
              <Lock size={12} />
              <span>{formatINR(vaultBalance, curMeta.symbol)}</span>
            </div>

            <button type="button" className="wallet-btn" onClick={() => openWalletModal(true)}>
              Wallet
            </button>
          </div>

          {currMenuOpen && (
            <div className="currency-popover">
              <div className="curr-pop-head">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: 12.5 }}>
                  <Coins size={14} style={{ color: 'var(--green)' }} />
                  <span>Select Currency Wallet</span>
                </div>
                <div className="log-filter-pills">
                  {(['all', 'crypto', 'fiat'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      className={`log-filter-pill ${currFilter === k ? 'active' : ''}`}
                      onClick={() => setCurrFilter(k)}
                    >
                      {k === 'all' ? 'All' : k === 'crypto' ? 'Crypto' : 'Fiat'}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                className="nav-search"
                style={{ marginBottom: 8 }}
                placeholder="Search BTC, USD, ETH, INR..."
                value={currSearch}
                onChange={(e) => setCurrSearch(e.target.value)}
              />

              <div className="curr-pop-list">
                {filteredCurrencies.map((c) => {
                  const isActive = c.code === curMeta.code;
                  const w = isActive ? { balance, vaultBalance } : wallets[c.code] ?? { balance: c.starterBalance, vaultBalance: 0 };
                  const usdEq = w.balance * c.usdPrice;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      className={`curr-option-row ${isActive ? 'active' : ''}`}
                      onClick={() => handleSelectCurrency(c.code)}
                    >
                      <div className="curr-opt-left">
                        <span
                          className="coin-badge lg"
                          style={{ color: c.color, background: c.iconBg, borderColor: `${c.color}44` }}
                        >
                          {c.symbol}
                        </span>
                        <div>
                          <div className="curr-opt-code">
                            <b>{c.code}</b>
                            <span className="curr-kind-pill">{c.kind.toUpperCase()}</span>
                          </div>
                          <small>{c.name}</small>
                        </div>
                      </div>
                      <div className="curr-opt-right">
                        <b>{formatINR(w.balance, c.symbol)}</b>
                        <small>≈ ${usdEq.toLocaleString('en-US', { maximumFractionDigits: 2 })}</small>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="top-tool-btn"
          onClick={() => openAccountModal(true)}
          style={currentUser ? { borderColor: '#2c5e3b', color: '#7ff2c8' } : undefined}
        >
          <User size={15} />
          <span>{currentUser ? currentUser.username : 'Sign In'}</span>
        </button>
      </div>
    </div>
  );
};
