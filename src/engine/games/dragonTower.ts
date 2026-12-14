import { round8, roundHalfUp } from '../math';
import { selectUniqueIndices, type StakeRngInput } from '../provablyFair';

export type TowerDifficulty = 'easy' | 'medium' | 'hard' | 'expert' | 'master';

export const TOWER_LEVELS = 9;

export const TOWER_CONFIG: Record<TowerDifficulty, { label: string; cols: number; safeCount: number }> = {
  easy: { label: 'Easy (3/4 Safe)', cols: 4, safeCount: 3 },
  medium: { label: 'Medium (2/3 Safe)', cols: 3, safeCount: 2 },
  hard: { label: 'Hard (1/2 Safe)', cols: 2, safeCount: 1 },
  expert: { label: 'Expert (1/3 Safe)', cols: 3, safeCount: 1 },
  master: { label: 'Master (1/4 Safe)', cols: 4, safeCount: 1 },
};

/**
 * Generates safe tile indices per level [level 0..8].
 */
export function generateTowerRows(input: StakeRngInput, difficulty: TowerDifficulty): number[][] {
  const cfg = TOWER_CONFIG[difficulty];
  const rows: number[][] = [];
  for (let lvl = 0; lvl < TOWER_LEVELS; lvl++) {
    const safeCols = selectUniqueIndices({ ...input, cursor: lvl * cfg.safeCount }, cfg.cols, cfg.safeCount);
    rows.push(safeCols);
  }
  return rows;
}

/**
 * Exact 98% RTP Dragon Tower multiplier at `clearedLevels` (1..9).
 */
export function getTowerMultiplier(difficulty: TowerDifficulty, clearedLevels: number): number {
  if (clearedLevels <= 0) return 1;
  const cfg = TOWER_CONFIG[difficulty];
  const raw = 0.98 * ((cfg.cols / cfg.safeCount) ** clearedLevels);
  return roundHalfUp(raw, 2);
}

export function computeTowerPayout(bet: number, difficulty: TowerDifficulty, clearedLevels: number): number {
  return round8(bet * getTowerMultiplier(difficulty, clearedLevels));
}
