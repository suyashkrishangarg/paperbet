import { describe, expect, it } from 'vitest';
import { GAME_ADAPTERS } from '../adapters';
import { createEmptyLiveStats, createEmptyRunStats, runSeedHorizons, stepDiceSimulation, type DiceWorkerConfig } from '../runners/diceRunner';
import { buildRunContext } from '../runners/gameRun';
import { CLASSIC_TEMPLATES } from '../strategies';
import type { BetLogEntry, GameId, StrategyDefinition } from '../types';

const ALL = Object.keys(GAME_ADAPTERS) as GameId[];
const SEEDS = { serverSeed: 'b'.repeat(64), clientSeed: 'runner-test' };

function makeConfig(gameId: GameId, runType: 'auto' | 'strategy', strategy: StrategyDefinition | null, betsLeft = 300): DiceWorkerConfig {
  return {
    runType,
    balance: 1000,
    vaultBalance: 0,
    initialBalance: 1000,
    vaultTrackProfit: 0,
    autoVault: { mode: 'off', threshold: 0, amount: 0 },
    autoReload: { enabled: false, target: 0 },
    ...SEEDS,
    nonce: 1,
    pairBets: 0,
    betsLeft,
    ctx: buildRunContext(gameId, GAME_ADAPTERS[gameId].defaultParams, 1),
    autoCfg: { onWinMode: 'reset', onWinPct: 0, onLossMode: 'increase', onLossPct: 100, stopOnProfit: 0, stopOnLoss: 0 },
    strategy,
    runStats: createEmptyRunStats(),
    liveStats: createEmptyLiveStats(),
    settings: { maxBetCap: 0, logStopEvents: true, instant: true, ultraFast: true },
  };
}

function run(cfg: DiceWorkerConfig, max = 1000) {
  const logs: BetLogEntry[] = [];
  let stop = '';
  for (let i = 0; i < max; i++) {
    const cont = stepDiceSimulation(cfg, { onLog: (e) => logs.push(e), onStop: (s) => (stop = s.reason) });
    if (!cont) break;
  }
  return { logs, stop };
}

const martingale = { id: 'm', ...CLASSIC_TEMPLATES.martingale } as StrategyDefinition;

describe('auto & strategy runner on every game', () => {
  it.each(ALL)('%s: Stake-style autobet (Martingale on loss) keeps the books balanced', (id) => {
    const cfg = makeConfig(id, 'auto', null, 200);
    const { logs } = run(cfg);
    const bets = logs.filter((l) => !l.isStopEvent && !l.isReloadEvent);
    expect(bets.length).toBeGreaterThan(0);
    expect(bets.every((b) => b.gameId === id)).toBe(true);
    // Wallet = start + sum of net profits, to the paisa.
    const net = bets.reduce((s, b) => s + b.netProfit, 0);
    expect(cfg.balance).toBeCloseTo(1000 + net, 6);
    // After every loss the next bet doubles, after a win it resets (unless the run stopped).
    for (let i = 0; i + 1 < bets.length; i++) {
      const expected = bets[i].won ? 1 : bets[i].bet * 2;
      expect(bets[i + 1].bet).toBeCloseTo(expected, 8);
    }
  });

  it.each(ALL)('%s: strategy rules run, including stop-on-profit', (id) => {
    const strat: StrategyDefinition = {
      ...martingale,
      conditions: [
        ...martingale.conditions,
        { type: 'profit', metric: 'profit', op: 'gte', threshold: 5, action: 'stop_autobet', value: 0 },
      ],
    };
    const cfg = makeConfig(id, 'strategy', strat, 0);
    const { stop } = run(cfg, 5000);
    expect(['strategy_stop', 'insufficient_balance']).toContain(stop);
    if (stop === 'strategy_stop') expect(cfg.runStats.profit).toBeGreaterThanOrEqual(5 - 1e-9);
  });

  it('game-specific rule actions change the game settings mid-run', () => {
    const cfg = makeConfig('mines', 'strategy', {
      ...martingale,
      conditions: [{ type: 'bet', when: 'every', count: 1, metric: 'bets', action: 'set_param', param: 'mines', value: 7 }],
    }, 3);
    run(cfg);
    expect(cfg.ctx.params?.mines).toBe(7);

    const limbo = makeConfig('limbo', 'strategy', {
      ...martingale,
      conditions: [{ type: 'bet', when: 'every', count: 1, metric: 'bets', action: 'set_multiplier', value: 5 }],
    }, 2);
    run(limbo);
    expect(limbo.ctx.params?.target).toBeCloseTo(5, 1);

    const flip = makeConfig('flip', 'strategy', {
      ...martingale,
      conditions: [{ type: 'bet', when: 'every', count: 1, metric: 'bets', action: 'switch_over_under', value: 0 }],
    }, 1);
    run(flip);
    expect(flip.ctx.params?.side).toBe('tails');
  });

  it.each(ALL)('%s: backtest horizons run and report a snapshot', (id) => {
    const res = runSeedHorizons({
      seedIdx: 0,
      ...SEEDS,
      startNonce: 1,
      horizons: [100, 500],
      includeBust: false,
      bustCap: 1000,
      ignoreStops: true,
      runType: 'auto',
      startBal: 1000,
      startVault: 0,
      autoVault: { mode: 'off', threshold: 0, amount: 0 },
      autoReload: { enabled: false, target: 0 },
      maxBetCap: 0,
      ctxTemplate: buildRunContext(id, GAME_ADAPTERS[id].defaultParams, 1),
      autoCfg: { onWinMode: 'reset', onWinPct: 0, onLossMode: 'reset', onLossPct: 0, stopOnProfit: 0, stopOnLoss: 0 },
      strategy: null,
    });
    expect(res.snapshots['500']?.bets ?? res.totalBetsExecuted).toBeGreaterThan(0);
  });
});
