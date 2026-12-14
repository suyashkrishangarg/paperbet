import { round8 } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export type PlinkoRisk = 'low' | 'medium' | 'high';
export type PlinkoRows = 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;

// Official Stake Plinko symmetric multiplier tables (left-to-right buckets 0..rows)
const HALF_TABLES: Record<PlinkoRisk, Record<PlinkoRows, number[]>> = {
  low: {
    8: [5.6, 2.1, 1.1, 1, 0.5],
    9: [5.6, 2, 1.6, 1, 0.7],
    10: [8.9, 3, 1.4, 1.1, 1, 0.5],
    11: [8.4, 3, 1.9, 1.3, 1, 0.7],
    12: [10, 3, 1.6, 1.4, 1.1, 1, 0.5],
    13: [8.1, 4, 3, 1.9, 1.2, 0.9, 0.7],
    14: [7.1, 4, 1.9, 1.4, 1.3, 1.1, 1, 0.5],
    15: [15, 8, 3, 2, 1.5, 1.1, 1, 0.7],
    16: [16, 9, 2, 1.4, 1.4, 1.2, 1.1, 1, 0.5],
  },
  medium: {
    8: [13, 3, 1.3, 0.7, 0.4],
    9: [18, 4, 1.7, 0.9, 0.5],
    10: [22, 5, 2, 1.4, 0.6, 0.4],
    11: [24, 6, 3, 1.8, 0.7, 0.5],
    12: [33, 11, 4, 2, 1.1, 0.6, 0.3],
    13: [43, 13, 6, 3, 1.3, 0.7, 0.4],
    14: [58, 15, 7, 4, 1.9, 1, 0.5, 0.2],
    15: [88, 18, 11, 5, 3, 1.3, 0.5, 0.3],
    16: [110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3],
  },
  high: {
    8: [29, 4, 1.5, 0.3, 0.2],
    9: [43, 7, 2, 0.6, 0.2],
    10: [76, 10, 3, 0.9, 0.3, 0.2],
    11: [120, 14, 5.2, 1.4, 0.4, 0.2],
    12: [170, 24, 8.1, 2, 0.7, 0.2, 0.2],
    13: [260, 37, 11, 4, 1, 0.2, 0.2],
    14: [420, 56, 18, 5, 1.9, 0.3, 0.2, 0.2],
    15: [620, 83, 27, 8, 3, 0.5, 0.2, 0.2],
    16: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2],
  },
};

export function getPlinkoMultipliers(rows: PlinkoRows, risk: PlinkoRisk): number[] {
  const half = HALF_TABLES[risk][rows];
  if (rows % 2 === 0) {
    return [...half, ...half.slice(0, -1).reverse()];
  }
  return [...half, ...half.slice().reverse()];
}

export interface PlinkoDropResult {
  directions: (0 | 1)[];
  bucketIndex: number;
  multiplier: number;
}

export function rollPlinko(input: StakeRngInput, rows: PlinkoRows, risk: PlinkoRisk): PlinkoDropResult {
  const floats = generateFloats({ ...input, cursor: 0, count: rows });
  const directions: (0 | 1)[] = floats.map((f) => (Math.floor(f * 2) === 1 ? 1 : 0));
  const bucketIndex = directions.reduce<number>((sum, d) => sum + d, 0);
  const mults = getPlinkoMultipliers(rows, risk);
  const multiplier = mults[bucketIndex] ?? 0;
  return { directions, bucketIndex, multiplier };
}

export function evaluatePlinkoBet(bet: number, rows: PlinkoRows, risk: PlinkoRisk, input: StakeRngInput) {
  const res = rollPlinko(input, rows, risk);
  const payout = round8(bet * res.multiplier);
  return { ...res, payout, netProfit: round8(payout - bet), won: payout > bet };
}
