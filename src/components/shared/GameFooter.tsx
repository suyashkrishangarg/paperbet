import { BarChart2, Info, Maximize2, Settings, ShieldCheck } from 'lucide-react';
import { wipeAllLocalData } from '../../store/wipeData';
import React, { useEffect, useRef, useState } from 'react';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const GameFooter: React.FC = () => {
  const settings = useSimulatorStore((s) => s.settings);
  const seeds = useSimulatorStore((s) => s.seeds);
  const liveOpen = useSimulatorStore((s) => s.liveStats.open);
  const updateSettings = useSimulatorStore((s) => s.updateSettings);
  const setLiveStatsUI = useSimulatorStore((s) => s.setLiveStatsUI);
  const openFairnessModal = useSimulatorStore((s) => s.openFairnessModal);
  const openGameInfoModal = useSimulatorStore((s) => s.openGameInfoModal);
  const resetSession = useSimulatorStore((s) => s.resetSession);

  const [popOpen, setPopOpen] = useState(false);
  const [popPos, setPopPos] = useState({ left: 16, bottom: 60 });
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!popOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('#reactSettingsPopover') && !target.closest('#reactSettingsBtn')) {
        setPopOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [popOpen]);

  const togglePopover = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!popOpen && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setPopPos({
        left: Math.max(12, Math.min(window.innerWidth - 286, r.left)),
        bottom: window.innerHeight - r.top + 8,
      });
    }
    setPopOpen((o) => !o);
  };

  return (
    <>
      <div className="board-footer">
        <div className="game-tools">
          <button
            ref={btnRef}
            id="reactSettingsBtn"
            type="button"
            className={`tool-icon-btn ${popOpen ? 'active' : ''}`}
            title="Game settings"
            onClick={togglePopover}
          >
            <Settings size={16} />
          </button>
          <button
            type="button"
            className={`tool-icon-btn ${settings.theatreMode ? 'active' : ''}`}
            title="Theatre mode"
            onClick={() => updateSettings({ theatreMode: !settings.theatreMode })}
          >
            <Maximize2 size={16} />
          </button>
          <button
            type="button"
            className={`tool-icon-btn ${liveOpen ? 'active' : ''}`}
            title="Live stats graph"
            onClick={() => setLiveStatsUI({ open: !liveOpen })}
          >
            <BarChart2 size={16} />
          </button>
          <button
            type="button"
            className="tool-icon-btn"
            title="Game info & hotkeys"
            onClick={() => openGameInfoModal(true)}
          >
            <Info size={16} />
          </button>
        </div>

        <div className="footer-right">
          <span className="nonce-chip">
            Pair bets: <b>{seeds.pairBets}</b> · Next nonce: <b>{seeds.nonce}</b>
          </span>
          <button type="button" className="fairness-btn" onClick={() => openFairnessModal('seeds')}>
            <ShieldCheck size={15} style={{ color: 'var(--green)' }} />
            Fairness
          </button>
        </div>
      </div>

      {popOpen && (
        <div
          id="reactSettingsPopover"
          className="settings-popover"
          style={{ left: popPos.left, bottom: popPos.bottom }}
        >
          <label className="setting-row">
            <span>Sound<small>Win, loss and cash-out sounds</small></span>
            <input
              type="checkbox"
              checked={settings.sound}
              onChange={(e) => updateSettings({ sound: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            <span>Instant bets<small>Skip the result animation</small></span>
            <input
              type="checkbox"
              checked={settings.instant}
              onChange={(e) =>
                updateSettings({
                  instant: e.target.checked,
                  ultraFast: e.target.checked ? false : settings.ultraFast,
                })
              }
            />
          </label>
          <label className="setting-row">
            <span>Fast simulation<small>50 bets per tick on auto</small></span>
            <input
              type="checkbox"
              checked={settings.ultraFast}
              onChange={(e) =>
                updateSettings({
                  ultraFast: e.target.checked,
                  instant: e.target.checked ? false : settings.instant,
                })
              }
            />
          </label>
          <label className="setting-row">
            <span>Animations</span>
            <input
              type="checkbox"
              checked={settings.animations}
              onChange={(e) => updateSettings({ animations: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            <span>Max bet button</span>
            <input
              type="checkbox"
              checked={settings.showMaxBet}
              onChange={(e) => updateSettings({ showMaxBet: e.target.checked })}
            />
          </label>
          <label className="setting-row">
            <span>Dice hotkeys<small>Space bets, A and S halve or double</small></span>
            <input
              type="checkbox"
              checked={settings.hotkeys}
              onChange={(e) => updateSettings({ hotkeys: e.target.checked })}
            />
          </label>
          <div className="field-group settings-sep">
            <div className="field-header"><span>Max bet cap ({settings.currencySymbol}, 0 = off)</span></div>
            <div className="input-box">
              <span className="input-prefix">{settings.currencySymbol}</span>
              <input
                type="number"
                min="0"
                step="any"
                value={settings.maxBetCap}
                onChange={(e) =>
                  updateSettings({ maxBetCap: Math.max(0, Number.parseFloat(e.target.value) || 0) })
                }
              />
            </div>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="sec-btn sm"
              style={{ flex: 1 }}
              onClick={() => {
                setPopOpen(false);
                openGameInfoModal(true);
              }}
            >
              Hotkeys &amp; info
            </button>
            <button
              type="button"
              className="sec-btn sm danger"
              onClick={() => {
                if (window.confirm(`Reset active ${settings.currencyCode} wallet, Vault, seeds, and stats?`)) {
                  resetSession();
                  setPopOpen(false);
                }
              }}
            >
              Reset session
            </button>
          </div>
          <button
            type="button"
            className="sec-btn sm danger"
            onClick={() => {
              if (window.confirm('Delete ALL PaperBet data in this browser? Balances, bet history, strategies, settings and local accounts will be erased. This cannot be undone.')) wipeAllLocalData();
            }}
          >
            Delete all my data
          </button>
        </div>
      )}
    </>
  );
};
