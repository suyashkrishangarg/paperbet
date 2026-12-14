import { round8 } from '../math';
import { generateFloats, type StakeRngInput } from '../provablyFair';

export interface DiamondGem {
  id: number; // 0..6
  name: string;
  color: string;
}

export const DIAMOND_GEMS: DiamondGem[] = [
  { id: 0, name: 'Ruby', color: '#ff3b5c' },
  { id: 1, name: 'Amber', color: '#ffb347' },
  { id: 2, name: 'Emerald', color: '#00e701' },
  { id: 3, name: 'Sapphire', color: '#2b90ff' },
  { id: 4, name: 'Amethyst', color: '#b45cff' },
  { id: 5, name: 'Cyan', color: '#26e6d9' },
  { id: 6, name: 'Pink', color: '#ff66b2' },
];

export type DiamondsHandName =
  | '5 of a Kind'
  | '4 of a Kind'
  | 'Full House'
  | '3 of a Kind'
  | 'Two Pair'
  | 'One Pair'
  | 'No Match';

export const DIAMONDS_PAYTABLE: { name: DiamondsHandName; multiplier: number; chancePct: string }[] = [
  { name: '5 of a Kind', multiplier: 50, chancePct: '0.04%' },
  { name: '4 of a Kind', multiplier: 5, chancePct: '1.25%' },
  { name: 'Full House', multiplier: 4, chancePct: '2.50%' },
  { name: '3 of a Kind', multiplier: 3, chancePct: '12.50%' },
  { name: 'Two Pair', multiplier: 2, chancePct: '18.74%' },
  { name: 'One Pair', multiplier: 0.1, chancePct: '49.98%' },
  { name: 'No Match', multiplier: 0, chancePct: '14.99%' },
];

export function rollDiamonds(input: StakeRngInput) {
  const floats = generateFloats({ ...input, cursor: 0, count: 5 });
  const gemIds = floats.map((f) => Math.floor(f * 7));
  const counts = new Map<number, number>();
  for (const g of gemIds) counts.set(g, (counts.get(g) ?? 0) + 1);
  const groups = Array.from(counts.values()).sort((a, b) => b - a);

  let handName: DiamondsHandName = 'No Match';
  let multiplier = 0;
  if (groups[0] === 5) {
    handName = '5 of a Kind';
    multiplier = 50;
  } else if (groups[0] === 4) {
    handName = '4 of a Kind';
    multiplier = 5;
  } else if (groups[0] === 3 && groups[1] === 2) {
    handName = 'Full House';
    multiplier = 4;
  } else if (groups[0] === 3) {
    handName = '3 of a Kind';
    multiplier = 3;
  } else if (groups[0] === 2 && groups[1] === 2) {
    handName = 'Two Pair';
    multiplier = 2;
  } else if (groups[0] === 2) {
    handName = 'One Pair';
    multiplier = 0.1;
  }

  return { gemIds, gems: gemIds.map((id) => DIAMOND_GEMS[id]), handName, multiplier };
}

export function evaluateDiamondsBet(bet: number, input: StakeRngInput) {
  const res = rollDiamonds(input);
  const payout = round8(bet * res.multiplier);
  return { ...res, payout, netProfit: round8(payout - bet), won: payout > bet };
}
