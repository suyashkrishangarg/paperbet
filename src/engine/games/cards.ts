export type CardSuit = 'diamonds' | 'hearts' | 'spades' | 'clubs';
export type CardRank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface PlayingCard {
  index: number; // 0..51
  suit: CardSuit;
  suitSymbol: string;
  rank: CardRank;
  rankValue: number; // 1 (Ace) .. 13 (King)
  isRed: boolean;
}

const SUITS: { suit: CardSuit; symbol: string; isRed: boolean }[] = [
  { suit: 'diamonds', symbol: '♦', isRed: true },
  { suit: 'hearts', symbol: '♥', isRed: true },
  { suit: 'spades', symbol: '♠', isRed: false },
  { suit: 'clubs', symbol: '♣', isRed: false },
];

const RANKS: CardRank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/**
 * Stake 52-card index mapping (0..51).
 */
export function cardFromIndex(index: number): PlayingCard {
  const safe = ((Math.floor(index) % 52) + 52) % 52;
  const rankIdx = safe % 13;
  const suitIdx = Math.floor(safe / 13);
  const s = SUITS[suitIdx];
  return {
    index: safe,
    suit: s.suit,
    suitSymbol: s.symbol,
    rank: RANKS[rankIdx],
    rankValue: rankIdx + 1,
    isRed: s.isRed,
  };
}
