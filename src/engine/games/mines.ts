import { nCr, round8, roundHalfUp } from '../math';
import { selectUniqueIndices, type StakeRngInput } from '../provablyFair';

export const MINES_GRID_SIZE = 25;

/**
 * Generates mine indices [0..24] using Stake's Fisher-Yates non-replacement selection.
 */
export function generateMineBoard(input: StakeRngInput, mineCount: number): number[] {
  const m = Math.min(24, Math.max(1, Math.floor(mineCount)));
  return selectUniqueIndices({ ...input, cursor: 0 }, MINES_GRID_SIZE, m);
}

/**
 * Exact Stake Mines multiplier (99% RTP): 0.99 * C(25, gems) / C(25 - mines, gems).
 */
export function getMinesMultiplier(mineCount: number, gemsRevealed: number): number {
  if (gemsRevealed <= 0) return 1;
  const m = Math.min(24, Math.max(1, Math.floor(mineCount)));
  const safeTotal = MINES_GRID_SIZE - m;
  if (gemsRevealed > safeTotal) return 0;
  const raw = 0.99 * (nCr(MINES_GRID_SIZE, gemsRevealed) / nCr(safeTotal, gemsRevealed));
  return roundHalfUp(raw, 2);
}

export function getNextMinesMultiplier(mineCount: number, currentGems: number): number {
  return getMinesMultiplier(mineCount, currentGems + 1);
}

export function computeMinesPayout(bet: number, mineCount: number, gemsRevealed: number): number {
  return round8(bet * getMinesMultiplier(mineCount, gemsRevealed));
}
