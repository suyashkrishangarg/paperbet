import type { StrategyCondition, StrategyDefinition } from '../engine/types';

/** Strategy actions that need Pro. Bet-size rules, resets and stops stay free. */
export const PRO_ACTIONS = new Set<StrategyCondition['action']>([
  'increase_chance_pct', 'decrease_chance_pct', 'add_chance_flat', 'sub_chance_flat', 'set_chance', 'reset_chance',
  'switch_over_under', 'set_multiplier', 'add_multiplier_flat', 'set_param', 'reset_params',
]);

/** Profit conditions are Pro, except a plain "stop" (same as the free Stop on profit / loss fields). */
export const conditionNeedsPro = (c: StrategyCondition) =>
  PRO_ACTIONS.has(c.action) || (c.type === 'profit' && c.action !== 'stop_autobet');

export const strategyNeedsPro = (s: StrategyDefinition | null | undefined) => Boolean(s?.conditions.some(conditionNeedsPro));

export const FREE_LIMITS = {
  seeds: 10,
  horizon: 100_000,
  toBust: false,
  singleBets: 100_000,
};
