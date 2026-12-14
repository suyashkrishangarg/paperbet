import { round8, roundHalfUp } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export type CoinSide = 'heads' | 'tails';

export function rollCoinFlip(input: StakeRngInput, cursor: number): CoinSide {
  const [float] = generateFloats({ ...input, cursor, count: 1 });
  return Math.floor(float * 2) === 0 ? 'heads' : 'tails';
}

export function getFlipMultiplier(flipsWon: number): number {
  if (flipsWon <= 0) return 1;
  return roundHalfUp(0.98 * 2 ** flipsWon, 2);
}

export function computeFlipPayout(bet: number, flipsWon: number): number {
  return round8(bet * getFlipMultiplier(flipsWon));
}
