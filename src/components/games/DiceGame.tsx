import { ArrowLeftRight } from 'lucide-react';
import { strategyNeedsPro } from '../../premium/features';
import { requirePro } from '../../premium/usePremium';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeDiceParamsFromChance,
  computeDiceParamsFromTarget,
  computeDicePayout,
  evaluateDiceWin,
  rollStakeDice,
} from '../../engine/games/dice';
import { formatINR, formatInputNum, round8, roundHalfUp } from '../../engine/math';
import {
  createEmptyRunStats,
  stepDiceSimulation,
  type DiceWorkerConfig,
  type StopBannerInfo,
} from '../../engine/runners/diceRunner';
import { describeCondition } from '../../engine/strategies';
import type { DiceConditionSide, PlayMode, StrategyDefinition } from '../../engine/types';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxLoss, sfxTick, sfxWin } from '../../utils/sound';
import { AutoVaultCard } from '../shared/AutoVaultCard';
import { BetAmountInput } from '../shared/BetAmountInput';
import { GameFooter } from '../shared/GameFooter';
import { SpeedPills } from '../shared/SpeedPills';

interface DiceGameProps {
  onBpsChange: (bps: number | null) => void;
}

export const DiceGame: React.FC<DiceGameProps> = ({ onBpsChange }) => {
  const balance = useSimulatorStore((s) => s.balance);
  const vaultBalance = useSimulatorStore((s) => s.vaultBalance);
  const seeds = useSimulatorStore((s) => s.seeds);
  const settings = useSimulatorStore((s) => s.settings);
  const autoVault = useSimulatorStore((s) => s.autoVault);
  const autoReload = useSimulatorStore((s) => s.autoReload);
  const strategies = useSimulatorStore((s) => s.strategies);
  const activeStrategyId = useSimulatorStore((s) => s.activeStrategyId);
  const recentRolls = useSimulatorStore((s) => s.recentRolls);
  const runStats = useSimulatorStore((s) => s.runStats);

  const setActiveStrategyId = useSimulatorStore((s) => s.setActiveStrategyId);
  const deleteStrategy = useSimulatorStore((s) => s.deleteStrategy);
  const importStrategies = useSimulatorStore((s) => s.importStrategies);
  const openStrategyModal = useSimulatorStore((s) => s.openStrategyModal);
  const openFairnessModal = useSimulatorStore((s) => s.openFairnessModal);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const applyDiceWorkerBatch = useSimulatorStore((s) => s.applyDiceWorkerBatch);
  const beginNewRunStats = useSimulatorStore((s) => s.beginNewRunStats);

  const sym = settings.currencySymbol;
  const activeStrat = strategies.find((s) => s.id === activeStrategyId) ?? strategies[0];

  const [mode, setMode] = useState<PlayMode>('manual');
  const [betAmount, setBetAmount] = useState('0.01');
  const [condition, setCondition] = useState<DiceConditionSide>('above');
  const [target, setTarget] = useState(45.0);
  const [winChance, setWinChance] = useState(55.0);
  const [multiplier, setMultiplier] = useState(1.8);
  const [exactMultiplier, setExactMultiplier] = useState(99 / 55);

  const [autoNumBets, setAutoNumBets] = useState('0');
  const [stratNumBets, setStratNumBets] = useState('0');
  const [onWinMode, setOnWinMode] = useState<'reset' | 'increase'>('reset');
  const [onWinPct, setOnWinPct] = useState('0');
  const [onLossMode, setOnLossMode] = useState<'reset' | 'increase'>('reset');
  const [onLossPct, setOnLossPct] = useState('100');
  const [stopOnProfit, setStopOnProfit] = useState('0');
  const [stopOnLoss, setStopOnLoss] = useState('0');

  const [running, setRunning] = useState(false);
  const [runType, setRunType] = useState<'auto' | 'strategy' | null>(null);
  const [currentRunBet, setCurrentRunBet] = useState(0.01);
  const [status, setStatus] = useState<{ text: string; tone: '' | 'warn' | 'ok' }>({ text: '', tone: '' });
  const [stopBanner, setStopBanner] = useState<StopBannerInfo | null>(null);
  const [lastFloatRoll, setLastFloatRoll] = useState<{ roll: number; won: boolean } | null>(null);

  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState('');

  const workerRef = useRef<Worker | null>(null);
  const fbTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fbConfigRef = useRef<DiceWorkerConfig | null>(null);
  const runStartTimeRef = useRef(0);
  const lastTickRef = useRef(-1);

  const syncFromChance = useCallback(
    (rawChance: number, condOverride?: DiceConditionSide) => {
      const c = condOverride ?? condition;
      const val = Number.isNaN(rawChance) ? 49.5 : rawChance;
      const p = computeDiceParamsFromChance(val, c);
      setWinChance(p.winChance);
      setTarget(p.target);
      setMultiplier(p.multiplier);
      setExactMultiplier(p.exactMultiplier);
    },
    [condition]
  );

  const syncFromTarget = useCallback(
    (rawTarget: number) => {
      const val = Number.isNaN(rawTarget) ? 50.5 : rawTarget;
      const p = computeDiceParamsFromTarget(val, condition);
      setTarget(p.target);
      setWinChance(p.winChance);
      setMultiplier(p.multiplier);
      setExactMultiplier(p.exactMultiplier);
    },
    [condition]
  );

  const syncFromMultiplier = useCallback(
    (rawMult: number, condOverride?: DiceConditionSide) => {
      const val = Number.isNaN(rawMult) || rawMult <= 0 ? 2 : rawMult;
      const clamped = Math.min(9900, Math.max(1.0102, val));
      syncFromChance(roundHalfUp(99 / clamped, 2), condOverride);
    },
    [syncFromChance]
  );

  const applyStratDefaults = useCallback(
    (strat: StrategyDefinition) => {
      setBetAmount(formatInputNum(strat.defaults.betAmount));
      setCondition(strat.defaults.condition);
      syncFromMultiplier(strat.defaults.multiplier, strat.defaults.condition);
    },
    [syncFromMultiplier]
  );

  const flipCondition = useCallback(() => {
    setCondition((prev) => {
      const next: DiceConditionSide = prev === 'above' ? 'below' : 'above';
      setTarget((t) => roundHalfUp(100 - t, 2));
      return next;
    });
  }, []);

  // Sync live settings changes into active Dice Web Worker
  useEffect(() => {
    if (workerRef.current && running) {
      workerRef.current.postMessage({
        type: 'updateSettings',
        settings: {
          maxBetCap: settings.maxBetCap,
          logStopEvents: settings.logStopEvents,
          instant: settings.instant,
          ultraFast: settings.ultraFast,
        },
        autoVault,
        autoReload,
      });
    }
  }, [settings.maxBetCap, settings.logStopEvents, settings.instant, settings.ultraFast, autoVault, autoReload, running]);

  const stopRun = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'stop' });
    } else {
      if (fbTimerRef.current) clearTimeout(fbTimerRef.current);
      fbTimerRef.current = null;
      fbConfigRef.current = null;
      setRunning(false);
      onBpsChange(null);
      setStatus({ text: 'Stopped manually', tone: '' });
    }
  }, [onBpsChange]);

  useEffect(() => {
    return () => {
      if (workerRef.current) workerRef.current.terminate();
      if (fbTimerRef.current) clearTimeout(fbTimerRef.current);
      onBpsChange(null);
    };
  }, [onBpsChange]);

  const executeManual = useCallback(() => {
    setStopBanner(null);
    const bet = round8(Math.max(0, Number.parseFloat(betAmount) || 0));
    if (settings.maxBetCap > 0 && bet > settings.maxBetCap + 1e-9) {
      setStatus({ text: `Bet ${formatINR(bet, sym)} exceeds Max Bet Cap ${formatINR(settings.maxBetCap, sym)}`, tone: 'warn' });
      return;
    }
    if (bet > balance + 1e-9) {
      setStatus({ text: `Insufficient balance for ${formatINR(bet, sym)}`, tone: 'warn' });
      return;
    }
    setStatus({ text: '', tone: '' });

    const { rollInt, roll } = rollStakeDice({
      serverSeed: seeds.serverSeed,
      clientSeed: seeds.clientSeed,
      nonce: seeds.nonce,
    });
    const won = evaluateDiceWin(rollInt, target, condition);
    const payout = computeDicePayout(bet, won, exactMultiplier);
    if (won) sfxWin();
    else sfxLoss();
    setLastFloatRoll({ roll, won });

    recordSingleOutcome({
      gameId: 'dice',
      bet,
      payout,
      multiplier,
      won,
      outcome: roll.toFixed(2),
      targetLabel: `${condition === 'above' ? 'Over' : 'Under'} ${target.toFixed(2)}`,
      note: 'Manual',
    });
  }, [betAmount, settings.maxBetCap, sym, balance, seeds, target, condition, exactMultiplier, multiplier, recordSingleOutcome]);

  const startAutoOrStrategy = useCallback(() => {
    if (mode === 'manual') return;
    if (mode === 'strategy' && !activeStrat) {
      setStatus({ text: 'Create or select a custom strategy first (+ New).', tone: 'warn' });
      openStrategyModal(null);
      return;
    }
    if (mode === 'strategy' && strategyNeedsPro(activeStrat) && !requirePro(`"${activeStrat!.name}" uses Pro rules.`)) return;
    setStopBanner(null);

    const baseBet = round8(Math.max(0, Number.parseFloat(betAmount) || 0));
    if (baseBet > balance + 1e-9) {
      const targetBal = autoReload.target > 0 ? autoReload.target : balance;
      if (!autoReload.enabled || vaultBalance <= 1e-9 || targetBal < baseBet) {
        const msg = `Starting bet ${formatINR(baseBet, sym)} exceeds balance ${formatINR(balance, sym)}`;
        setStatus({ text: msg, tone: 'warn' });
        setStopBanner({ tone: 'danger', title: 'Cannot Start — Insufficient Balance', detailHtml: msg });
        return;
      }
    }

    const stState = useSimulatorStore.getState();
    const betsLeft = Math.max(0, Number.parseInt(mode === 'auto' ? autoNumBets : stratNumBets, 10) || 0);
    beginNewRunStats();
    setRunning(true);
    setRunType(mode);
    setCurrentRunBet(baseBet);
    runStartTimeRef.current = performance.now();

    const config: DiceWorkerConfig = {
      runType: mode,
      balance: stState.balance,
      vaultBalance: stState.vaultBalance,
      initialBalance: stState.balance,
      vaultTrackProfit: 0,
      autoVault: { ...stState.autoVault },
      autoReload: { ...stState.autoReload },
      serverSeed: stState.seeds.serverSeed,
      clientSeed: stState.seeds.clientSeed,
      nonce: stState.seeds.nonce,
      pairBets: stState.seeds.pairBets,
      betsLeft,
      ctx: {
        initialBet: baseBet,
        currentBet: baseBet,
        initialChance: winChance,
        winChance,
        initialCondition: condition,
        condition,
        target,
        multiplier,
        exactMultiplier,
      },
      autoCfg: {
        onWinMode,
        onWinPct: Number.parseFloat(onWinPct) || 0,
        onLossMode,
        onLossPct: Number.parseFloat(onLossPct) || 0,
        stopOnProfit: Number.parseFloat(stopOnProfit) || 0,
        stopOnLoss: Number.parseFloat(stopOnLoss) || 0,
      },
      strategy: activeStrat ? JSON.parse(JSON.stringify(activeStrat)) : null,
      runStats: createEmptyRunStats(),
      liveStats: { ...stState.liveStats },
      settings: {
        maxBetCap: stState.settings.maxBetCap,
        logStopEvents: stState.settings.logStopEvents,
        instant: stState.settings.instant,
        ultraFast: stState.settings.ultraFast,
      },
    };

    try {
      if (!workerRef.current) {
        workerRef.current = new Worker(new URL('../../engine/runners/diceWorker.ts', import.meta.url), {
          type: 'module',
        });
      }
      workerRef.current.onmessage = (e: MessageEvent) => {
        if (e.data?.type !== 'batch') return;
        const p = e.data.payload;
        applyDiceWorkerBatch(p);
        setCondition(p.condition);
        setTarget(p.target);
        setWinChance(p.winChance);
        setMultiplier(p.multiplier);
        setExactMultiplier(p.exactMultiplier);
        setCurrentRunBet(p.currentBet);
        setBetAmount(formatInputNum(p.currentBet));

        if (p.lastRoll) {
          const stNow = useSimulatorStore.getState().settings;
          if (!stNow.instant && !stNow.ultraFast) {
            if (p.lastRoll.won) sfxWin();
            else sfxLoss();
          }
          setLastFloatRoll({ roll: p.lastRoll.roll, won: p.lastRoll.won });
        }

        const elapsed = Math.max(0.05, (performance.now() - runStartTimeRef.current) / 1000);
        if (p.stopped) {
          setRunning(false);
          onBpsChange(null);
          if (p.stopped.statusText) setStatus({ text: p.stopped.statusText, tone: p.stopped.tone || '' });
          if (p.stopped.banner) setStopBanner(p.stopped.banner);
        } else {
          onBpsChange(p.runStats.bets / elapsed);
          const relTxt = p.runStats.reloads ? ` · Reloads: ${p.runStats.reloads}` : '';
          setStatus({
            text: `Running (${p.runStats.bets} bets · Next: ${formatINR(p.currentBet, sym)} · Profit: ${formatINR(p.runStats.profit, sym)} · Vault: ${formatINR(p.vaultBalance, sym)}${relTxt})`,
            tone: '',
          });
        }
      };
      workerRef.current.postMessage({ type: 'start', config });
    } catch {
      // Main-thread fallback
      fbConfigRef.current = config;
      const stepFb = () => {
        const cfg = fbConfigRef.current;
        if (!cfg) return;
        const stNow = useSimulatorStore.getState().settings;
        cfg.settings = {
          maxBetCap: stNow.maxBetCap,
          logStopEvents: stNow.logStopEvents,
          instant: stNow.instant,
          ultraFast: stNow.ultraFast,
        };
        const batch = cfg.settings.ultraFast ? 50 : 1;
        const logs: ReturnType<typeof Array> = [];
        const hist: { betNum: number; roll: number | null; profit: number }[] = [];
        const runHist: { betNum: number; roll: number | null; profit: number }[] = [];
        let lastR: { roll: number; won: boolean } | null = null;
        let stopFound: StopBannerInfo | null = null;
        let stopText = '';

        for (let i = 0; i < batch; i++) {
          const cont = stepDiceSimulation(cfg, {
            onLog: (entry) => logs.unshift(entry),
            onHist: (pt) => {
              hist.push({ betNum: pt.betNumAll, roll: pt.roll, profit: pt.profitAll });
              runHist.push({ betNum: pt.betNumRun, roll: pt.roll, profit: pt.profitRun });
            },
            onLastRoll: (r) => {
              lastR = { roll: r.roll, won: r.won };
            },
            onStop: (info) => {
              stopFound = info.banner ?? null;
              stopText = info.statusText;
            },
          });
          if (!cont) {
            fbConfigRef.current = null;
            break;
          }
        }
        applyDiceWorkerBatch({
          balance: cfg.balance,
          vaultBalance: cfg.vaultBalance,
          nonce: cfg.nonce,
          pairBets: cfg.pairBets,
          runStats: { ...cfg.runStats },
          liveStats: { ...cfg.liveStats },
          newLogs: logs as never[],
          newHist: hist,
          newRunHist: runHist,
        });
        setBetAmount(formatInputNum(cfg.ctx.currentBet));
        setCurrentRunBet(cfg.ctx.currentBet);
        if (lastR) setLastFloatRoll(lastR);
        if (!fbConfigRef.current) {
          setRunning(false);
          onBpsChange(null);
          if (stopText) setStatus({ text: stopText, tone: '' });
          if (stopFound) setStopBanner(stopFound);
        } else {
          fbTimerRef.current = setTimeout(stepFb, cfg.settings.ultraFast ? 2 : cfg.settings.instant ? 16 : 160);
        }
      };
      stepFb();
    }
  }, [
    mode,
    betAmount,
    balance,
    autoReload,
    vaultBalance,
    sym,
    autoNumBets,
    stratNumBets,
    beginNewRunStats,
    winChance,
    condition,
    target,
    multiplier,
    exactMultiplier,
    onWinMode,
    onWinPct,
    onLossMode,
    onLossPct,
    stopOnProfit,
    stopOnLoss,
    activeStrat,
    applyDiceWorkerBatch,
    onBpsChange,
  ]);

  // Dice Hotkeys when enabled
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!settings.hotkeys) return;
      const tag = (document.activeElement?.tagName ?? '').toUpperCase();
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
      if (document.querySelector('.modal-backdrop')) return;
      const k = e.key.toLowerCase();
      if (k === ' ') {
        e.preventDefault();
        if (mode === 'manual') executeManual();
        else if (running) stopRun();
        else startAutoOrStrategy();
      } else if (k === 's') {
        const cur = Number.parseFloat(betAmount) || 0;
        setBetAmount(formatInputNum(balance > 0 ? Math.min(balance, round8(cur * 2)) : round8(cur * 2)));
      } else if (k === 'a') {
        const cur = Number.parseFloat(betAmount) || 0;
        setBetAmount(formatInputNum(round8(Math.max(0, cur / 2))));
      } else if (k === 'd') {
        setBetAmount('0.00');
      } else if (k === 'q') {
        flipCondition();
      } else if (k === 'w') {
        syncFromChance(winChance + 1);
      } else if (k === 'e') {
        syncFromChance(winChance - 1);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [
    settings.hotkeys,
    mode,
    running,
    betAmount,
    balance,
    winChance,
    executeManual,
    stopRun,
    startAutoOrStrategy,
    flipCondition,
    syncFromChance,
  ]);

  const numericBet = Math.max(0, Number.parseFloat(betAmount) || 0);
  const profitOnWin = round8(numericBet * (exactMultiplier - 1));
  const diceRecent = recentRolls.filter((r) => r.gameId === 'dice');
  const noAnim = settings.instant || settings.ultraFast || !settings.animations;
  const lastDiceBet = useSimulatorStore((s) =>
    s.betLog.find((b) => b.gameId === 'dice' && !b.isStopEvent && !b.isReloadEvent)
  );

  return (
    <div className="game-shell">
      {/* Left Sidebar */}
      <div className="sidebar">
        <div className="mode-tabs">
          {(['manual', 'auto', 'strategy'] as PlayMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`mode-tab ${mode === m ? 'active' : ''}`}
              onClick={() => {
                if (running) stopRun();
                setMode(m);
                if (m === 'strategy' && activeStrat) applyStratDefaults(activeStrat);
              }}
            >
              {m === 'manual' ? 'Manual' : m === 'auto' ? 'Auto' : 'Strategy'}
            </button>
          ))}
        </div>

        <BetAmountInput value={betAmount} onChange={setBetAmount} disabled={running} />

        {mode === 'manual' && (
          <div className="field-group">
            <div className="field-header"><span>Profit on Win</span></div>
            <div className="input-box readonly">
              <span className="input-prefix">{sym}</span>
              <input type="text" readOnly value={formatInputNum(profitOnWin)} />
            </div>
          </div>
        )}

        {mode === 'auto' && (
          <>
            <div className="field-group">
              <div className="field-header"><span>Number of Bets (0 = ∞)</span></div>
              <div className="input-box">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={autoNumBets}
                  disabled={running}
                  onChange={(e) => setAutoNumBets(e.target.value)}
                />
                <div className="bet-actions">
                  <button type="button" disabled={running} onClick={() => setAutoNumBets('0')}>
                    ∞
                  </button>
                </div>
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>On Win</span></div>
              <div className="strategy-row">
                <div className="toggle-pill">
                  <button
                    type="button"
                    className={onWinMode === 'reset' ? 'active' : ''}
                    onClick={() => setOnWinMode('reset')}
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    className={onWinMode === 'increase' ? 'active' : ''}
                    onClick={() => setOnWinMode('increase')}
                  >
                    Increase
                  </button>
                </div>
                <div className="input-box">
                  <input type="number" step="any" value={onWinPct} onChange={(e) => setOnWinPct(e.target.value)} />
                  <span className="input-suffix">%</span>
                </div>
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>On Loss</span></div>
              <div className="strategy-row">
                <div className="toggle-pill">
                  <button
                    type="button"
                    className={onLossMode === 'reset' ? 'active' : ''}
                    onClick={() => setOnLossMode('reset')}
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    className={onLossMode === 'increase' ? 'active' : ''}
                    onClick={() => setOnLossMode('increase')}
                  >
                    Increase
                  </button>
                </div>
                <div className="input-box">
                  <input type="number" step="any" value={onLossPct} onChange={(e) => setOnLossPct(e.target.value)} />
                  <span className="input-suffix">%</span>
                </div>
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>Stop on Profit ({sym}, 0 = off)</span></div>
              <div className="input-box">
                <span className="input-prefix">{sym}</span>
                <input type="number" min="0" step="any" value={stopOnProfit} onChange={(e) => setStopOnProfit(e.target.value)} />
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>Stop on Loss ({sym}, 0 = off)</span></div>
              <div className="input-box">
                <span className="input-prefix">{sym}</span>
                <input type="number" min="0" step="any" value={stopOnLoss} onChange={(e) => setStopOnLoss(e.target.value)} />
              </div>
            </div>
          </>
        )}

        {mode === 'strategy' && (
          <>
            <div className="field-group">
              <div className="field-header"><span>Number of Bets (0 = ∞)</span></div>
              <div className="input-box">
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={stratNumBets}
                  disabled={running}
                  onChange={(e) => setStratNumBets(e.target.value)}
                />
                <div className="bet-actions">
                  <button type="button" disabled={running} onClick={() => setStratNumBets('0')}>
                    ∞
                  </button>
                </div>
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>Select Strategy</span></div>
              <div className="input-box">
                <select
                  value={activeStrat?.id ?? ''}
                  disabled={running || strategies.length === 0}
                  onChange={(e) => {
                    setActiveStrategyId(e.target.value);
                    const found = strategies.find((x) => x.id === e.target.value);
                    if (found) applyStratDefaults(found);
                  }}
                >
                  {strategies.length === 0 ? (
                    <option value="">No custom strategies yet — click + New</option>
                  ) : (
                    strategies.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {activeStrat?.defaults && (
              <div className="defaults-bar">
                <span>
                  Defaults:{' '}
                  <b>
                    {formatINR(activeStrat.defaults.betAmount, sym)} · {activeStrat.defaults.multiplier}× ·{' '}
                    {activeStrat.defaults.condition === 'below' ? 'Under' : 'Over'}
                  </b>
                </span>
                <button type="button" className="sec-btn sm" onClick={() => applyStratDefaults(activeStrat)}>
                  Apply
                </button>
              </div>
            )}

            <div className="strat-btn-grid">
              <button type="button" className="sec-btn sm accent" onClick={() => openStrategyModal(null)}>
                + New
              </button>
              <button
                type="button"
                className="sec-btn sm"
                disabled={!activeStrat}
                onClick={() => activeStrat && openStrategyModal(activeStrat.id)}
              >
                Edit
              </button>
              <button
                type="button"
                className="sec-btn sm danger"
                disabled={!activeStrat}
                onClick={() => {
                  if (activeStrat) deleteStrategy(activeStrat.id);
                }}
              >
                Delete
              </button>
            </div>

            <div className="field-group">
              <div className="field-header">
                <span>Active Conditions (Top → Bottom)</span>
                <button
                  type="button"
                  className="sec-btn sm"
                  style={{ padding: '2px 7px', fontSize: 10.5 }}
                  onClick={() => {
                    setJsonText(JSON.stringify(strategies, null, 2));
                    setJsonOpen(true);
                  }}
                >
                  JSON
                </button>
              </div>
              <div className="strat-preview">
                {!activeStrat ? (
                  <div className="hint">No strategy selected. Click &ldquo;+ New&rdquo; to build one, or import JSON.</div>
                ) : activeStrat.conditions.length === 0 ? (
                  <div className="hint">No conditions — flat betting.</div>
                ) : (
                  activeStrat.conditions.map((c, idx) => (
                    <div key={idx} className="strat-rule-chip">
                      {idx + 1}. {describeCondition(c)}
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {mode !== 'manual' && <AutoVaultCard />}

        <button
          type="button"
          className={`primary-btn ${running ? 'stop' : ''}`}
          onClick={() => {
            if (mode === 'manual') executeManual();
            else if (running) stopRun();
            else startAutoOrStrategy();
          }}
        >
          {running
            ? runType === 'strategy'
              ? 'Stop Strategy'
              : 'Stop Autobet'
            : mode === 'manual'
            ? 'Bet'
            : mode === 'auto'
            ? 'Start Autobet'
            : 'Start Strategy'}
        </button>

        <SpeedPills />

        {running && (
          <div className="run-hud">
            <div className="run-hud-item">
              <span>Run Bets</span>
              <b>{runStats.bets}</b>
            </div>
            <div className="run-hud-item">
              <span>Next Bet</span>
              <b>{formatINR(currentRunBet, sym)}</b>
            </div>
            <div className="run-hud-item">
              <span>Run Profit</span>
              <b style={{ color: runStats.profit > 0 ? 'var(--green)' : runStats.profit < 0 ? 'var(--red)' : '#fff' }}>
                {runStats.profit > 0 ? '+' : ''}
                {formatINR(runStats.profit, sym)}
              </b>
            </div>
            <div className="run-hud-item">
              <span>Streak / Reloads</span>
              <b>
                {runStats.winStreak > 0 ? `${runStats.winStreak}W` : runStats.lossStreak > 0 ? `${runStats.lossStreak}L` : '0'} ·{' '}
                {runStats.reloads} rel
              </b>
            </div>
          </div>
        )}

        <div className={`status-line ${status.tone}`}>{status.text}</div>
      </div>

      {/* Main Board */}
      <div className="board">
        <div className="history-strip">
          <div className="history-track">
            {diceRecent.map((r) => (
              <div
                key={r.id}
                className={`hist-pill ${r.won ? 'win' : 'loss'}`}
                title={`Nonce #${r.nonce} · Click to verify`}
                onClick={() =>
                  openFairnessModal('verify', {
                    gameId: 'dice',
                    serverSeed: r.serverSeed ?? seeds.serverSeed,
                    clientSeed: r.clientSeed ?? seeds.clientSeed,
                    nonce: r.nonce,
                  })
                }
              >
                {r.outcome}
              </div>
            ))}
          </div>
        </div>

        {stopBanner && (
          <div className={`stop-banner ${stopBanner.tone === 'danger' ? 'danger' : stopBanner.tone === 'success' ? 'success' : ''}`}>
            <div>
              <div className="stop-banner-title">{stopBanner.title}</div>
              <div className="stop-banner-detail" dangerouslySetInnerHTML={{ __html: stopBanner.detailHtml }} />
            </div>
            <button type="button" className="stop-banner-close" onClick={() => setStopBanner(null)}>
              &times;
            </button>
          </div>
        )}

        <div className="dice-readout" aria-live="polite">
          {lastFloatRoll ? (
            <>
              <div
                key={lastDiceBet?.id ?? 'r'}
                className={`dice-readout-roll ${lastFloatRoll.won ? 'win' : 'loss'} ${noAnim ? '' : 'pop'}`}
              >
                {lastFloatRoll.roll.toFixed(2)}
              </div>
              <div className={`dice-readout-delta ${lastFloatRoll.won ? 'win' : 'loss'}`}>
                {lastFloatRoll.won ? 'Win' : 'Loss'}
                {lastDiceBet && (
                  <>
                    {' · '}
                    {lastDiceBet.netProfit >= 0 ? '+' : '−'}
                    {formatINR(Math.abs(lastDiceBet.netProfit), sym)}
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="dice-readout-roll idle">0.00</div>
              <div className="dice-readout-delta">
                Roll {condition === 'above' ? 'over' : 'under'} {target.toFixed(2)} to win {multiplier.toFixed(2)}×
              </div>
            </>
          )}
        </div>

        <div className="slider-stage">
          <div className="slider-outer">
            <div className="track-wrap">
              {lastFloatRoll && (
                <div
                  className={`result-float ${lastFloatRoll.won ? 'win' : 'loss'} ${noAnim ? 'instant' : ''}`}
                  style={{ left: `${lastFloatRoll.roll}%` }}
                >
                  <div className={`result-dice-hex ${lastFloatRoll.won ? 'win' : 'loss'}`}>
                    {lastFloatRoll.roll.toFixed(2)}
                  </div>
                  <div className="result-needle" />
                </div>
              )}

              <div
                className="track-left"
                style={{
                  width: `${target}%`,
                  background: condition === 'above' ? 'var(--red)' : 'var(--green)',
                }}
              />
              <div
                className="track-right"
                style={{
                  width: `${100 - target}%`,
                  background: condition === 'above' ? 'var(--green)' : 'var(--red)',
                }}
              />
              <div className="thumb-visual" style={{ left: `${target}%` }}>
                <span />
                <span />
                <span />
              </div>
              <input
                type="range"
                className="dice-range"
                min={0}
                max={100}
                step={0.01}
                value={Math.min(98, Math.max(2, target))}
                onChange={(e) => {
                  const clamped = Math.min(98, Math.max(2, Number.parseFloat(e.target.value)));
                  const stepInt = Math.round(clamped);
                  if (stepInt !== lastTickRef.current) {
                    lastTickRef.current = stepInt;
                    sfxTick();
                  }
                  syncFromTarget(clamped);
                }}
              />
            </div>
          </div>

          <div className="scale-ticks-wrap">
            <div className="scale-ticks">
              <span>0</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>
        </div>

        <div className="params-bar">
          <div className="field-group">
            <div className="field-header"><span>Multiplier</span></div>
            <div className="input-box">
              <input
                type="number"
                min={1.0102}
                max={9900}
                step="any"
                value={multiplier.toFixed(4)}
                onChange={(e) => syncFromMultiplier(Number.parseFloat(e.target.value))}
              />
              <span className="input-suffix">×</span>
            </div>
          </div>

          <div className="field-group">
            <div className="field-header">
              <span>{condition === 'above' ? 'Roll Over' : 'Roll Under'}</span>
            </div>
            <div className="input-box">
              <input
                type="number"
                min={condition === 'above' ? 2.0 : 0.01}
                max={condition === 'above' ? 99.99 : 98.0}
                step="any"
                value={target.toFixed(2)}
                onChange={(e) => syncFromTarget(Number.parseFloat(e.target.value))}
              />
              <button
                type="button"
                className="swap-btn"
                title="Switch Roll Over / Roll Under"
                onClick={() => {
                  sfxTick();
                  flipCondition();
                }}
              >
                <ArrowLeftRight size={15} />
              </button>
            </div>
          </div>

          <div className="field-group">
            <div className="field-header"><span>Win Chance</span></div>
            <div className="input-box">
              <input
                type="number"
                min={0.01}
                max={98.0}
                step="any"
                value={winChance.toFixed(2)}
                onChange={(e) => syncFromChance(Number.parseFloat(e.target.value))}
              />
              <span className="input-suffix">%</span>
            </div>
          </div>
        </div>

        <GameFooter />
      </div>

      {/* Strategy JSON Export/Import Modal */}
      {jsonOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setJsonOpen(false);
          }}
        >
          <div className="modal" style={{ maxWidth: 560 }}>
            <div className="modal-header">
              <h2>Export / Import Strategies (JSON)</h2>
              <button type="button" className="close-btn" onClick={() => setJsonOpen(false)}>
                &times;
              </button>
            </div>
            <textarea
              className="mono"
              style={{
                width: '100%',
                height: 220,
                background: 'var(--bg-input)',
                color: '#fff',
                border: '2px solid var(--border)',
                borderRadius: 6,
                padding: 10,
              }}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />
            <div className="btn-row" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="sec-btn"
                onClick={() => {
                  if (navigator.clipboard) void navigator.clipboard.writeText(jsonText);
                }}
              >
                Copy JSON
              </button>
              <div className="btn-row">
                <button
                  type="button"
                  className="sec-btn"
                  onClick={() => setJsonText(JSON.stringify([activeStrat], null, 2))}
                >
                  Only Active Strat
                </button>
                <button
                  type="button"
                  className="sec-btn accent"
                  onClick={() => {
                    try {
                      let parsed = JSON.parse(jsonText);
                      if (!Array.isArray(parsed)) parsed = [parsed];
                      const count = importStrategies(parsed);
                      setStatus({
                        text: count > 0 ? `Imported ${count} strategy(s)` : 'No new non-duplicate strategies found.',
                        tone: count > 0 ? 'ok' : 'warn',
                      });
                      setJsonOpen(false);
                    } catch (err) {
                      window.alert('Invalid JSON: ' + String(err));
                    }
                  }}
                >
                  Import &amp; Merge
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
