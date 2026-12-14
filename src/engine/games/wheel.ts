import { round8 } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export type WheelRisk = 'low' | 'medium' | 'high';
export type WheelSegments = 10 | 20 | 30 | 40 | 50;

export function getWheelSegments(segments: WheelSegments, risk: WheelRisk): number[] {
  if (risk === 'low') {
    const base10 = [1.5, 1.2, 1.2, 1.2, 0, 1.2, 1.2, 1.2, 1.2, 0];
    const repeats = segments / 10;
    const out: number[] = [];
    for (let i = 0; i < repeats; i++) out.push(...base10);
    return out;
  }
  if (risk === 'medium') {
    const base10 = [0, 1.9, 0, 1.5, 0, 2, 0, 1.5, 0, 3];
    if (segments === 10) return base10;
    const out: number[] = [];
    const repeats = segments / 10;
    for (let i = 0; i < repeats; i++) {
      // Previously one 3x segment became 4x for 30+ segments, pushing RTP above 100%.
      // TODO(step 2): confirm Stake's exact medium-risk segment order for 20-50 segments.
      out.push(...base10);
    }
    return out;
  }
  // High risk: 1 big jackpot segment, rest 0
  const jackpotMap: Record<WheelSegments, number> = {
    10: 9.9,
    20: 19.8,
    30: 29.7,
    40: 39.6,
    50: 49.5,
  };
  const out = new Array(segments).fill(0);
  out[0] = jackpotMap[segments];
  return out;
}

export function rollWheel(input: StakeRngInput, segments: WheelSegments, risk: WheelRisk) {
  const [float] = generateFloats({ ...input, cursor: 0, count: 1 });
  const wheel = getWheelSegments(segments, risk);
  const segmentIndex = Math.floor(float * segments);
  const multiplier = wheel[segmentIndex] ?? 0;
  return { float, segmentIndex, multiplier, wheel };
}

export function evaluateWheelBet(bet: number, segments: WheelSegments, risk: WheelRisk, input: StakeRngInput) {
  const res = rollWheel(input, segments, risk);
  const payout = round8(bet * res.multiplier);
  return { ...res, payout, netProfit: round8(payout - bet), won: payout > bet };
}
