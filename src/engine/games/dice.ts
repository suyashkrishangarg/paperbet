import { round8, roundHalfUp } from '../math';
import { generateFloats, hmacSha256Bytes, bytesToHex, type StakeRngInput } from '../provablyFair';
import type { DiceConditionSide } from '../types';

export interface DiceRollResult {
  first4Hex: string;
  first4Bytes: [number, number, number, number];
  fullHex: string;
  float: number;
  rollInt: number;
  roll: number;
}

export function rollStakeDice(input: StakeRngInput): DiceRollResult {
  const digest = hmacSha256Bytes(input.serverSeed, `${input.clientSeed}:${input.nonce}:0`);
  const [float] = generateFloats({ ...input, cursor: 0, count: 1 });
  const rollInt = Math.floor(float * 10001);
  return {
    fullHex: bytesToHex(digest),
    first4Bytes: [digest[0], digest[1], digest[2], digest[3]],
    first4Hex: bytesToHex(digest.slice(0, 4)),
    float,
    rollInt,
    roll: rollInt / 100,
  };
}

export function evaluateDiceWin(rollInt: number, target: number, condition: DiceConditionSide): boolean {
  const targetInt = Math.round(target * 100);
  return condition === 'above' ? rollInt > targetInt : rollInt < targetInt;
}

export function computeDiceParamsFromChance(rawChance: number, condition: DiceConditionSide) {
  const winChance = Math.min(98.0, Math.max(0.01, roundHalfUp(rawChance, 2)));
  const target = condition === 'above' ? roundHalfUp(100 - winChance, 2) : winChance;
  const exactMultiplier = 99 / winChance;
  const multiplier = roundHalfUp(exactMultiplier, 4);
  return { winChance, target, exactMultiplier, multiplier };
}

export function computeDiceParamsFromTarget(rawTarget: number, condition: DiceConditionSide) {
  const minT = condition === 'above' ? 2.0 : 0.01;
  const maxT = condition === 'above' ? 99.99 : 98.0;
  const target = Math.min(maxT, Math.max(minT, roundHalfUp(rawTarget, 2)));
  const winChance = condition === 'above' ? roundHalfUp(100 - target, 2) : target;
  const exactMultiplier = 99 / winChance;
  const multiplier = roundHalfUp(exactMultiplier, 4);
  return { winChance, target, exactMultiplier, multiplier };
}

export function computeDicePayout(bet: number, won: boolean, exactMultiplier: number): number {
  return won ? round8(bet * exactMultiplier) : 0;
}
