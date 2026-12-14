import { round8 } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';
import { cardFromIndex, type PlayingCard } from './cards';

export function baccaratCardPoint(card: PlayingCard): number {
  if (card.rankValue >= 10) return 0;
  return card.rankValue;
}

export function baccaratHandScore(cards: PlayingCard[]): number {
  return cards.reduce((sum, c) => sum + baccaratCardPoint(c), 0) % 10;
}

export type BaccaratWinner = 'player' | 'banker' | 'tie';

export interface BaccaratBetInput {
  player: number;
  banker: number;
  tie: number;
}

/**
 * Full Punto Banco / Stake Baccarat rules (draw up to 6 cards from 52-card stream).
 */
export function playBaccaratRound(bets: BaccaratBetInput, input: StakeRngInput) {
  const cards = generateFloats({ ...input, cursor: 0, count: 6 }).map((f) =>
    cardFromIndex(Math.floor(f * 52))
  );

  const playerCards: PlayingCard[] = [cards[0], cards[2]];
  const bankerCards: PlayingCard[] = [cards[1], cards[3]];
  let cursor = 4;

  let pScore = baccaratHandScore(playerCards);
  let bScore = baccaratHandScore(bankerCards);

  const natural = pScore >= 8 || bScore >= 8;
  if (!natural) {
    let playerThirdVal: number | null = null;
    if (pScore <= 5) {
      const c = cards[cursor++];
      playerCards.push(c);
      playerThirdVal = baccaratCardPoint(c);
      pScore = baccaratHandScore(playerCards);
    }

    if (playerThirdVal === null) {
      if (bScore <= 5) {
        bankerCards.push(cards[cursor++]);
        bScore = baccaratHandScore(bankerCards);
      }
    } else {
      const bankerDraws =
        bScore <= 2 ||
        (bScore === 3 && playerThirdVal !== 8) ||
        (bScore === 4 && playerThirdVal >= 2 && playerThirdVal <= 7) ||
        (bScore === 5 && playerThirdVal >= 4 && playerThirdVal <= 7) ||
        (bScore === 6 && (playerThirdVal === 6 || playerThirdVal === 7));
      if (bankerDraws) {
        bankerCards.push(cards[cursor++]);
        bScore = baccaratHandScore(bankerCards);
      }
    }
  }

  const winner: BaccaratWinner = pScore > bScore ? 'player' : bScore > pScore ? 'banker' : 'tie';

  const betP = Math.max(0, bets.player || 0);
  const betB = Math.max(0, bets.banker || 0);
  const betT = Math.max(0, bets.tie || 0);
  const totalBet = round8(betP + betB + betT);

  let payout = 0;
  if (winner === 'player') {
    payout = round8(betP * 2);
  } else if (winner === 'banker') {
    payout = round8(betB * 1.95);
  } else {
    // On Tie: Player & Banker push (1x), Tie pays 9x (8:1)
    payout = round8(betP + betB + betT * 9);
  }

  return {
    playerCards,
    bankerCards,
    playerScore: pScore,
    bankerScore: bScore,
    winner,
    totalBet,
    payout,
    netProfit: round8(payout - totalBet),
    won: payout > totalBet,
  };
}
