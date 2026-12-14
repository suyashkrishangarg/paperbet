import { computeDicePayout, evaluateDiceWin, rollStakeDice } from '../games/dice';
import { GAME_ADAPTERS, resolveRound } from '../adapters';
import { formatINR, round8 } from '../math';
import { makeFastRollInt } from '../provablyFair';
import {
  applyStrategyAction,
  checkAutoVaultDeposit,
  evalStrategyCondition,
  tryAutoVaultWithdraw,
  type DiceRunContext,
} from '../strategies';
import type {
  AutoBetConfig,
  AutoReloadConfig,
  AutoVaultConfig,
  BetLogEntry,
  LiveStats,
  ProfitPoint,
  RunStats,
  SimulatorSettings,
  StrategyDefinition,
} from '../types';

export interface StopBannerInfo {
  tone: 'warn' | 'danger' | 'success';
  title: string;
  detailHtml: string;
}

export interface StopInfo {
  reason: string;
  statusText: string;
  tone: '' | 'warn' | 'ok';
  rejectedBet?: number;
  logStopNote: string;
  banner?: StopBannerInfo;
}

export interface DiceWorkerConfig {
  runType: 'auto' | 'strategy';
  balance: number;
  vaultBalance: number;
  initialBalance: number;
  vaultTrackProfit: number;
  autoVault: AutoVaultConfig;
  autoReload: AutoReloadConfig;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
  pairBets: number;
  betsLeft: number;
  ctx: DiceRunContext;
  autoCfg: Omit<AutoBetConfig, 'betsLeft'>;
  strategy: StrategyDefinition | null;
  runStats: RunStats;
  liveStats: LiveStats;
  settings: Pick<SimulatorSettings, 'maxBetCap' | 'logStopEvents' | 'instant' | 'ultraFast'>;
}

export interface DiceStepHooks {
  onLog?: (entry: BetLogEntry) => void;
  onHist?: (pt: { betNumAll: number; betNumRun: number; roll: number; profitAll: number; profitRun: number }) => void;
  onLastRoll?: (roll: { roll: number; won: boolean; betAmount: number; outcome?: string; payoutMult?: number; detail?: unknown }) => void;
  onStop?: (info: StopInfo) => void;
}

/** Game played by a run context ('dice' unless the context names another game). */
export const ctxGameId = (ctx: DiceRunContext) => ctx.gameId ?? 'dice';

/** Bet-log "target" text for the context's current setup. */
export function ctxTargetLabel(ctx: DiceRunContext): string {
  if (ctx.gameId && ctx.gameId !== 'dice') return GAME_ADAPTERS[ctx.gameId].describe({ ...GAME_ADAPTERS[ctx.gameId].defaultParams, ...(ctx.params ?? {}) });
  return `${ctx.condition === 'above' ? 'Over' : 'Under'} ${ctx.target.toFixed(2)}`;
}

const roundHalfUpSafe = (m: number) => Math.round(m * 10000) / 10000;

export function createEmptyRunStats(): RunStats {
  return {
    bets: 0,
    wins: 0,
    losses: 0,
    wagered: 0,
    winStreak: 0,
    lossStreak: 0,
    maxWinStreak: 0,
    maxLossStreak: 0,
    profit: 0,
    lossCheckProfit: 0,
    peakProfit: 0,
    maxDrawdown: 0,
    highestBet: 0,
    highestMultHit: 0,
    biggestWin: 0,
    biggestLoss: 0,
    totalVaulted: 0,
    reloads: 0,
  };
}

export function createEmptyLiveStats(open = true, floating = false, filter: 'all' | 'run' = 'all'): LiveStats {
  return {
    open,
    floating,
    filter,
    bets: 0,
    wins: 0,
    losses: 0,
    wagered: 0,
    profit: 0,
    peakProfit: 0,
    maxDrawdown: 0,
    curWinStreak: 0,
    curLossStreak: 0,
    maxWinStreak: 0,
    maxLossStreak: 0,
    highestBet: 0,
    highestMultHit: 0,
    biggestWin: 0,
    biggestLoss: 0,
    totalVaulted: 0,
    reloads: 0,
  };
}

export function stepDiceSimulation(st: DiceWorkerConfig, hooks: DiceStepHooks): boolean {
  const ctx = st.ctx;
  const rs = st.runStats;
  const cap = st.settings.maxBetCap || 0;
  const labelMode = st.runType === 'strategy' ? 'Strategy' : 'Autobet';

  const emitReload = (reloadRes: { pulled: number; reloadNum: number }, triggerLabel: string, rejectedBet: number) => {
    st.liveStats.reloads = (st.liveStats.reloads || 0) + 1;
    if (!st.settings.logStopEvents || !hooks.onLog) return;
    hooks.onLog({
      id: `rel-${st.nonce}-${Date.now()}-${Math.random()}`,
      gameId: ctxGameId(ctx),
      isReloadEvent: true,
      nonce: st.nonce,
      outcome: '—',
      targetLabel: ctxTargetLabel(ctx),
      bet: reloadRes.pulled,
      multiplier: ctx.multiplier,
      won: false,
      payout: reloadRes.pulled,
      netProfit: 0,
      note: `RELOAD #${reloadRes.reloadNum} (${triggerLabel}): Withdrew ${formatINR(reloadRes.pulled)} → Wallet ${formatINR(st.balance)}, Vault ${formatINR(st.vaultBalance)} (Rejected: ${formatINR(rejectedBet)}) · Reset Strat`,
      timestamp: Date.now(),
    });
  };

  const emitStop = (stopInfo: StopInfo) => {
    if (stopInfo.logStopNote && st.settings.logStopEvents && hooks.onLog) {
      hooks.onLog({
        id: `stop-${st.nonce}-${Date.now()}-${Math.random()}`,
        gameId: ctxGameId(ctx),
        isStopEvent: true,
        nonce: st.nonce,
        outcome: '—',
        targetLabel: ctxTargetLabel(ctx),
        bet: stopInfo.rejectedBet || 0,
        multiplier: ctx.multiplier,
        won: false,
        payout: 0,
        netProfit: 0,
        note: stopInfo.logStopNote,
        timestamp: Date.now(),
      });
    }
    hooks.onStop?.(stopInfo);
  };

  if (cap > 0 && ctx.currentBet > cap + 1e-9) {
    const failedBet = ctx.currentBet;
    const reloadRes = tryAutoVaultWithdraw(st, cap);
    if (reloadRes.ok) {
      emitReload(reloadRes, 'Max Bet Cap', failedBet);
    } else {
      const msg =
        `Next bet ${formatINR(failedBet)} exceeds Max Bet Cap ${formatINR(cap)}` +
        (st.autoReload?.enabled ? ` · Auto-Reload blocked: ${reloadRes.reason}` : '');
      emitStop({
        reason: 'max_bet_cap',
        statusText: `Stopped: ${msg}`,
        tone: 'warn',
        rejectedBet: failedBet,
        logStopNote: `STOPPED (Max Bet Cap): ${msg}`,
        banner: {
          tone: 'warn',
          title: `${labelMode} Auto-Stopped — Max Bet Cap Exceeded`,
          detailHtml: `Rejected next bet: <b>${formatINR(failedBet)}</b> · Max Bet Cap: <b>${formatINR(cap)}</b> · After Nonce #${st.nonce - 1}.`,
        },
      });
      return false;
    }
  }

  if (ctx.currentBet > st.balance + 1e-9) {
    const failedBet = ctx.currentBet;
    const reloadRes = tryAutoVaultWithdraw(st, cap);
    if (reloadRes.ok) {
      emitReload(reloadRes, 'Wallet Bust', failedBet);
    } else {
      const shortfall = round8(failedBet - st.balance);
      const streakTxt =
        rs.lossStreak > 0
          ? `${rs.lossStreak} consecutive losses`
          : rs.winStreak > 0
          ? `${rs.winStreak} consecutive wins`
          : 'insufficient funds';
      const reloadFailNote = st.autoReload?.enabled ? ` · Auto-Reload failed: ${reloadRes.reason}` : '';
      const msg = `Next bet ${formatINR(failedBet)} exceeds balance ${formatINR(st.balance)} (Shortfall: ${formatINR(shortfall)})${reloadFailNote}`;
      emitStop({
        reason: 'insufficient_balance',
        statusText: `Stopped: ${msg}`,
        tone: 'warn',
        rejectedBet: failedBet,
        logStopNote: `STOPPED (Insufficient Balance): ${msg}`,
        banner: {
          tone: 'danger',
          title: `${labelMode} Auto-Stopped — ${st.autoReload?.enabled ? 'Wallet Busted & Vault Cannot Reload' : 'Insufficient Balance'}`,
          detailHtml: `Rejected next bet: <b>${formatINR(failedBet)}</b> · Active Balance: <b>${formatINR(st.balance)}</b> · Vaulted: <b>${formatINR(st.vaultBalance)}</b> · Shortfall: <b>${formatINR(shortfall)}</b> · Before Nonce #${st.nonce} (${streakTxt}).`,
        },
      });
      return false;
    }
  }

  const betAmount = round8(Math.max(0, ctx.currentBet));
  const usedNonce = st.nonce;
  const gid = ctxGameId(ctx);
  const snapLabel = ctxTargetLabel(ctx);
  let snapMultDisplay = ctx.multiplier;
  let roll: number;
  let won: boolean;
  let payout: number;
  let outcomeText: string;
  let detail: unknown;
  let payoutMult: number;

  if (gid === 'dice') {
    const r = rollStakeDice({ serverSeed: st.serverSeed, clientSeed: st.clientSeed, nonce: usedNonce });
    roll = r.roll;
    won = evaluateDiceWin(r.rollInt, ctx.target, ctx.condition);
    payout = computeDicePayout(betAmount, won, ctx.exactMultiplier);
    outcomeText = roll.toFixed(2);
    payoutMult = won ? ctx.exactMultiplier : 0;
  } else {
    const r = resolveRound(gid, ctx.params, { serverSeed: st.serverSeed, clientSeed: st.clientSeed, nonce: usedNonce });
    roll = r.value;
    won = r.won;
    payout = round8(betAmount * r.payoutMult);
    outcomeText = r.outcome;
    detail = r.detail;
    payoutMult = r.payoutMult;
    snapMultDisplay = roundHalfUpSafe(r.payoutMult);
  }
  st.nonce += 1;
  st.pairBets = (st.pairBets || 0) + 1;
  const netProfit = round8(payout - betAmount);

  st.balance = round8(st.balance + netProfit);
  st.vaultTrackProfit = round8((st.vaultTrackProfit || 0) + netProfit);

  st.liveStats.bets += 1;
  if (won) st.liveStats.wins += 1;
  else st.liveStats.losses += 1;
  st.liveStats.wagered = round8(st.liveStats.wagered + betAmount);
  st.liveStats.profit = round8(st.liveStats.profit + netProfit);
  if (betAmount > st.liveStats.highestBet) st.liveStats.highestBet = betAmount;
  if (won && snapMultDisplay > st.liveStats.highestMultHit) st.liveStats.highestMultHit = snapMultDisplay;
  if (netProfit > st.liveStats.biggestWin) st.liveStats.biggestWin = netProfit;
  if (netProfit < 0 && -netProfit > st.liveStats.biggestLoss) st.liveStats.biggestLoss = round8(-netProfit);
  if (st.liveStats.profit > st.liveStats.peakProfit) st.liveStats.peakProfit = st.liveStats.profit;
  const ddAll = round8(st.liveStats.peakProfit - st.liveStats.profit);
  if (ddAll > st.liveStats.maxDrawdown) st.liveStats.maxDrawdown = ddAll;

  rs.bets += 1;
  rs.wagered = round8(rs.wagered + betAmount);
  rs.profit = round8(rs.profit + netProfit);
  rs.lossCheckProfit = round8(rs.lossCheckProfit + netProfit);
  if (betAmount > rs.highestBet) rs.highestBet = betAmount;
  if (won && snapMultDisplay > rs.highestMultHit) rs.highestMultHit = snapMultDisplay;
  if (netProfit > rs.biggestWin) rs.biggestWin = netProfit;
  if (netProfit < 0 && -netProfit > rs.biggestLoss) rs.biggestLoss = round8(-netProfit);
  if (rs.profit > rs.peakProfit) rs.peakProfit = rs.profit;
  const ddRun = round8(rs.peakProfit - rs.profit);
  if (ddRun > rs.maxDrawdown) rs.maxDrawdown = ddRun;

  if (won) {
    rs.wins += 1;
    rs.winStreak += 1;
    rs.lossStreak = 0;
    if (rs.winStreak > rs.maxWinStreak) rs.maxWinStreak = rs.winStreak;
    st.liveStats.curWinStreak += 1;
    st.liveStats.curLossStreak = 0;
    if (st.liveStats.curWinStreak > st.liveStats.maxWinStreak) st.liveStats.maxWinStreak = st.liveStats.curWinStreak;
  } else {
    rs.losses += 1;
    rs.lossStreak += 1;
    rs.winStreak = 0;
    if (rs.lossStreak > rs.maxLossStreak) rs.maxLossStreak = rs.lossStreak;
    st.liveStats.curLossStreak += 1;
    st.liveStats.curWinStreak = 0;
    if (st.liveStats.curLossStreak > st.liveStats.maxLossStreak) st.liveStats.maxLossStreak = st.liveStats.curLossStreak;
  }

  hooks.onHist?.({
    betNumAll: st.liveStats.bets,
    betNumRun: rs.bets,
    roll,
    profitAll: st.liveStats.profit,
    profitRun: rs.profit,
  });
  hooks.onLastRoll?.({ roll, won, betAmount, outcome: outcomeText, payoutMult, detail });

  const firedNotes: string[] = [];
  let shouldStop = false;
  let stopInfo: StopInfo | null = null;
  let triggeredReloadOnLoss: { pulled: number; reloadNum: number } | null = null;

  if (st.runType === 'auto') {
    if (won) {
      if (st.autoCfg.onWinMode === 'reset') {
        ctx.currentBet = ctx.initialBet;
        firedNotes.push('On Win: Reset');
      } else {
        ctx.currentBet = round8(ctx.currentBet * (1 + st.autoCfg.onWinPct / 100));
        firedNotes.push(`On Win: +${st.autoCfg.onWinPct}%`);
      }
    } else {
      if (st.autoCfg.onLossMode === 'reset') {
        ctx.currentBet = ctx.initialBet;
        firedNotes.push('On Loss: Reset');
      } else {
        ctx.currentBet = round8(ctx.currentBet * (1 + st.autoCfg.onLossPct / 100));
        firedNotes.push(`On Loss: +${st.autoCfg.onLossPct}%`);
      }
    }

    if (st.autoCfg.stopOnProfit > 0 && rs.profit >= st.autoCfg.stopOnProfit - 1e-11) {
      shouldStop = true;
      stopInfo = {
        reason: 'stop_on_profit',
        statusText: `Stopped: Profit target ${formatINR(st.autoCfg.stopOnProfit)} reached (${formatINR(rs.profit)})`,
        tone: 'ok',
        logStopNote: `STOPPED (Stop on Profit): Target ${formatINR(st.autoCfg.stopOnProfit)} reached`,
        banner: {
          tone: 'success',
          title: 'Autobet Stopped — Profit Target Reached',
          detailHtml: `Session Profit: <b>+${formatINR(rs.profit)}</b> reached target <b>${formatINR(st.autoCfg.stopOnProfit)}</b> after ${rs.bets} bets.`,
        },
      };
    } else if (st.autoCfg.stopOnLoss > 0 && -rs.lossCheckProfit >= st.autoCfg.stopOnLoss - 1e-11) {
      const reloadRes = tryAutoVaultWithdraw(st, cap);
      if (reloadRes.ok) {
        triggeredReloadOnLoss = reloadRes;
      } else {
        shouldStop = true;
        stopInfo = {
          reason: 'stop_on_loss',
          statusText: `Stopped: Loss limit ${formatINR(st.autoCfg.stopOnLoss)} reached (${formatINR(rs.profit)})`,
          tone: 'warn',
          logStopNote: `STOPPED (Stop on Loss): Limit ${formatINR(st.autoCfg.stopOnLoss)} reached`,
          banner: {
            tone: 'danger',
            title: 'Autobet Stopped — Stop on Loss Reached',
            detailHtml: `Loss hit limit <b>-${formatINR(st.autoCfg.stopOnLoss)}</b> after ${rs.bets} bets (Total Profit: <b>${formatINR(rs.profit)}</b>).`,
          },
        };
      }
    }
  } else if (st.strategy && Array.isArray(st.strategy.conditions)) {
    for (const cond of st.strategy.conditions) {
      if (evalStrategyCondition(cond, won, rs, st.balance)) {
        const tag = applyStrategyAction(cond, ctx);
        if (tag) firedNotes.push(tag);
        if (cond.action === 'stop_autobet') {
          shouldStop = true;
          stopInfo = {
            reason: 'strategy_stop',
            statusText: `Stopped by Strategy Condition (${rs.bets} bets · Profit: ${formatINR(rs.profit)})`,
            tone: 'warn',
            logStopNote: 'STOPPED (Strategy Condition): Stop autobet triggered',
            banner: {
              tone: 'warn',
              title: 'Strategy Stopped — Condition Triggered',
              detailHtml: `Strategy condition <b>Stop autobet</b> triggered after Nonce #${usedNonce} (${rs.bets} bets, Session Profit: <b>${formatINR(rs.profit)}</b>).`,
            },
          };
        }
      }
    }
  }

  const vaultedAmt = checkAutoVaultDeposit(st);
  if (vaultedAmt > 0) {
    st.liveStats.totalVaulted = round8(st.liveStats.totalVaulted + vaultedAmt);
    rs.totalVaulted = round8(rs.totalVaulted + vaultedAmt);
    firedNotes.push(`Auto-Vaulted ${formatINR(vaultedAmt)} (Vault: ${formatINR(st.vaultBalance)})`);
  }

  hooks.onLog?.({
    id: `${gid}-${usedNonce}-${Date.now()}-${Math.random()}`,
    gameId: gid,
    nonce: usedNonce,
    serverSeed: st.serverSeed,
    clientSeed: st.clientSeed,
    outcome: outcomeText,
    targetLabel: snapLabel,
    bet: betAmount,
    multiplier: snapMultDisplay,
    won,
    payout,
    netProfit,
    vaultedAmt,
    note: firedNotes.join(', ') || (st.runType === 'strategy' ? 'No rule fired' : 'Auto'),
    timestamp: Date.now(),
  });

  if (triggeredReloadOnLoss) {
    emitReload(triggeredReloadOnLoss, 'Stop on Loss', betAmount);
  }

  if (shouldStop && stopInfo) {
    emitStop(stopInfo);
    return false;
  }

  if (st.betsLeft > 0) {
    st.betsLeft -= 1;
    if (st.betsLeft === 0) {
      emitStop({
        reason: 'completed',
        statusText: `Completed ${rs.bets} bets · Profit: ${formatINR(rs.profit)} · Vault: ${formatINR(st.vaultBalance)}`,
        tone: rs.profit >= 0 ? 'ok' : 'warn',
        logStopNote: `COMPLETED: Finished ${rs.bets} configured bets`,
        banner: {
          tone: rs.profit >= 0 ? 'success' : 'warn',
          title: `${labelMode} Completed (${rs.bets} Bets)`,
          detailHtml: `Finished scheduled bets · Session Profit: <b>${rs.profit > 0 ? '+' : ''}${formatINR(rs.profit)}</b> · Vaulted: <b>${formatINR(st.vaultBalance)}</b> · Reloads: <b>${rs.reloads || 0}</b>.`,
        },
      });
      return false;
    }
  }

  return true;
}

export interface HorizonSnapshot {
  status: 'survived' | 'busted' | 'stopped' | 'cap_reached';
  stopReason: string;
  bets: number;
  wins: number;
  losses: number;
  wagered: number;
  netProfit: number;
  finalWallet: number;
  finalVault: number;
  finalNet: number;
  peakProfit: number;
  maxDrawdown: number;
  maxWinStreak: number;
  maxLossStreak: number;
  highestBet: number;
  highestMultHit: number;
  biggestWin: number;
  biggestLoss: number;
  totalVaulted: number;
  reloads: number;
}

export interface BatchSeedTask {
  seedIdx: number;
  serverSeed: string;
  clientSeed: string;
  startNonce: number;
  horizons: number[];
  includeBust: boolean;
  bustCap: number;
  ignoreStops: boolean;
  runType: 'auto' | 'strategy';
  startBal: number;
  startVault: number;
  autoVault: AutoVaultConfig;
  autoReload: AutoReloadConfig;
  maxBetCap: number;
  ctxTemplate: DiceRunContext;
  autoCfg: Omit<AutoBetConfig, 'betsLeft'>;
  strategy: StrategyDefinition | null;
}

export interface BatchSeedResult {
  seedIdx: number;
  serverSeed: string;
  clientSeed: string;
  startNonce: number;
  totalBetsExecuted: number;
  snapshots: Record<string, HorizonSnapshot>;
}

export function runSeedHorizons(task: BatchSeedTask): BatchSeedResult {
  const horizons = (task.horizons || []).slice().sort((a, b) => a - b);
  const includeBust = Boolean(task.includeBust);
  const bustCap = Math.max(1, task.bustCap || 5_000_000);
  const maxLimit = includeBust ? bustCap : horizons.length ? horizons[horizons.length - 1] : 1000;

  const gid = task.ctxTemplate.gameId ?? 'dice';
  const isDice = gid === 'dice';
  const fastRoll = makeFastRollInt(task.serverSeed, task.clientSeed);
  let nonce = Math.max(0, Math.floor(task.startNonce || 1));

  const ctx: DiceRunContext = { ...task.ctxTemplate, params: task.ctxTemplate.params ? { ...task.ctxTemplate.params } : undefined };
  const rs = createEmptyRunStats();
  const stObj = {
    balance: round8(task.startBal),
    vaultBalance: round8(task.startVault),
    initialBalance: round8(task.startBal),
    vaultTrackProfit: 0,
    autoVault: task.autoVault,
    autoReload: task.autoReload,
    ctx,
    runStats: rs,
  };
  const initialTotal = round8(stObj.balance + stObj.vaultBalance);
  const cap = task.maxBetCap || 0;
  const conds = task.strategy && Array.isArray(task.strategy.conditions) ? task.strategy.conditions : null;
  const ignoreStops = Boolean(task.ignoreStops);

  const snapshots: Record<string, HorizonSnapshot> = {};
  let cpIdx = 0;

  const makeSnap = (status: HorizonSnapshot['status'], stopReason = ''): HorizonSnapshot => {
    const finalNet = round8(stObj.balance + stObj.vaultBalance);
    return {
      status,
      stopReason,
      bets: rs.bets,
      wins: rs.wins,
      losses: rs.losses,
      wagered: rs.wagered,
      netProfit: round8(finalNet - initialTotal),
      finalWallet: stObj.balance,
      finalVault: stObj.vaultBalance,
      finalNet,
      peakProfit: rs.peakProfit,
      maxDrawdown: rs.maxDrawdown,
      maxWinStreak: rs.maxWinStreak,
      maxLossStreak: rs.maxLossStreak,
      highestBet: rs.highestBet,
      highestMultHit: rs.highestMultHit,
      biggestWin: rs.biggestWin,
      biggestLoss: rs.biggestLoss,
      totalVaulted: rs.totalVaulted,
      reloads: rs.reloads,
    };
  };

  let endedStatus: 'busted' | 'stopped' | '' = '';
  let endedReason = '';

  while (rs.bets < maxLimit) {
    if (cap > 0 && ctx.currentBet > cap + 1e-9) {
      const reloadRes = tryAutoVaultWithdraw(stObj, cap);
      if (!reloadRes.ok) {
        endedStatus = 'busted';
        endedReason = 'Max Bet Cap';
        break;
      }
    }
    if (ctx.currentBet > stObj.balance + 1e-9) {
      const reloadRes = tryAutoVaultWithdraw(stObj, cap);
      if (!reloadRes.ok) {
        endedStatus = 'busted';
        endedReason = 'Insufficient Balance';
        break;
      }
    }

    const betAmount = round8(Math.max(0, ctx.currentBet));
    let won: boolean;
    let payout: number;
    let hitMult = ctx.multiplier;
    if (isDice) {
      const rollInt = fastRoll(nonce++);
      const targetInt = Math.round(ctx.target * 100);
      won = ctx.condition === 'above' ? rollInt > targetInt : rollInt < targetInt;
      payout = won ? round8(betAmount * ctx.exactMultiplier) : 0;
    } else {
      const r = resolveRound(gid, ctx.params, { serverSeed: task.serverSeed, clientSeed: task.clientSeed, nonce: nonce++ });
      won = r.won;
      payout = round8(betAmount * r.payoutMult);
      hitMult = r.payoutMult;
    }
    const netProfit = round8(payout - betAmount);

    stObj.balance = round8(stObj.balance + netProfit);
    stObj.vaultTrackProfit = round8(stObj.vaultTrackProfit + netProfit);

    rs.bets += 1;
    rs.wagered = round8(rs.wagered + betAmount);
    rs.profit = round8(rs.profit + netProfit);
    rs.lossCheckProfit = round8(rs.lossCheckProfit + netProfit);
    if (betAmount > rs.highestBet) rs.highestBet = betAmount;
    if (won && hitMult > rs.highestMultHit) rs.highestMultHit = hitMult;
    if (netProfit > rs.biggestWin) rs.biggestWin = netProfit;
    if (netProfit < 0 && -netProfit > rs.biggestLoss) rs.biggestLoss = round8(-netProfit);
    if (rs.profit > rs.peakProfit) rs.peakProfit = rs.profit;
    const dd = round8(rs.peakProfit - rs.profit);
    if (dd > rs.maxDrawdown) rs.maxDrawdown = dd;

    if (won) {
      rs.wins += 1;
      rs.winStreak += 1;
      rs.lossStreak = 0;
      if (rs.winStreak > rs.maxWinStreak) rs.maxWinStreak = rs.winStreak;
    } else {
      rs.losses += 1;
      rs.lossStreak += 1;
      rs.winStreak = 0;
      if (rs.lossStreak > rs.maxLossStreak) rs.maxLossStreak = rs.lossStreak;
    }

    let stoppedByRule = false;
    if (task.runType === 'auto') {
      if (won) {
        ctx.currentBet =
          task.autoCfg.onWinMode === 'reset'
            ? ctx.initialBet
            : round8(ctx.currentBet * (1 + task.autoCfg.onWinPct / 100));
      } else {
        ctx.currentBet =
          task.autoCfg.onLossMode === 'reset'
            ? ctx.initialBet
            : round8(ctx.currentBet * (1 + task.autoCfg.onLossPct / 100));
      }
      if (!ignoreStops) {
        if (task.autoCfg.stopOnProfit > 0 && rs.profit >= task.autoCfg.stopOnProfit - 1e-11) {
          stoppedByRule = true;
          endedStatus = 'stopped';
          endedReason = 'Stop on Profit';
        } else if (task.autoCfg.stopOnLoss > 0 && -rs.lossCheckProfit >= task.autoCfg.stopOnLoss - 1e-11) {
          const reloadRes = tryAutoVaultWithdraw(stObj, cap);
          if (!reloadRes.ok) {
            stoppedByRule = true;
            endedStatus = 'stopped';
            endedReason = 'Stop on Loss';
          }
        }
      }
    } else if (conds) {
      for (let i = 0; i < conds.length; i++) {
        const cond = conds[i];
        if (evalStrategyCondition(cond, won, rs, stObj.balance)) {
          if (cond.action === 'stop_autobet') {
            if (!ignoreStops) {
              stoppedByRule = true;
              endedStatus = 'stopped';
              endedReason = 'Strategy Stop';
            }
          } else {
            applyStrategyAction(cond, ctx);
          }
        }
      }
    }

    const vaulted = checkAutoVaultDeposit(stObj);
    if (vaulted > 0) rs.totalVaulted = round8(rs.totalVaulted + vaulted);

    while (cpIdx < horizons.length && rs.bets === horizons[cpIdx]) {
      snapshots[String(horizons[cpIdx])] = makeSnap('survived');
      cpIdx++;
    }

    if (stoppedByRule) break;
  }

  if (endedStatus) {
    const finalSnap = makeSnap(endedStatus, endedReason);
    while (cpIdx < horizons.length) {
      snapshots[String(horizons[cpIdx])] = finalSnap;
      cpIdx++;
    }
    if (includeBust) snapshots.bust = finalSnap;
  } else if (includeBust) {
    snapshots.bust = makeSnap('cap_reached', `Cap (${bustCap.toLocaleString()})`);
  }

  return {
    seedIdx: task.seedIdx,
    serverSeed: task.serverSeed,
    clientSeed: task.clientSeed,
    startNonce: task.startNonce,
    totalBetsExecuted: rs.bets,
    snapshots,
  };
}

export interface ParsedSeedPair {
  serverSeed: string;
  clientSeed: string;
  startNonce: number;
}

export function parseSeedBatchText(rawText: string): ParsedSeedPair[] {
  const text = String(rawText || '').trim();
  if (!text) return [];
  const seeds: ParsedSeedPair[] = [];

  const pushSeed = (s: unknown, c: unknown, n: unknown) => {
    const sv = String(s ?? '').trim();
    const cl = String(c ?? '').trim();
    if (!sv || !cl) return;
    const parsedN = Number(n);
    const startNonce = Number.isFinite(parsedN) && parsedN >= 0 ? Math.floor(parsedN) : 1;
    seeds.push({ serverSeed: sv, clientSeed: cl, startNonce });
  };

  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      let obj = JSON.parse(text) as unknown;
      if (!Array.isArray(obj) && obj && typeof obj === 'object') {
        const rec = obj as Record<string, unknown>;
        obj = rec.seeds ?? rec.data ?? rec.results ?? [rec];
      }
      if (Array.isArray(obj)) {
        for (const item of obj) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const sv = rec.serverSeed ?? rec.server_seed ?? rec.server ?? rec.seed;
          const cl = rec.clientSeed ?? rec.client_seed ?? rec.client;
          const n = rec.startNonce ?? rec.start_nonce ?? rec.nonce ?? 1;
          pushSeed(sv, cl, n);
        }
        return seeds;
      }
    } catch {
      // fall through to line parser
    }
  }

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    const parts = line
      .split(/[\t,|;]+|\s+/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (parts.length < 2) continue;
    if (i === 0 && /server/i.test(parts[0]) && /client/i.test(parts[1])) continue;
    pushSeed(parts[0], parts[1], parts[2] !== undefined ? parts[2] : 1);
  }
  return seeds;
}

export type { ProfitPoint };
