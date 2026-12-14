import { round8, roundHalfUp } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export interface LimboResult {
  float: number;
  multiplier: number;
}

/**
 * Exact 99% RTP Limbo formula:
 * raw = (0.99 / float), floored to 2 decimals, minimum 1.00x, capped at 1,000,000.00x.
 */
export function rollLimbo(input: StakeRngInput): LimboResult {
  const [float] = generateFloats({ ...input, cursor: 0, count: 1 });
  const raw = float <= 1e-12 ? 1_000_000 : 0.99 / float;
  const floored = Math.floor(raw * 100) / 100;
  const multiplier = Math.min(1_000_000, Math.max(1.0, floored));
  return { float, multiplier };
}

export function limboWinChance(targetMultiplier: number): number {
  const clamped = Math.min(1_000_000, Math.max(1.01, targetMultiplier));
  return roundHalfUp(99 / clamped, 4);
}

export function evaluateLimboBet(bet: number, targetMultiplier: number, input: StakeRngInput) {
  const target = Math.min(1_000_000, Math.max(1.01, roundHalfUp(targetMultiplier, 2)));
  const res = rollLimbo(input);
  const won = res.multiplier >= target;
  const payout = won ? round8(bet * target) : 0;
  return { ...res, target, won, payout, netProfit: round8(payout - bet) };
}
