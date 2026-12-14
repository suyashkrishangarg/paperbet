import { round8 } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

export type RouletteColor = 'green' | 'red' | 'black';

export function getRouletteColor(num: number): RouletteColor {
  if (num === 0) return 'green';
  return RED_NUMBERS.has(num) ? 'red' : 'black';
}

export type RouletteBetKey =
  | `straight:${number}`
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low'
  | 'high'
  | 'dozen1'
  | 'dozen2'
  | 'dozen3'
  | 'col1'
  | 'col2'
  | 'col3';

export type RouletteBetMap = Partial<Record<RouletteBetKey, number>>;

export function rollRoulette(input: StakeRngInput) {
  const [float] = generateFloats({ ...input, cursor: 0, count: 1 });
  const pocket = Math.floor(float * 37);
  return { float, pocket, color: getRouletteColor(pocket) };
}

export function doesRouletteBetWin(key: RouletteBetKey, pocket: number): { won: boolean; multiplier: number } {
  if (key.startsWith('straight:')) {
    const num = parseInt(key.split(':')[1], 10);
    return { won: pocket === num, multiplier: 36 };
  }
  if (pocket === 0) return { won: false, multiplier: 0 };

  switch (key) {
    case 'red':
      return { won: RED_NUMBERS.has(pocket), multiplier: 2 };
    case 'black':
      return { won: !RED_NUMBERS.has(pocket), multiplier: 2 };
    case 'even':
      return { won: pocket % 2 === 0, multiplier: 2 };
    case 'odd':
      return { won: pocket % 2 === 1, multiplier: 2 };
    case 'low':
      return { won: pocket >= 1 && pocket <= 18, multiplier: 2 };
    case 'high':
      return { won: pocket >= 19 && pocket <= 36, multiplier: 2 };
    case 'dozen1':
      return { won: pocket >= 1 && pocket <= 12, multiplier: 3 };
    case 'dozen2':
      return { won: pocket >= 13 && pocket <= 24, multiplier: 3 };
    case 'dozen3':
      return { won: pocket >= 25 && pocket <= 36, multiplier: 3 };
    case 'col1':
      return { won: pocket % 3 === 1, multiplier: 3 };
    case 'col2':
      return { won: pocket % 3 === 2, multiplier: 3 };
    case 'col3':
      return { won: pocket % 3 === 0, multiplier: 3 };
    default:
      return { won: false, multiplier: 0 };
  }
}

export function evaluateRouletteSpin(bets: RouletteBetMap, input: StakeRngInput) {
  const res = rollRoulette(input);
  let totalBet = 0;
  let totalPayout = 0;

  for (const [k, amt] of Object.entries(bets) as [RouletteBetKey, number | undefined][]) {
    const betAmt = Math.max(0, amt ?? 0);
    if (betAmt <= 0) continue;
    totalBet = round8(totalBet + betAmt);
    const { won, multiplier } = doesRouletteBetWin(k, res.pocket);
    if (won) totalPayout = round8(totalPayout + round8(betAmt * multiplier));
  }

  return {
    ...res,
    totalBet,
    payout: totalPayout,
    netProfit: round8(totalPayout - totalBet),
    won: totalPayout > totalBet,
  };
}
