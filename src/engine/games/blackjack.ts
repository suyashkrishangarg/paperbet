import { round8 } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';
import { cardFromIndex, type PlayingCard } from './cards';

export function drawBlackjackCards(input: StakeRngInput, cursor: number, count: number): PlayingCard[] {
  return generateFloats({ ...input, cursor, count }).map((f) => cardFromIndex(Math.floor(f * 52)));
}

export function evaluateBlackjackHand(cards: PlayingCard[]): { total: number; isSoft: boolean; isBust: boolean; isBlackjack: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rankValue === 1) {
      aces += 1;
      total += 11;
    } else if (c.rankValue >= 10) {
      total += 10;
    } else {
      total += c.rankValue;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  const isSoft = aces > 0;
  const isBust = total > 21;
  const isBlackjack = cards.length === 2 && total === 21;
  return { total, isSoft, isBust, isBlackjack };
}

export type BlackjackOutcome = 'blackjack' | 'win' | 'push' | 'loss';

export function settleBlackjackHand(
  playerCards: PlayingCard[],
  dealerCards: PlayingCard[],
  bet: number,
  isSplitHand = false
): { outcome: BlackjackOutcome; payout: number; multiplier: number } {
  const p = evaluateBlackjackHand(playerCards);
  const d = evaluateBlackjackHand(dealerCards);

  if (p.isBust) return { outcome: 'loss', payout: 0, multiplier: 0 };
  if (p.isBlackjack && !isSplitHand) {
    if (d.isBlackjack) return { outcome: 'push', payout: round8(bet), multiplier: 1 };
    return { outcome: 'blackjack', payout: round8(bet * 2.5), multiplier: 2.5 };
  }
  if (d.isBlackjack && !p.isBlackjack) {
    return { outcome: 'loss', payout: 0, multiplier: 0 };
  }
  if (d.isBust || p.total > d.total) {
    return { outcome: 'win', payout: round8(bet * 2), multiplier: 2 };
  }
  if (p.total === d.total) {
    return { outcome: 'push', payout: round8(bet), multiplier: 1 };
  }
  return { outcome: 'loss', payout: 0, multiplier: 0 };
}
