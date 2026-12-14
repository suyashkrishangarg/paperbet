import React, { useEffect } from 'react';
import { useStrategyShare } from '../strategy/shareStore';
import { formatINR, formatInputNum, round8 } from '../../engine/math';
import { actionSupported, describeCondition } from '../../engine/strategies';
import { conditionNeedsPro } from '../../premium/features';
import { useProStatus } from '../../premium/usePremium';
import type { PlayMode } from '../../engine/types';
import type { GameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { AutoVaultCard } from './AutoVaultCard';
import { BetAmountInput } from './BetAmountInput';
import { SpeedPills } from './SpeedPills';

interface GamePanelProps {
  runner: GameRunner;
  /** Game settings (risk, rows, mines...). Shown in every mode, locked while a run is active. */
  settings?: React.ReactNode;
  /** Replaces the default manual Bet button (interactive games: Cashout, Hit/Stand, ...). */
  manual?: React.ReactNode;
  /** Short note under the settings in Auto/Strategy, e.g. how the game is auto-played. */
  autoNote?: React.ReactNode;
  /** Hide the bet amount while a manual round is in progress. */
  lockBet?: boolean;
}

const Toggle: React.FC<{ value: 'reset' | 'increase'; onChange: (v: 'reset' | 'increase') => void; disabled?: boolean }> = ({ value, onChange, disabled }) => (
  <div className="toggle-pill">
    {(['reset', 'increase'] as const).map((v) => (
      <button key={v} type="button" disabled={disabled} className={value === v ? 'active' : ''} onClick={() => onChange(v)}>
        {v === 'reset' ? 'Reset' : 'Increase'}
      </button>
    ))}
  </div>
);

export const GamePanel: React.FC<GamePanelProps> = ({ runner, settings, manual, autoNote, lockBet }) => {
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const hotkeys = useSimulatorStore((s) => s.settings.hotkeys);
  const strategies = useSimulatorStore((s) => s.strategies);
  const runStats = useSimulatorStore((s) => s.runStats);
  const setActiveStrategyId = useSimulatorStore((s) => s.setActiveStrategyId);
  const openStrategyModal = useSimulatorStore((s) => s.openStrategyModal);
  const showShare = useStrategyShare((s) => s.show);
  const openBacktestModal = useSimulatorStore((s) => s.openBacktestModal);

  const { mode, running, auto, setAuto, activeStrat } = runner;
  const strat = activeStrat;
  const { pro } = useProStatus();
  const unsupported = strat ? strat.conditions.filter((c) => !actionSupported(runner.gameId, c.action)).length : 0;

  const primary = () => {
    if (mode === 'manual') runner.placeManual();
    else if (running) runner.stop();
    else runner.start();
  };

  // Space = bet / start / stop (when hotkeys are on and no input has focus).
  useEffect(() => {
    if (!hotkeys) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ') return;
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag) || document.querySelector('.modal-backdrop')) return;
      if (mode === 'manual' && manual) return;
      e.preventDefault();
      primary();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  return (
    <div className="sidebar">
      <div className="mode-tabs">
        {(['manual', 'auto', 'strategy'] as PlayMode[]).map((m) => (
          <button key={m} type="button" className={`mode-tab ${mode === m ? 'active' : ''}`} onClick={() => runner.setMode(m)}>
            {m === 'manual' ? 'Manual' : m === 'auto' ? 'Auto' : 'Strategy'}
          </button>
        ))}
      </div>

      <BetAmountInput value={runner.betAmount} onChange={runner.setBetAmount} disabled={running || lockBet} />

      {settings && <fieldset className="panel-settings" disabled={running}>{settings}</fieldset>}

      {mode !== 'manual' && autoNote && <div className="panel-note">{autoNote}</div>}

      {mode === 'auto' && (
        <>
          <div className="field-group">
            <div className="field-header"><span>Number of bets</span><span className="dim">0 = ∞</span></div>
            <div className="input-box">
              <input type="number" min="0" step="1" value={auto.numBets} disabled={running} onChange={(e) => setAuto({ numBets: e.target.value })} />
              <div className="bet-actions">
                {['10', '100', '0'].map((n) => (
                  <button key={n} type="button" disabled={running} onClick={() => setAuto({ numBets: n })}>{n === '0' ? '∞' : n}</button>
                ))}
              </div>
            </div>
          </div>

          {(['Win', 'Loss'] as const).map((k) => {
            const modeKey = k === 'Win' ? 'onWinMode' : 'onLossMode';
            const pctKey = k === 'Win' ? 'onWinPct' : 'onLossPct';
            return (
              <div className="field-group" key={k}>
                <div className="field-header"><span>On {k.toLowerCase()}</span></div>
                <div className="strategy-row">
                  <Toggle value={auto[modeKey]} disabled={running} onChange={(v) => setAuto({ [modeKey]: v } as never)} />
                  <div className="input-box">
                    <input type="number" step="any" disabled={running || auto[modeKey] === 'reset'} value={auto[pctKey]} onChange={(e) => setAuto({ [pctKey]: e.target.value } as never)} />
                    <span className="input-suffix">%</span>
                  </div>
                </div>
              </div>
            );
          })}

          <div className="field-row-2">
            <div className="field-group">
              <div className="field-header"><span>Stop on profit</span></div>
              <div className="input-box">
                <span className="input-prefix">{sym}</span>
                <input type="number" min="0" step="any" disabled={running} value={auto.stopOnProfit} onChange={(e) => setAuto({ stopOnProfit: e.target.value })} />
              </div>
            </div>
            <div className="field-group">
              <div className="field-header"><span>Stop on loss</span></div>
              <div className="input-box">
                <span className="input-prefix">{sym}</span>
                <input type="number" min="0" step="any" disabled={running} value={auto.stopOnLoss} onChange={(e) => setAuto({ stopOnLoss: e.target.value })} />
              </div>
            </div>
          </div>
        </>
      )}

      {mode === 'strategy' && strategies.length === 0 && (
        <div className="strat-empty">
          <b>No strategy yet</b>
          <span>Start from Martingale, Paroli or D'Alembert, or import one an AI wrote from a video (<a href="/docs/strategy-json" target="_blank" rel="noopener">how it works</a>).</span>
          <div className="btn-row">
            <button type="button" className="sec-btn sm accent" onClick={() => openStrategyModal(null)}>New strategy</button>
            <button type="button" className="sec-btn sm" onClick={() => showShare('import')}>Import</button>
          </div>
        </div>
      )}

      {mode === 'strategy' && strategies.length > 0 && (
        <>
          <div className="field-group">
            <div className="field-header"><span>Strategy</span><span className="dim">{strategies.length} saved</span></div>
            <div className="input-box">
              <select
                value={strat?.id ?? ''}
                disabled={running}
                onChange={(e) => {
                  setActiveStrategyId(e.target.value);
                  const found = strategies.find((x) => x.id === e.target.value);
                  if (found) runner.applyStrategy(found);
                }}
              >
                {strategies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="strat-btn-grid">
            <button type="button" className="sec-btn sm" disabled={running} onClick={() => openStrategyModal(null)}>New</button>
            <button type="button" className="sec-btn sm" disabled={running || !strat} onClick={() => strat && openStrategyModal(strat.id)}>Edit</button>
            <button type="button" className="sec-btn sm" onClick={() => showShare(strat ? 'share' : 'import')}>Import / share</button>
          </div>

          <div className="field-group">
            <div className="field-header"><span>Number of bets</span><span className="dim">0 = ∞</span></div>
            <div className="input-box">
              <input type="number" min="0" step="1" value={runner.stratNumBets} disabled={running} onChange={(e) => runner.setStratNumBets(e.target.value)} />
            </div>
          </div>

          <div className="strat-preview">
            {!strat ? (
              <div className="hint">Pick a strategy above.</div>
            ) : strat.conditions.length === 0 ? (
              <div className="hint">No rules: flat betting.</div>
            ) : (
              strat.conditions.map((c, i) => (
                <div key={i} className={`strat-rule-chip ${actionSupported(runner.gameId, c.action) ? '' : 'muted'}`}>
                  {i + 1}. {describeCondition(c, sym)}{!pro && conditionNeedsPro(c) && <span className="pro-tag">PRO</span>}
                </div>
              ))
            )}
          </div>
          {unsupported > 0 && (
            <div className="panel-note">
              {unsupported} rule{unsupported > 1 ? 's' : ''} don’t apply to this game and will be skipped.
            </div>
          )}
          <button type="button" className="sec-btn sm" onClick={() => openBacktestModal(true)}>
            Backtest this strategy on {runner.adapter.id === 'dragonTower' ? 'Dragon Tower' : runner.adapter.id === 'videoPoker' ? 'Video Poker' : runner.adapter.id.charAt(0).toUpperCase() + runner.adapter.id.slice(1)}
          </button>
        </>
      )}

      {mode !== 'manual' && <AutoVaultCard />}

      <div className="main-action">
        {mode === 'manual' && manual ? (
          manual
        ) : (
          <button type="button" className={`primary-btn ${running ? 'stop' : ''}`} onClick={primary}>
            {running ? (runner.runType === 'strategy' ? 'Stop strategy' : 'Stop autobet') : mode === 'manual' ? 'Bet' : mode === 'auto' ? 'Start autobet' : 'Start strategy'}
          </button>
        )}
      </div>

      <SpeedPills />

      {running && (
        <div className="run-hud">
          <div className="run-hud-item"><span>Bets</span><b>{runStats.bets}</b></div>
          <div className="run-hud-item"><span>Next bet</span><b>{formatINR(runner.currentRunBet, sym)}</b></div>
          <div className="run-hud-item">
            <span>Profit</span>
            <b className={runStats.profit > 0 ? 'pos' : runStats.profit < 0 ? 'neg' : ''}>
              {runStats.profit > 0 ? '+' : ''}{formatINR(runStats.profit, sym)}
            </b>
          </div>
          <div className="run-hud-item">
            <span>Streak</span>
            <b>{runStats.winStreak > 0 ? `${runStats.winStreak}W` : runStats.lossStreak > 0 ? `${runStats.lossStreak}L` : '0'}</b>
          </div>
        </div>
      )}

      {runner.status.text && <div className={`status-line ${runner.status.tone}`}>{runner.status.text}</div>}
    </div>
  );
};

/** Helper for games with a "Profit on win" readout. */
export const profitOnWin = (bet: string, mult: number) => formatInputNum(round8((Number.parseFloat(bet) || 0) * Math.max(0, mult - 1)));
