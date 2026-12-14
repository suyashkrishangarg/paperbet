import { round8 } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export type CasesDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export interface CaseItem {
  label: string;
  multiplier: number;
  weight: number; // out of 10,000
  color: string;
}

// Payout tables rescaled to 98% RTP (the previous tables paid 108-186%).
// TODO(step 2): replace with Stake's published Cases tables once verified against real bets.
export const CASES_TABLES: Record<CasesDifficulty, CaseItem[]> = {
  easy: [
    { label: 'Common', multiplier: 0.36, weight: 3200, color: '#6b7d93' },
    { label: 'Uncommon', multiplier: 0.72, weight: 3000, color: '#4391e7' },
    { label: 'Rare', multiplier: 1.08, weight: 2800, color: '#00e701' },
    { label: 'Epic', multiplier: 2.26, weight: 800, color: '#b45cff' },
    { label: 'Jackpot', multiplier: 8.14, weight: 200, color: '#ffb347' },
  ],
  medium: [
    { label: 'Common', multiplier: 0.16, weight: 4600, color: '#6b7d93' },
    { label: 'Uncommon', multiplier: 0.49, weight: 2500, color: '#4391e7' },
    { label: 'Rare', multiplier: 1.22, weight: 2000, color: '#00e701' },
    { label: 'Epic', multiplier: 3.26, weight: 750, color: '#b45cff' },
    { label: 'Jackpot', multiplier: 19.57, weight: 150, color: '#ffb347' },
  ],
  hard: [
    { label: 'Dust', multiplier: 0.07, weight: 6500, color: '#6b7d93' },
    { label: 'Uncommon', multiplier: 0.33, weight: 1800, color: '#4391e7' },
    { label: 'Rare', multiplier: 1.31, weight: 1100, color: '#00e701' },
    { label: 'Epic', multiplier: 4.9, weight: 500, color: '#b45cff' },
    { label: 'Jackpot', multiplier: 49, weight: 100, color: '#ffb347' },
  ],
  expert: [
    { label: 'Dust', multiplier: 0, weight: 8000, color: '#6b7d93' },
    { label: 'Uncommon', multiplier: 0.26, weight: 1100, color: '#4391e7' },
    { label: 'Rare', multiplier: 1.58, weight: 600, color: '#00e701' },
    { label: 'Epic', multiplier: 7.9, weight: 250, color: '#b45cff' },
    { label: 'Mythic', multiplier: 131.72, weight: 50, color: '#ffb347' },
  ],
};

function pickCaseItem(float: number, table: CaseItem[]): CaseItem {
  const roll = Math.floor(float * 10000);
  let acc = 0;
  for (const item of table) {
    acc += item.weight;
    if (roll < acc) return item;
  }
  return table[table.length - 1];
}

export function openCaseSpin(bet: number, difficulty: CasesDifficulty, input: StakeRngInput) {
  const table = CASES_TABLES[difficulty];
  const [float, ...decor] = generateFloats({ ...input, cursor: 0, count: 31 });
  const wonItem = pickCaseItem(float, table);
  const strip = decor.map((f) => pickCaseItem(f, table));
  const winningIndex = 23;
  strip[winningIndex] = wonItem;

  const payout = round8(bet * wonItem.multiplier);
  return {
    float,
    wonItem,
    strip,
    winningIndex,
    payout,
    netProfit: round8(payout - bet),
    won: payout > bet,
  };
}
