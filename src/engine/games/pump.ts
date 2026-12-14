import { nCr, round8, roundHalfUp } from '../math';
import { selectUniqueIndices, type StakeRngInput } from '../provablyFair';

export type PumpDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export const PUMP_POOL_SIZE = 25;

export const PUMP_CONFIG: Record<PumpDifficulty, { label: string; pops: number }> = {
  easy: { label: 'Easy (1 Pop / 25)', pops: 1 },
  medium: { label: 'Medium (3 Pops / 25)', pops: 3 },
  hard: { label: 'Hard (5 Pops / 25)', pops: 5 },
  expert: { label: 'Expert (10 Pops / 25)', pops: 10 },
};

/**
 * Generates pop step indices [1..(25-pops+1)] using Stake Fisher-Yates selection over 25 stages.
 */
export function generatePumpPopSet(input: StakeRngInput, difficulty: PumpDifficulty): Set<number> {
  const pops = PUMP_CONFIG[difficulty].pops;
  const indices = selectUniqueIndices({ ...input, cursor: 0 }, PUMP_POOL_SIZE, pops);
  return new Set(indices);
}

export function getPumpMultiplier(difficulty: PumpDifficulty, safePumps: number): number {
  if (safePumps <= 0) return 1;
  const pops = PUMP_CONFIG[difficulty].pops;
  const safeTotal = PUMP_POOL_SIZE - pops;
  if (safePumps > safeTotal) return 0;
  return roundHalfUp(0.98 * (nCr(PUMP_POOL_SIZE, safePumps) / nCr(safeTotal, safePumps)), 2);
}

export function computePumpPayout(bet: number, difficulty: PumpDifficulty, safePumps: number): number {
  return round8(bet * getPumpMultiplier(difficulty, safePumps));
}
