import { describe, expect, it } from 'vitest';
import { GAME_ADAPTERS, basicStrategyAction, resolveRound, videoPokerHolds } from '../adapters';
import { cardFromIndex } from '../games/cards';
import type { GameId } from '../types';

const SEED = { serverSeed: 'a'.repeat(64), clientSeed: 'paperbet-test' };

/** Average return per 1-unit bet over n seeded rounds. */
function rtp(id: GameId, params: Record<string, unknown> | undefined, n: number) {
  let paid = 0;
  for (let i = 0; i < n; i++) paid += resolveRound(id, params, { ...SEED, nonce: i }).payoutMult;
  return paid / n;
}

// [game, params, expected RTP, tolerance]. Tolerances are wide enough for n rounds of that game's variance.
const CASES: [GameId, Record<string, unknown> | undefined, number, number][] = [
  ['dice', { target: 50.5, condition: 'above' }, 0.99, 0.02],
  ['limbo', { target: 2 }, 0.99, 0.03],
  ['crash', { target: 2 }, 0.99, 0.04],
  ['slide', { target: 2 }, 0.99, 0.03],
  ['mines', { mines: 3, tiles: [0, 1] }, 0.99, 0.03],
  ['dragonTower', { difficulty: 'easy', levels: 2 }, 0.98, 0.03],
  ['pump', { difficulty: 'easy', pumps: 3 }, 0.98, 0.03],
  ['flip', { side: 'heads', flips: 1 }, 0.98, 0.03],
  ['hilo', { cashoutAt: 1.5 }, 0.99, 0.04],
  ['baccarat', { side: 'player' }, 0.988, 0.03],
  ['roulette', { bets: { red: 1 } }, 0.973, 0.03],
];

describe('game adapters', () => {
  it('has an adapter for every game, and each resolves deterministically', () => {
    for (const id of Object.keys(GAME_ADAPTERS) as GameId[]) {
      const a = resolveRound(id, undefined, { ...SEED, nonce: 7 });
      const b = resolveRound(id, undefined, { ...SEED, nonce: 7 });
      expect(a.payoutMult, id).toBe(b.payoutMult);
      expect(a.payoutMult, id).toBeGreaterThanOrEqual(0);
      expect(typeof a.outcome, id).toBe('string');
    }
  });

  it.each(CASES)('%s pays back close to its stated RTP', (id, params, expected, tol) => {
    expect(Math.abs(rtp(id, params, 20000) - expected)).toBeLessThan(tol);
  });

  it('all remaining games return a sane RTP (between 85% and 105%) under default settings', () => {
    for (const id of ['plinko', 'keno', 'wheel', 'diamonds', 'cases', 'blackjack', 'videoPoker'] as GameId[]) {
      const r = rtp(id, undefined, 20000);
      expect(r, id).toBeGreaterThan(0.85);
      expect(r, id).toBeLessThan(1.05);
    }
  });

  it('win-chance knob round-trips for target games', () => {
    for (const id of ['dice', 'limbo', 'crash', 'slide', 'hilo'] as GameId[]) {
      const a = GAME_ADAPTERS[id];
      const p = a.chance!.set(a.defaultParams, 33);
      expect(Math.abs(a.chance!.get(p) - 33)).toBeLessThan(0.5);
    }
  });

  it('basic strategy: stands on hard 17, doubles 11, hits 16 vs 10', () => {
    const c = (rank: number, suit = 0) => cardFromIndex(suit * 13 + (rank - 1));
    expect(basicStrategyAction([c(10), c(7)], c(10))).toBe('stand');
    expect(basicStrategyAction([c(5), c(6)], c(6))).toBe('double');
    expect(basicStrategyAction([c(10), c(6)], c(10))).toBe('hit');
  });

  it('video poker holds a made straight and a high pair', () => {
    const c = (rank: number, suit: number) => cardFromIndex(suit * 13 + (rank - 1));
    expect(videoPokerHolds([c(5, 0), c(6, 1), c(7, 2), c(8, 3), c(9, 0)])).toEqual([true, true, true, true, true]);
    expect(videoPokerHolds([c(11, 0), c(11, 1), c(2, 2), c(7, 3), c(9, 0)])).toEqual([true, true, false, false, false]);
  });
});
