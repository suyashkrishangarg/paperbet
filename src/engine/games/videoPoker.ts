import { round8 } from '../math';
import { selectUniqueIndices, type StakeRngInput } from '../provablyFair';
import { cardFromIndex, type PlayingCard } from './cards';

export type VideoPokerRankName =
  | 'Royal Flush'
  | 'Straight Flush'
  | 'Four of a Kind'
  | 'Full House'
  | 'Flush'
  | 'Straight'
  | 'Three of a Kind'
  | 'Two Pair'
  | 'Jacks or Better'
  | 'Nothing';

export const VIDEO_POKER_PAYTABLE: { name: VideoPokerRankName; multiplier: number }[] = [
  { name: 'Royal Flush', multiplier: 800 },
  { name: 'Straight Flush', multiplier: 60 },
  { name: 'Four of a Kind', multiplier: 22 },
  { name: 'Full House', multiplier: 9 },
  { name: 'Flush', multiplier: 6 },
  { name: 'Straight', multiplier: 4 },
  { name: 'Three of a Kind', multiplier: 3 },
  { name: 'Two Pair', multiplier: 2 },
  { name: 'Jacks or Better', multiplier: 1 },
];

/**
 * Deals 10 unique cards via Stake Fisher-Yates (first 5 = initial deal, next 5 = replacement pool).
 */
export function dealVideoPokerDeck10(input: StakeRngInput): PlayingCard[] {
  return selectUniqueIndices({ ...input, cursor: 0 }, 52, 10).map(cardFromIndex);
}

export function evaluateVideoPokerHand(cards: PlayingCard[]): { name: VideoPokerRankName; multiplier: number } {
  const rankVals = cards.map((c) => (c.rankValue === 1 ? 14 : c.rankValue)).sort((a, b) => a - b);
  const suits = new Set(cards.map((c) => c.suit));
  const isFlush = suits.size === 1;

  const isWheel =
    rankVals[0] === 2 && rankVals[1] === 3 && rankVals[2] === 4 && rankVals[3] === 5 && rankVals[4] === 14;
  const isRegularStraight =
    new Set(rankVals).size === 5 && rankVals[4] - rankVals[0] === 4;
  const isStraight = isWheel || isRegularStraight;

  const counts = new Map<number, number>();
  for (const r of rankVals) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  if (isFlush && isStraight && rankVals[0] === 10 && rankVals[4] === 14) {
    return { name: 'Royal Flush', multiplier: 800 };
  }
  if (isFlush && isStraight) return { name: 'Straight Flush', multiplier: 60 };
  if (groups[0][1] === 4) return { name: 'Four of a Kind', multiplier: 22 };
  if (groups[0][1] === 3 && groups[1][1] === 2) return { name: 'Full House', multiplier: 9 };
  if (isFlush) return { name: 'Flush', multiplier: 6 };
  if (isStraight) return { name: 'Straight', multiplier: 4 };
  if (groups[0][1] === 3) return { name: 'Three of a Kind', multiplier: 3 };
  if (groups[0][1] === 2 && groups[1][1] === 2) return { name: 'Two Pair', multiplier: 2 };
  if (groups[0][1] === 2 && groups[0][0] >= 11) return { name: 'Jacks or Better', multiplier: 1 };
  return { name: 'Nothing', multiplier: 0 };
}

export function settleVideoPoker(bet: number, finalHand: PlayingCard[]) {
  const evalRes = evaluateVideoPokerHand(finalHand);
  const payout = round8(bet * evalRes.multiplier);
  return { ...evalRes, payout, netProfit: round8(payout - bet), won: payout > 0 };
}
