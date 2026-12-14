import { formatINR, round8, roundHalfUp } from './math';
import { GAME_ADAPTERS, type GameParams } from './adapters';
import type {
  GameId,
  AutoReloadConfig,
  AutoVaultConfig,
  DiceConditionSide,
  RunStats,
  StrategyCondition,
  StrategyDefinition,
} from './types';

export interface DiceRunContext {
  initialBet: number;
  currentBet: number;
  initialChance: number;
  winChance: number;
  initialCondition: DiceConditionSide;
  condition: DiceConditionSide;
  target: number;
  multiplier: number;
  exactMultiplier: number;
  /** Non-dice games: which game this run plays and its live / initial settings. */
  gameId?: GameId;
  params?: GameParams;
  initialParams?: GameParams;
}

export interface VaultStateObj {
  balance: number;
  vaultBalance: number;
  initialBalance: number;
  vaultTrackProfit: number;
  autoVault: AutoVaultConfig;
  autoReload: AutoReloadConfig;
  ctx: DiceRunContext;
  runStats: RunStats;
}

export const ACTION_META: Record<
  StrategyCondition['action'],
  { label: string; unit: string; needsVal: boolean }
> = {
  increase_bet_pct: { label: 'Increase bet amount (%)', unit: '%', needsVal: true },
  decrease_bet_pct: { label: 'Decrease bet amount (%)', unit: '%', needsVal: true },
  add_bet_flat: { label: 'Add to bet amount (₹)', unit: '₹', needsVal: true },
  sub_bet_flat: { label: 'Subtract from bet amount (₹)', unit: '₹', needsVal: true },
  set_bet: { label: 'Set bet amount (₹)', unit: '₹', needsVal: true },
  reset_bet: { label: 'Reset bet amount', unit: '', needsVal: false },
  increase_chance_pct: { label: 'Increase win chance (%)', unit: '%', needsVal: true },
  decrease_chance_pct: { label: 'Decrease win chance (%)', unit: '%', needsVal: true },
  add_chance_flat: { label: 'Add to win chance (% pts)', unit: '%', needsVal: true },
  sub_chance_flat: { label: 'Subtract from win chance (% pts)', unit: '%', needsVal: true },
  set_chance: { label: 'Set win chance (%)', unit: '%', needsVal: true },
  reset_chance: { label: 'Reset win chance', unit: '', needsVal: false },
  switch_over_under: { label: 'Switch side (Over/Under, Heads/Tails, Player/Banker, Red/Black)', unit: '', needsVal: false },
  set_multiplier: { label: 'Set target multiplier (×)', unit: '×', needsVal: true },
  add_multiplier_flat: { label: 'Add to target multiplier (×)', unit: '×', needsVal: true },
  set_param: { label: 'Set game setting', unit: '', needsVal: true },
  reset_params: { label: 'Reset all game settings', unit: '', needsVal: false },
  stop_autobet: { label: 'Stop autobet', unit: '', needsVal: false },
};

export const WHEN_LABELS: Record<NonNullable<StrategyCondition['when']>, string> = {
  every: 'Every',
  every_streak: 'Every streak of',
  first_streak: 'First streak of',
  streak_gt: 'Streak greater than',
  streak_lt: 'Streak lower than',
};

export const OP_LABELS: Record<NonNullable<StrategyCondition['op']>, string> = {
  gt: '>',
  gte: '≥',
  lt: '<',
  lte: '≤',
};

/** Plain-English summary of a rule, e.g. "Every loss → Increase bet by 100%" or "If session profit ≥ $50 → Stop". */
export function describeCondition(c: StrategyCondition, sym = '₹'): string {
  const act = ACTION_META[c.action];
  const money = (v: number) => formatINR(v, sym);
  const v = Number(c.value) || 0;
  const doing: Record<StrategyCondition['action'], string> = {
    increase_bet_pct: `Increase bet by ${v}%`, decrease_bet_pct: `Decrease bet by ${v}%`,
    add_bet_flat: `Add ${money(v)} to bet`, sub_bet_flat: `Subtract ${money(v)} from bet`, set_bet: `Set bet to ${money(v)}`, reset_bet: 'Reset bet',
    increase_chance_pct: `Increase win chance by ${v}%`, decrease_chance_pct: `Decrease win chance by ${v}%`,
    add_chance_flat: `Add ${v} pts to win chance`, sub_chance_flat: `Subtract ${v} pts from win chance`, set_chance: `Set win chance to ${v}%`, reset_chance: 'Reset win chance',
    set_multiplier: `Set multiplier to ${v}×`, add_multiplier_flat: `Add ${v}× to multiplier`,
    switch_over_under: 'Switch side', set_param: `Set ${c.param ?? '?'} to ${v}`, reset_params: 'Reset game settings', stop_autobet: 'Stop',
  };
  const then = doing[c.action] ?? act.label;
  if (c.type === 'bet') {
    const n = Math.max(0, Math.floor(Number(c.count) || 0));
    const word = (k: number) => (c.metric === 'wins' ? (k === 1 ? 'win' : 'wins') : c.metric === 'losses' ? (k === 1 ? 'loss' : 'losses') : k === 1 ? 'bet' : 'bets');
    const when =
      c.when === 'every_streak' ? `Every streak of ${n} ${word(n)}`
      : c.when === 'first_streak' ? `First streak of ${n} ${word(n)}`
      : c.when === 'streak_gt' ? `Streak above ${n} ${word(2)}`
      : c.when === 'streak_lt' ? `Streak below ${n} ${word(2)}`
      : n === 1 ? `Every ${word(1)}` : `Every ${n} ${word(n)}`;
    return `${when} → ${then}`;
  }
  const thresh = Number(c.threshold ?? c.value) || 0;
  const what = c.metric === 'balance' ? 'balance' : c.metric === 'loss' ? 'session loss' : 'session profit';
  return `If ${what} ${OP_LABELS[c.op ?? 'gte']} ${money(thresh)} → ${then}`;
}

export function getDefaultStrategies(): StrategyDefinition[] {
  return [
    {
      id: 'yt2',
      name: 'Yt2 [Bet 0.01 | 1.8x | Over 45]',
      defaults: { betAmount: 0.01, multiplier: 1.8, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_chance', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 250 },
        { type: 'bet', when: 'every_streak', count: 2, metric: 'losses', action: 'increase_bet_pct', value: 50 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_chance_pct', value: 3 },
        { type: 'bet', when: 'every_streak', count: 2, metric: 'wins', action: 'increase_bet_pct', value: 250 },
      ],
    },
    {
      id: 'my1',
      name: 'My1 [Bet 0.01 | 1.1x | Over 10]',
      defaults: { betAmount: 0.01, multiplier: 1.1, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'increase_bet_pct', value: 10 },
        { type: 'bet', when: 'every_streak', count: 1, metric: 'wins', action: 'reset_bet', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 2000 },
      ],
    },
    {
      id: 'yt5_99x',
      name: 'Yt5-99xmulti [Bet 0.01 | 99x | Over 99]',
      defaults: { betAmount: 0.01, multiplier: 99, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_chance', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_chance_pct', value: 10 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 25 },
      ],
    },
    {
      id: 'myrl_v1',
      name: 'Myrl v1 [Bet 0 | 6x | Over 83.5 | 0.05@2L]',
      defaults: { betAmount: 0, multiplier: 6, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'first_streak', count: 2, metric: 'losses', action: 'set_bet', value: 0.05 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 30 },
        { type: 'bet', when: 'every_streak', count: 4, metric: 'losses', action: 'increase_bet_pct', value: 7 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_chance', value: 0 },
        { type: 'bet', when: 'every_streak', count: 4, metric: 'losses', action: 'set_chance', value: 13 },
        { type: 'bet', when: 'every_streak', count: 5, metric: 'losses', action: 'set_chance', value: 18 },
        { type: 'bet', when: 'every_streak', count: 6, metric: 'losses', action: 'set_chance', value: 15 },
        { type: 'bet', when: 'every_streak', count: 7, metric: 'losses', action: 'reset_chance', value: 0 },
      ],
    },
    {
      id: 'paroli_2x_shield',
      name: 'Paroli-2x Shield [Bet 100 | 2x | 3W | +1000 / -600]',
      defaults: { betAmount: 100, multiplier: 2, condition: 'above' },
      conditions: [
        { type: 'profit', metric: 'profit', op: 'gte', threshold: 1000, action: 'stop_autobet', value: 0 },
        { type: 'profit', metric: 'loss', op: 'gte', threshold: 600, action: 'stop_autobet', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'increase_bet_pct', value: 100 },
        { type: 'bet', when: 'every_streak', count: 3, metric: 'wins', action: 'reset_bet', value: 0 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'reset_bet', value: 0 },
      ],
    },
    {
      id: '99multiv2',
      name: '99multiv2 [Bet 0.01 | 99x | Stop +200]',
      defaults: { betAmount: 0.01, multiplier: 99, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'first_streak', count: 1, metric: 'bets', action: 'set_chance', value: 1 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 2 },
        { type: 'bet', when: 'every_streak', count: 5, metric: 'losses', action: 'increase_bet_pct', value: 50 },
        { type: 'bet', when: 'every_streak', count: 10, metric: 'losses', action: 'increase_bet_pct', value: 50 },
        { type: 'bet', when: 'streak_gt', count: 5, metric: 'losses', action: 'sub_chance_flat', value: 0.02 },
        { type: 'bet', when: 'every_streak', count: 5, metric: 'losses', action: 'increase_chance_pct', value: 25 },
        { type: 'bet', when: 'streak_gt', count: 20, metric: 'losses', action: 'increase_chance_pct', value: 3.75 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'decrease_chance_pct', value: 3.75 },
        { type: 'bet', when: 'every', count: 2, metric: 'wins', action: 'reset_chance', value: 0 },
        { type: 'bet', when: 'every', count: 2, metric: 'wins', action: 'reset_bet', value: 0 },
        { type: 'bet', when: 'every', count: 3, metric: 'wins', action: 'switch_over_under', value: 0 },
        { type: 'bet', when: 'every_streak', count: 3, metric: 'losses', action: 'switch_over_under', value: 0 },
        { type: 'profit', metric: 'profit', op: 'gte', threshold: 200, action: 'stop_autobet', value: 0 },
        { type: 'bet', when: 'streak_gt', count: 35, metric: 'losses', action: 'decrease_chance_pct', value: 5.5 },
        { type: 'bet', when: 'every_streak', count: 7, metric: 'losses', action: 'switch_over_under', value: 0 },
        { type: 'bet', when: 'every', count: 50, metric: 'bets', action: 'switch_over_under', value: 0 },
      ],
    },
  ];
}

export const CLASSIC_TEMPLATES: Record<string, Omit<StrategyDefinition, 'id'>> = {
  martingale: {
    name: 'Classic Martingale [2x | +100% Loss]',
    defaults: { betAmount: 0.01, multiplier: 2, condition: 'above' },
    conditions: [
      { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet', value: 0 },
      { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 100 },
    ],
  },
  paroli: {
    name: 'Paroli / Reverse Martingale [3W Cap]',
    defaults: { betAmount: 0.05, multiplier: 2, condition: 'above' },
    conditions: [
      { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'increase_bet_pct', value: 100 },
      { type: 'bet', when: 'every_streak', count: 3, metric: 'wins', action: 'reset_bet', value: 0 },
      { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'reset_bet', value: 0 },
    ],
  },
  dalembert: {
    name: "D'Alembert [±₹0.01 Flat Step]",
    defaults: { betAmount: 0.01, multiplier: 2, condition: 'above' },
    conditions: [
      { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'add_bet_flat', value: 0.01 },
      { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'sub_bet_flat', value: 0.01 },
      { type: 'profit', metric: 'profit', op: 'gte', threshold: 10, action: 'stop_autobet', value: 0 },
    ],
  },
};

export function syncChanceOnCtx(ctx: DiceRunContext, rawChance: number) {
  const clamped = Math.min(98.0, Math.max(0.01, roundHalfUp(rawChance, 2)));
  ctx.winChance = clamped;
  ctx.target = ctx.condition === 'above' ? roundHalfUp(100 - clamped, 2) : clamped;
  ctx.exactMultiplier = 99 / clamped;
  ctx.multiplier = roundHalfUp(ctx.exactMultiplier, 4);
}

export function flipCondOnCtx(ctx: DiceRunContext) {
  ctx.condition = ctx.condition === 'above' ? 'below' : 'above';
  ctx.target = roundHalfUp(100 - ctx.target, 2);
}

export function resetStratState(ctx: DiceRunContext, rs: RunStats, stObj: VaultStateObj) {
  ctx.currentBet = ctx.initialBet;
  ctx.condition = ctx.initialCondition;
  syncChanceOnCtx(ctx, ctx.initialChance);
  if (ctx.initialParams) ctx.params = { ...ctx.initialParams };
  rs.winStreak = 0;
  rs.lossStreak = 0;
  rs.lossCheckProfit = 0;
  stObj.vaultTrackProfit = 0;
}

export function evalStrategyCondition(
  cond: StrategyCondition,
  won: boolean,
  rs: RunStats,
  balance: number
): boolean {
  if (cond.type === 'bet') {
    const count = Math.max(0, Math.floor(Number(cond.count) || 0));
    let matched: boolean;
    let total: number;
    let streak: number;
    if (cond.metric === 'wins') {
      matched = won;
      total = rs.wins;
      streak = rs.winStreak;
    } else if (cond.metric === 'losses') {
      matched = !won;
      total = rs.losses;
      streak = rs.lossStreak;
    } else {
      matched = true;
      total = rs.bets;
      streak = rs.bets;
    }
    if (cond.when === 'every') return matched && count > 0 && total % count === 0;
    if (cond.when === 'every_streak') return matched && count > 0 && streak > 0 && streak % count === 0;
    if (cond.when === 'first_streak') return matched && count > 0 && streak === count;
    if (cond.when === 'streak_gt') return matched && streak > count;
    if (cond.when === 'streak_lt') return matched && streak < count;
    return false;
  }

  let currentMetric = 0;
  if (cond.metric === 'balance') currentMetric = balance;
  else if (cond.metric === 'profit') currentMetric = rs.profit;
  else currentMetric = Math.max(0, -rs.profit);

  const thresh = Number(cond.threshold !== undefined ? cond.threshold : cond.value) || 0;
  if (cond.op === 'gt') return currentMetric > thresh;
  if (cond.op === 'gte') return currentMetric >= thresh;
  if (cond.op === 'lt') return currentMetric < thresh;
  if (cond.op === 'lte') return currentMetric <= thresh;
  return false;
}

/** Actions that make sense for a game (bet-size actions always do). Used to grey out rules in the builder. */
export function actionSupported(gameId: GameId, action: StrategyCondition['action']): boolean {
  const a = GAME_ADAPTERS[gameId];
  if (action.includes('chance') || action.includes('multiplier')) return Boolean(a.chance);
  if (action === 'switch_over_under') return Boolean(a.switchSide);
  if (action === 'set_param') return Boolean(a.numericParams?.length);
  return true;
}

function applyGenericAction(cond: StrategyCondition, ctx: DiceRunContext): string | null {
  if (!ctx.gameId || ctx.gameId === 'dice') return null;
  const a = GAME_ADAPTERS[ctx.gameId];
  const v = Number(cond.value) || 0;
  const p = ctx.params ?? { ...a.defaultParams };
  const setChance = (c: number) => {
    if (!a.chance) return false;
    ctx.params = a.chance.set(p, c);
    return true;
  };
  const curChance = a.chance ? a.chance.get(p) : 0;
  switch (cond.action) {
    case 'increase_chance_pct': return setChance(curChance * (1 + v / 100)) ? `+${v}% chance` : '';
    case 'decrease_chance_pct': return setChance(curChance * (1 - v / 100)) ? `-${v}% chance` : '';
    case 'add_chance_flat': return setChance(curChance + v) ? `+${v}% pts` : '';
    case 'sub_chance_flat': return setChance(curChance - v) ? `-${v}% pts` : '';
    case 'set_chance': return setChance(v) ? `Set chance ${v}%` : '';
    case 'reset_chance':
      return a.chance && ctx.initialParams ? (setChance(a.chance.get(ctx.initialParams)), 'Reset chance') : '';
    case 'set_multiplier': return setChance(99 / Math.max(1.01, v)) ? `Set ${v}×` : '';
    case 'add_multiplier_flat': return setChance(99 / Math.max(1.01, 99 / Math.max(0.01, curChance) + v)) ? `+${v}×` : '';
    case 'switch_over_under':
      if (!a.switchSide) return '';
      ctx.params = a.switchSide.apply(p);
      return 'Switch side';
    case 'set_param': {
      const def = a.numericParams?.find((x) => x.key === cond.param);
      if (!def) return '';
      ctx.params = { ...p, [def.key]: Math.min(def.max, Math.max(def.min, v)) };
      return `${def.label} = ${ctx.params[def.key]}`;
    }
    case 'reset_params':
      ctx.params = { ...(ctx.initialParams ?? a.defaultParams) };
      return 'Reset settings';
    default:
      return null;
  }
}

export function applyStrategyAction(cond: StrategyCondition, ctx: DiceRunContext): string {
  const generic = applyGenericAction(cond, ctx);
  if (generic !== null) return generic;
  const v = Number(cond.value) || 0;
  switch (cond.action) {
    case 'increase_bet_pct':
      ctx.currentBet = round8(ctx.currentBet * (1 + v / 100));
      return `+${v}% bet`;
    case 'decrease_bet_pct':
      ctx.currentBet = round8(Math.max(0, ctx.currentBet * (1 - v / 100)));
      return `-${v}% bet`;
    case 'add_bet_flat':
      ctx.currentBet = round8(Math.max(0, ctx.currentBet + v));
      return `+${formatINR(v)} bet`;
    case 'sub_bet_flat':
      ctx.currentBet = round8(Math.max(0, ctx.currentBet - v));
      return `-${formatINR(v)} bet`;
    case 'set_bet':
      ctx.currentBet = round8(Math.max(0, v));
      return `Set bet ${formatINR(v)}`;
    case 'reset_bet':
      ctx.currentBet = ctx.initialBet;
      return 'Reset bet';
    case 'increase_chance_pct':
      syncChanceOnCtx(ctx, ctx.winChance * (1 + v / 100));
      return `+${v}% chance`;
    case 'decrease_chance_pct':
      syncChanceOnCtx(ctx, ctx.winChance * (1 - v / 100));
      return `-${v}% chance`;
    case 'add_chance_flat':
      syncChanceOnCtx(ctx, ctx.winChance + v);
      return `+${v}% pts`;
    case 'sub_chance_flat':
      syncChanceOnCtx(ctx, ctx.winChance - v);
      return `-${v}% pts`;
    case 'set_chance':
      syncChanceOnCtx(ctx, v);
      return `Set chance ${v}%`;
    case 'reset_chance':
      syncChanceOnCtx(ctx, ctx.initialChance);
      return 'Reset chance';
    case 'switch_over_under':
      flipCondOnCtx(ctx);
      return 'Switch Over/Under';
    case 'set_multiplier':
      syncChanceOnCtx(ctx, 99 / Math.max(1.0102, v));
      return `Set ${v}×`;
    case 'add_multiplier_flat':
      syncChanceOnCtx(ctx, 99 / Math.max(1.0102, ctx.exactMultiplier + v));
      return `+${v}×`;
    case 'set_param':
      return '';
    case 'reset_params':
      ctx.condition = ctx.initialCondition;
      syncChanceOnCtx(ctx, ctx.initialChance);
      return 'Reset settings';
    case 'stop_autobet':
      return 'STOP';
  }
}

export function checkAutoVaultDeposit(stObj: Pick<VaultStateObj, 'balance' | 'vaultBalance' | 'initialBalance' | 'vaultTrackProfit' | 'autoVault'>): number {
  const av = stObj.autoVault;
  if (!av || av.mode === 'off') return 0;
  const thresh = Number(av.threshold) || 0;
  const amtCfg = Number(av.amount) || 0;
  let toVault = 0;

  if (av.mode === 'profit') {
    if (thresh > 0 && stObj.vaultTrackProfit >= thresh - 1e-11) {
      const desired = amtCfg > 0 ? amtCfg : stObj.vaultTrackProfit;
      toVault = round8(Math.min(desired, stObj.balance));
      if (toVault > 1e-9) {
        stObj.balance = round8(stObj.balance - toVault);
        stObj.vaultBalance = round8(stObj.vaultBalance + toVault);
        stObj.vaultTrackProfit = 0;
        return toVault;
      }
    }
  } else if (av.mode === 'balance') {
    if (thresh > 0 && stObj.balance >= thresh - 1e-11) {
      let desired = amtCfg;
      if (desired <= 0) {
        const keepFloor = Math.min(stObj.initialBalance, thresh);
        desired = round8(stObj.balance - keepFloor);
      }
      toVault = round8(Math.min(Math.max(0, desired), stObj.balance));
      if (toVault > 1e-9) {
        stObj.balance = round8(stObj.balance - toVault);
        stObj.vaultBalance = round8(stObj.vaultBalance + toVault);
        return toVault;
      }
    }
  }
  return 0;
}

export function tryAutoVaultWithdraw(
  stObj: VaultStateObj,
  cap: number
): { ok: true; pulled: number; targetBal: number; reloadNum: number } | { ok: false; reason: string } {
  const ar = stObj.autoReload;
  if (!ar || !ar.enabled) return { ok: false, reason: 'disabled' };

  const targetBal = ar.target > 0 ? ar.target : stObj.initialBalance;
  if (targetBal <= 0) return { ok: false, reason: 'Target reload balance is ₹0.00' };

  const needed = round8(Math.max(0, targetBal - stObj.balance));
  let pulled = 0;

  if (needed > 1e-9) {
    if (stObj.vaultBalance <= 1e-9) return { ok: false, reason: 'Vault is empty (₹0.00)' };
    pulled = round8(Math.min(needed, stObj.vaultBalance));
    stObj.vaultBalance = round8(stObj.vaultBalance - pulled);
    stObj.balance = round8(stObj.balance + pulled);
  }

  const ctx = stObj.ctx;
  if (ctx.initialBet > stObj.balance + 1e-9) {
    return {
      ok: false,
      reason: `Even after Vault reload (${formatINR(stObj.balance)}), balance is below initial bet ${formatINR(ctx.initialBet)}`,
    };
  }
  if (cap > 0 && ctx.initialBet > cap + 1e-9) {
    return { ok: false, reason: `Initial bet ${formatINR(ctx.initialBet)} exceeds Max Bet Cap ${formatINR(cap)}` };
  }

  resetStratState(ctx, stObj.runStats, stObj);
  stObj.runStats.reloads = (stObj.runStats.reloads || 0) + 1;

  return { ok: true, pulled, targetBal, reloadNum: stObj.runStats.reloads };
}
