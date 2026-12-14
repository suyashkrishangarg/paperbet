import { formatINR } from '../math';
import type { BetLogEntry, ProfitPoint } from '../types';
import {
  ctxGameId,
  ctxTargetLabel,
  createEmptyLiveStats,
  stepDiceSimulation,
  type DiceStepHooks,
  type DiceWorkerConfig,
  type StopInfo,
} from './diceRunner';

let running = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let st: DiceWorkerConfig | null = null;
let pendingLogs: BetLogEntry[] = [];
let pendingHist: ProfitPoint[] = [];
let pendingRunHist: ProfitPoint[] = [];
let lastRoll: { roll: number; won: boolean; betAmount: number; outcome?: string; payoutMult?: number; detail?: unknown } | null = null;
let lastFlushTime = 0;

function flush(stoppedInfo: StopInfo | null = null) {
  if (!st) return;
  self.postMessage({
    type: 'batch',
    payload: {
      balance: st.balance,
      vaultBalance: st.vaultBalance,
      nonce: st.nonce,
      pairBets: st.pairBets,
      currentBet: st.ctx.currentBet,
      condition: st.ctx.condition,
      target: st.ctx.target,
      winChance: st.ctx.winChance,
      multiplier: st.ctx.multiplier,
      exactMultiplier: st.ctx.exactMultiplier,
      params: st.ctx.params,
      runStats: { ...st.runStats },
      liveStats: { ...st.liveStats },
      newLogs: pendingLogs,
      newHist: pendingHist,
      newRunHist: pendingRunHist,
      lastRoll,
      stopped: stoppedInfo,
    },
  });
  pendingLogs = [];
  pendingHist = [];
  pendingRunHist = [];
  lastRoll = null;
  lastFlushTime = Date.now();
}

function stopWorker(stopInfo: StopInfo) {
  running = false;
  if (timer) clearTimeout(timer);
  timer = null;
  flush(stopInfo);
}

const hooks: DiceStepHooks = {
  onLog: (entry) => {
    pendingLogs.unshift(entry);
    if (pendingLogs.length > 300) pendingLogs.pop();
  },
  onHist: (pt) => {
    pendingHist.push({ betNum: pt.betNumAll, roll: pt.roll, profit: pt.profitAll });
    pendingRunHist.push({ betNum: pt.betNumRun, roll: pt.roll, profit: pt.profitRun });
  },
  onLastRoll: (r) => {
    lastRoll = r;
  },
  onStop: (info) => stopWorker(info),
};

function loop() {
  if (!running || !st) return;
  const batchSize = st.settings.ultraFast ? 50 : 1;
  for (let i = 0; i < batchSize; i++) {
    if (!running) return;
    if (!stepDiceSimulation(st, hooks)) return;
  }
  const now = Date.now();
  if (!st.settings.ultraFast || now - lastFlushTime >= 35) {
    flush(null);
  }
  const delay = st.settings.ultraFast ? 2 : st.settings.instant ? 16 : 160;
  timer = setTimeout(loop, delay);
}

self.onmessage = (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === 'start') {
    if (timer) clearTimeout(timer);
    st = msg.config;
    pendingLogs = [];
    pendingHist = [];
    pendingRunHist = [];
    lastRoll = null;
    lastFlushTime = Date.now();
    running = true;
    loop();
  } else if (msg.type === 'updateSettings' && st) {
    st.settings = msg.settings;
    if (msg.autoVault) st.autoVault = msg.autoVault;
    if (msg.autoReload) st.autoReload = msg.autoReload;
  } else if (msg.type === 'resetLiveStats' && st) {
    st.liveStats = createEmptyLiveStats(st.liveStats.open, st.liveStats.floating, st.liveStats.filter);
    pendingHist = [];
  } else if (msg.type === 'stop') {
    if (!running || !st) return;
    const stopInfo: StopInfo = {
      reason: 'manual_stop',
      statusText: `Stopped manually (${st.runStats.bets} bets · Profit: ${formatINR(st.runStats.profit)})`,
      tone: '',
      logStopNote: `STOPPED (User): Stopped manually after ${st.runStats.bets} bets`,
    };
    if (st.settings.logStopEvents) {
      hooks.onLog?.({
        id: `stop-user-${st.nonce}-${Date.now()}`,
        gameId: ctxGameId(st.ctx),
        isStopEvent: true,
        nonce: st.nonce,
        outcome: '—',
        targetLabel: ctxTargetLabel(st.ctx),
        bet: st.ctx.currentBet,
        multiplier: st.ctx.multiplier,
        won: false,
        payout: 0,
        netProfit: 0,
        note: stopInfo.logStopNote,
        timestamp: Date.now(),
      });
    }
    stopWorker(stopInfo);
  }
};
