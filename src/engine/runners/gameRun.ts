import { GAME_ADAPTERS, type GameParams } from '../adapters';
import { computeDiceParamsFromTarget } from '../games/dice';
import { round8 } from '../math';
import type { DiceRunContext } from '../strategies';
import type { GameId, StrategyDefinition } from '../types';

/**
 * Build the run context for any game. Dice keeps its classic fields (target / chance / multiplier);
 * every other game carries its settings in `params`, which strategy rules may change mid-run.
 */
export function buildRunContext(gameId: GameId, params: GameParams, baseBet: number): DiceRunContext {
  const bet = round8(Math.max(0, baseBet));
  if (gameId === 'dice') {
    const condition = params.condition === 'below' ? 'below' : 'above';
    const d = computeDiceParamsFromTarget(Number(params.target) || 50.5, condition);
    return {
      initialBet: bet,
      currentBet: bet,
      initialChance: d.winChance,
      winChance: d.winChance,
      initialCondition: condition,
      condition,
      target: d.target,
      multiplier: d.multiplier,
      exactMultiplier: d.exactMultiplier,
    };
  }
  const a = GAME_ADAPTERS[gameId];
  const full = { ...a.defaultParams, ...params };
  const chance = a.chance ? a.chance.get(full) : 50;
  return {
    initialBet: bet,
    currentBet: bet,
    initialChance: chance,
    winChance: chance,
    initialCondition: 'above',
    condition: 'above',
    target: 0,
    multiplier: a.chance ? round8(99 / chance) : 0,
    exactMultiplier: a.chance ? 99 / chance : 0,
    gameId,
    params: { ...full },
    initialParams: { ...full },
  };
}

/**
 * Apply a strategy's defaults (multiplier, side) to a game's settings, for games where they mean something.
 * Strategies are game-agnostic: the same Martingale works on Dice, Limbo, Mines or Baccarat.
 */
export function applyStrategyDefaults(gameId: GameId, params: GameParams, strat: StrategyDefinition): GameParams {
  const a = GAME_ADAPTERS[gameId];
  let next = { ...a.defaultParams, ...params };
  if (strat.defaults.multiplier > 1 && a.chance) next = a.chance.set(next, 99 / strat.defaults.multiplier);
  if (gameId === 'dice' && strat.defaults.condition) {
    const chance = a.chance!.get(next);
    next = { ...next, condition: strat.defaults.condition };
    next = a.chance!.set(next, chance);
  }
  return next;
}
