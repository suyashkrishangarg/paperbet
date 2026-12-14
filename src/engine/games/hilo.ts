import { roundHalfUp } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';
import { cardFromIndex, type PlayingCard } from './cards';

export type HiloGuess = 'higher' | 'lower' | 'same';

export function drawHiloCard(input: StakeRngInput, cursor: number): PlayingCard {
  const [float] = generateFloats({ ...input, cursor, count: 1 });
  return cardFromIndex(Math.floor(float * 52));
}

/**
 * Stake Hilo probabilities:
 * - On Ace (1): 'higher' = Higher or Same (13/13? No, Higher = 12/13, Same = 1/13; on Stake, Ace allows Higher or Same).
 * - On King (13): 'lower' = Lower or Same (13/13? Lower = 12/13, Same = 1/13).
 * - On 2..Q: Higher or Same = (14 - rank) / 13, Lower or Same = rank / 13.
 */
export function getHiloChoiceStats(currentRank: number) {
  if (currentRank === 1) {
    // Ace: Higher (2..K = 12/13) or Same (1/13)
    const highChance = 12 / 13;
    const sameChance = 1 / 13;
    return {
      higherLabel: 'Higher',
      lowerLabel: 'Same',
      higherProb: highChance,
      lowerProb: sameChance,
      higherMult: roundHalfUp(0.99 / highChance, 4),
      lowerMult: roundHalfUp(0.99 / sameChance, 4),
      canHigh: true,
      canLow: true,
      lowIsSame: true,
      highIsSame: false,
    };
  }
  if (currentRank === 13) {
    // King: Lower (A..Q = 12/13) or Same (1/13)
    const lowChance = 12 / 13;
    const sameChance = 1 / 13;
    return {
      higherLabel: 'Same',
      lowerLabel: 'Lower',
      higherProb: sameChance,
      lowerProb: lowChance,
      higherMult: roundHalfUp(0.99 / sameChance, 4),
      lowerMult: roundHalfUp(0.99 / lowChance, 4),
      canHigh: true,
      canLow: true,
      highIsSame: true,
      lowIsSame: false,
    };
  }
  // 2..Q: Higher or Same vs Lower or Same
  const highOrSame = (14 - currentRank) / 13;
  const lowOrSame = currentRank / 13;
  return {
    higherLabel: 'Higher or Same',
    lowerLabel: 'Lower or Same',
    higherProb: highOrSame,
    lowerProb: lowOrSame,
    higherMult: roundHalfUp(0.99 / highOrSame, 4),
    lowerMult: roundHalfUp(0.99 / lowOrSame, 4),
    canHigh: true,
    canLow: true,
    highIsSame: false,
    lowIsSame: false,
  };
}

export function evaluateHiloStep(prevRank: number, nextRank: number, guess: 'higher' | 'lower') {
  const stats = getHiloChoiceStats(prevRank);
  if (guess === 'higher') {
    const won = stats.highIsSame ? nextRank === prevRank : (prevRank === 1 ? nextRank > prevRank : nextRank >= prevRank);
    return { won, stepMultiplier: stats.higherMult };
  }
  const won = stats.lowIsSame ? nextRank === prevRank : (prevRank === 13 ? nextRank < prevRank : nextRank <= prevRank);
  return { won, stepMultiplier: stats.lowerMult };
}
