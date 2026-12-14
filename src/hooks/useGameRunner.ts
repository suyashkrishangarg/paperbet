import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { strategyNeedsPro } from '../premium/features';
import { requirePro } from '../premium/usePremium';
import { GAME_ADAPTERS, resolveRound, type GameParams, type RoundResult } from '../engine/adapters';
import { formatINR, formatInputNum, round8 } from '../engine/math';
import {
  createEmptyRunStats,
  stepDiceSimulation,
  type DiceWorkerConfig,
  type StopBannerInfo,
} from '../engine/runners/diceRunner';
import { applyStrategyDefaults, buildRunContext } from '../engine/runners/gameRun';
import type { BetLogEntry, GameId, PlayMode, ProfitPoint, StrategyDefinition } from '../engine/types';
import { useSimulatorStore } from '../store/useSimulatorStore';
import { sfxLoss, sfxWin } from '../utils/sound';

export interface LastRound {
  result: RoundResult;
  bet: number;
  netProfit: number;
  /** Increments every round so boards can re-trigger animations. */
  seq: number;
}

export interface AutoForm {
  numBets: string;
  onWinMode: 'reset' | 'increase';
  onWinPct: string;
  onLossMode: 'reset' | 'increase';
  onLossPct: string;
  stopOnProfit: string;
  stopOnLoss: string;
}

const DEFAULT_AUTO: AutoForm = {
  numBets: '0',
  onWinMode: 'reset',
  onWinPct: '0',
  onLossMode: 'reset',
  onLossPct: '100',
  stopOnProfit: '0',
  stopOnLoss: '0',
};

/**
 * Shared Manual / Auto / Strategy controller for every game.
 * Auto and Strategy run in a Web Worker (main-thread fallback) using the same engine as the Backtest Lab.
 */
export function useGameRunner(gameId: GameId, opts: { onBps?: (bps: number | null) => void } = {}) {
  const adapter = GAME_ADAPTERS[gameId];
  const storedParams = useSimulatorStore((s) => s.gameParams[gameId]);
  const setGameParams = useSimulatorStore((s) => s.setGameParams);
  const strategies = useSimulatorStore((s) => s.strategies);
  const activeStrategyId = useSimulatorStore((s) => s.activeStrategyId);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const applyBatch = useSimulatorStore((s) => s.applyDiceWorkerBatch);
  const beginNewRunStats = useSimulatorStore((s) => s.beginNewRunStats);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);

  const params: GameParams = useMemo(() => ({ ...adapter.defaultParams, ...(storedParams ?? {}) }), [adapter, storedParams]);
  const setParams = useCallback(
    (patch: GameParams) =>
      setGameParams(gameId, { ...adapter.defaultParams, ...(useSimulatorStore.getState().gameParams[gameId] ?? {}), ...patch }),
    [gameId, adapter, setGameParams]
  );

  const activeStrat: StrategyDefinition | undefined = strategies.find((s) => s.id === activeStrategyId) ?? strategies[0];

  const [mode, setModeState] = useState<PlayMode>('manual');
  const [betAmount, setBetAmount] = useState('1.00');
  const [auto, setAutoState] = useState<AutoForm>(DEFAULT_AUTO);
  const [stratNumBets, setStratNumBets] = useState('0');
  const [running, setRunning] = useState(false);
  const [runType, setRunType] = useState<'auto' | 'strategy' | null>(null);
  const [currentRunBet, setCurrentRunBet] = useState(0);
  const [status, setStatus] = useState<{ text: string; tone: '' | 'warn' | 'ok' }>({ text: '', tone: '' });
  const [stopBanner, setStopBanner] = useState<StopBannerInfo | null>(null);
  const [lastRound, setLastRound] = useState<LastRound | null>(null);

  const workerRef = useRef<Worker | null>(null);
  const fbTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fbConfigRef = useRef<DiceWorkerConfig | null>(null);
  const startRef = useRef(0);
  const seqRef = useRef(0);
  const onBps = opts.onBps;

  const setAuto = useCallback((patch: Partial<AutoForm>) => setAutoState((a) => ({ ...a, ...patch })), []);

  const pushLastRound = useCallback((result: RoundResult, bet: number) => {
    seqRef.current += 1;
    setLastRound({ result, bet, netProfit: round8(bet * result.payoutMult - bet), seq: seqRef.current });
  }, []);

  /* ── Manual: one instant bet through the game's adapter ── */
  const placeManual = useCallback((): RoundResult | null => {
    const st = useSimulatorStore.getState();
    const bet = round8(Math.max(0, Number.parseFloat(betAmount) || 0));
    if (bet > st.balance + 1e-9) {
      setStatus({ text: `Insufficient balance for ${formatINR(bet, sym)}`, tone: 'warn' });
      return null;
    }
    if (st.settings.maxBetCap > 0 && bet > st.settings.maxBetCap + 1e-9) {
      setStatus({ text: `Bet exceeds Max Bet Cap ${formatINR(st.settings.maxBetCap, sym)}`, tone: 'warn' });
      return null;
    }
    setStatus({ text: '', tone: '' });
    const res = resolveRound(gameId, params, { serverSeed: st.seeds.serverSeed, clientSeed: st.seeds.clientSeed, nonce: st.seeds.nonce });
    if (!st.settings.instant && !st.settings.ultraFast) (res.won ? sfxWin : sfxLoss)();
    recordSingleOutcome({
      gameId,
      bet,
      payout: round8(bet * res.payoutMult),
      multiplier: res.payoutMult,
      won: res.won,
      outcome: res.outcome,
      targetLabel: adapter.describe(params),
    });
    pushLastRound(res, bet);
    return res;
  }, [betAmount, sym, gameId, params, adapter, recordSingleOutcome, pushLastRound]);

  /* ── Auto / Strategy ── */
  const finish = useCallback(
    (text: string, tone: '' | 'warn' | 'ok', banner?: StopBannerInfo | null) => {
      setRunning(false);
      setRunType(null);
      onBps?.(null);
      if (text) setStatus({ text, tone });
      if (banner) setStopBanner(banner);
    },
    [onBps]
  );

  const handleBatch = useCallback(
    (p: {
      balance: number; vaultBalance: number; nonce: number; pairBets: number; currentBet: number;
      runStats: DiceWorkerConfig['runStats']; liveStats: DiceWorkerConfig['liveStats'];
      newLogs: BetLogEntry[]; newHist: ProfitPoint[]; newRunHist: ProfitPoint[];
      params?: GameParams;
      lastRoll?: { won: boolean; betAmount: number; outcome?: string; payoutMult?: number; detail?: unknown; roll: number } | null;
    }) => {
      applyBatch(p);
      setCurrentRunBet(p.currentBet);
      setBetAmount(formatInputNum(p.currentBet));
      if (p.params && gameId !== 'dice') setGameParams(gameId, p.params);
      if (p.lastRoll) {
        const stNow = useSimulatorStore.getState().settings;
        if (!stNow.instant && !stNow.ultraFast) (p.lastRoll.won ? sfxWin : sfxLoss)();
        pushLastRound(
          { payoutMult: p.lastRoll.payoutMult ?? 0, won: p.lastRoll.won, outcome: p.lastRoll.outcome ?? '', value: p.lastRoll.roll, detail: p.lastRoll.detail },
          p.lastRoll.betAmount
        );
      }
    },
    [applyBatch, gameId, setGameParams, pushLastRound]
  );

  const stop = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({ type: 'stop' });
    } else {
      if (fbTimerRef.current) clearTimeout(fbTimerRef.current);
      fbTimerRef.current = null;
      fbConfigRef.current = null;
      finish('Stopped manually', '');
    }
  }, [finish]);

  const start = useCallback(() => {
    if (mode === 'manual') return;
    if (mode === 'strategy' && !activeStrat) {
      setStatus({ text: 'Create or select a strategy first (+ New).', tone: 'warn' });
      useSimulatorStore.getState().openStrategyModal(null);
      return;
    }
    if (mode === 'strategy' && strategyNeedsPro(activeStrat) && !requirePro(`"${activeStrat!.name}" uses Pro rules.`)) return;
    setStopBanner(null);
    const st = useSimulatorStore.getState();
    const baseBet = round8(Math.max(0, Number.parseFloat(betAmount) || 0));
    if (baseBet > st.balance + 1e-9 && !(st.autoReload.enabled && st.vaultBalance > 0)) {
      const msg = `Starting bet ${formatINR(baseBet, sym)} exceeds balance ${formatINR(st.balance, sym)}`;
      setStatus({ text: msg, tone: 'warn' });
      setStopBanner({ tone: 'danger', title: 'Cannot start: insufficient balance', detailHtml: msg });
      return;
    }

    const config: DiceWorkerConfig = {
      runType: mode,
      balance: st.balance,
      vaultBalance: st.vaultBalance,
      initialBalance: st.balance,
      vaultTrackProfit: 0,
      autoVault: { ...st.autoVault },
      autoReload: { ...st.autoReload },
      serverSeed: st.seeds.serverSeed,
      clientSeed: st.seeds.clientSeed,
      nonce: st.seeds.nonce,
      pairBets: st.seeds.pairBets,
      betsLeft: Math.max(0, Number.parseInt(mode === 'auto' ? auto.numBets : stratNumBets, 10) || 0),
      ctx: buildRunContext(gameId, params, baseBet),
      autoCfg: {
        onWinMode: auto.onWinMode,
        onWinPct: Number.parseFloat(auto.onWinPct) || 0,
        onLossMode: auto.onLossMode,
        onLossPct: Number.parseFloat(auto.onLossPct) || 0,
        stopOnProfit: Number.parseFloat(auto.stopOnProfit) || 0,
        stopOnLoss: Number.parseFloat(auto.stopOnLoss) || 0,
      },
      strategy: mode === 'strategy' && activeStrat ? JSON.parse(JSON.stringify(activeStrat)) : null,
      runStats: createEmptyRunStats(),
      liveStats: { ...st.liveStats },
      settings: {
        maxBetCap: st.settings.maxBetCap,
        logStopEvents: st.settings.logStopEvents,
        instant: st.settings.instant,
        ultraFast: st.settings.ultraFast,
      },
    };

    beginNewRunStats();
    setRunning(true);
    setRunType(mode);
    setCurrentRunBet(baseBet);
    startRef.current = performance.now();

    const onProgress = (bets: number, profit: number, next: number) => {
      onBps?.(bets / Math.max(0.05, (performance.now() - startRef.current) / 1000));
      setStatus({ text: `Running · ${bets} bets · next ${formatINR(next, sym)} · profit ${formatINR(profit, sym)}`, tone: '' });
    };

    try {
      if (!workerRef.current) {
        workerRef.current = new Worker(new URL('../engine/runners/diceWorker.ts', import.meta.url), { type: 'module' });
      }
      workerRef.current.onmessage = (e: MessageEvent) => {
        if (e.data?.type !== 'batch') return;
        const p = e.data.payload;
        handleBatch(p);
        if (p.stopped) finish(p.stopped.statusText, p.stopped.tone || '', p.stopped.banner);
        else onProgress(p.runStats.bets, p.runStats.profit, p.currentBet);
      };
      workerRef.current.postMessage({ type: 'start', config });
    } catch {
      fbConfigRef.current = config;
      const stepFb = () => {
        const cfg = fbConfigRef.current;
        if (!cfg) return;
        const s = useSimulatorStore.getState().settings;
        cfg.settings = { maxBetCap: s.maxBetCap, logStopEvents: s.logStopEvents, instant: s.instant, ultraFast: s.ultraFast };
        const logs: BetLogEntry[] = [];
        const hist: ProfitPoint[] = [];
        const runHist: ProfitPoint[] = [];
        let last: Parameters<typeof handleBatch>[0]['lastRoll'] = null;
        let stopInfo: { statusText: string; tone: '' | 'warn' | 'ok'; banner?: StopBannerInfo } | null = null;
        for (let i = 0; i < (cfg.settings.ultraFast ? 50 : 1); i++) {
          const cont = stepDiceSimulation(cfg, {
            onLog: (entry) => logs.unshift(entry),
            onHist: (pt) => {
              hist.push({ betNum: pt.betNumAll, roll: pt.roll, profit: pt.profitAll });
              runHist.push({ betNum: pt.betNumRun, roll: pt.roll, profit: pt.profitRun });
            },
            onLastRoll: (r) => (last = r),
            onStop: (info) => (stopInfo = info),
          });
          if (!cont) { fbConfigRef.current = null; break; }
        }
        handleBatch({
          balance: cfg.balance, vaultBalance: cfg.vaultBalance, nonce: cfg.nonce, pairBets: cfg.pairBets,
          currentBet: cfg.ctx.currentBet, runStats: { ...cfg.runStats }, liveStats: { ...cfg.liveStats },
          newLogs: logs, newHist: hist, newRunHist: runHist, params: cfg.ctx.params, lastRoll: last,
        });
        if (!fbConfigRef.current) {
          const si = stopInfo as { statusText: string; tone: '' | 'warn' | 'ok'; banner?: StopBannerInfo } | null;
          finish(si?.statusText ?? 'Stopped', si?.tone ?? '', si?.banner);
        } else {
          onProgress(cfg.runStats.bets, cfg.runStats.profit, cfg.ctx.currentBet);
          fbTimerRef.current = setTimeout(stepFb, cfg.settings.ultraFast ? 2 : cfg.settings.instant ? 16 : 160);
        }
      };
      stepFb();
    }
  }, [mode, activeStrat, betAmount, sym, auto, stratNumBets, gameId, params, beginNewRunStats, handleBatch, finish, onBps]);

  // Live settings changes reach a running worker.
  const liveSettings = useSimulatorStore((s) => s.settings);
  const autoVault = useSimulatorStore((s) => s.autoVault);
  const autoReload = useSimulatorStore((s) => s.autoReload);
  useEffect(() => {
    if (!running || !workerRef.current) return;
    workerRef.current.postMessage({
      type: 'updateSettings',
      settings: { maxBetCap: liveSettings.maxBetCap, logStopEvents: liveSettings.logStopEvents, instant: liveSettings.instant, ultraFast: liveSettings.ultraFast },
      autoVault,
      autoReload,
    });
  }, [running, liveSettings.maxBetCap, liveSettings.logStopEvents, liveSettings.instant, liveSettings.ultraFast, autoVault, autoReload]);

  useEffect(
    () => () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      if (fbTimerRef.current) clearTimeout(fbTimerRef.current);
      onBps?.(null);
    },
    [onBps]
  );

  const setMode = useCallback(
    (m: PlayMode) => {
      if (running) stop();
      setModeState(m);
      if (m === 'strategy' && activeStrat) {
        setBetAmount(formatInputNum(activeStrat.defaults.betAmount));
      }
    },
    [running, stop, activeStrat]
  );

  const applyStrategy = useCallback(
    (strat: StrategyDefinition) => {
      setBetAmount(formatInputNum(strat.defaults.betAmount));
      if (gameId !== 'dice') setGameParams(gameId, applyStrategyDefaults(gameId, params, strat));
    },
    [gameId, params, setGameParams]
  );

  return {
    gameId,
    adapter,
    params,
    setParams,
    mode,
    setMode,
    betAmount,
    setBetAmount,
    auto,
    setAuto,
    stratNumBets,
    setStratNumBets,
    activeStrat,
    applyStrategy,
    running,
    runType,
    currentRunBet,
    status,
    setStatus,
    stopBanner,
    setStopBanner,
    lastRound,
    pushLastRound,
    placeManual,
    start,
    stop,
  };
}

export type GameRunner = ReturnType<typeof useGameRunner>;
