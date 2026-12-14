import { round8, roundHalfUp } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export interface SlideResult {
  float: number;
  multiplier: number;
  reelStrip: number[];
  winningIndex: number;
}

export function rollSlide(input: StakeRngInput): SlideResult {
  const [float] = generateFloats({ ...input, cursor: 0, count: 1 });
  const raw = float <= 1e-12 ? 1_000_000 : 0.99 / float;
  const multiplier = Math.min(1_000_000, Math.max(1.0, Math.floor(raw * 100) / 100));

  // Build decorative neighboring multipliers for the horizontal reel animation around winningIndex = 24
  const decorFloats = generateFloats({ ...input, cursor: 4, count: 32 });
  const reelStrip = decorFloats.map((f) => {
    const r = f <= 1e-12 ? 100 : 0.99 / f;
    return Math.min(1000, Math.max(1.0, Math.floor(r * 100) / 100));
  });
  const winningIndex = 24;
  reelStrip[winningIndex] = multiplier;

  return { float, multiplier, reelStrip, winningIndex };
}

export function evaluateSlideBet(bet: number, targetMultiplier: number, input: StakeRngInput) {
  const target = Math.min(1_000_000, Math.max(1.01, roundHalfUp(targetMultiplier, 2)));
  const res = rollSlide(input);
  const won = res.multiplier >= target;
  const payout = won ? round8(bet * target) : 0;
  return { ...res, target, won, payout, netProfit: round8(payout - bet) };
}
