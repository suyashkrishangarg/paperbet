import { describe, expect, it } from 'vitest';
import { getPlinkoMultipliers, type PlinkoRisk, type PlinkoRows } from '../games/plinko';
import { getWheelSegments, type WheelRisk, type WheelSegments } from '../games/wheel';
import { getKenoPaytable, type KenoRisk } from '../games/keno';
import { DIAMONDS_PAYTABLE } from '../games/diamonds';
import { CASES_TABLES } from '../games/cases';

const nCr = (n: number, k: number) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };

/** Exact (analytic) return-to-player of every paytable, so a broken table can never ship again. */
export function allPaytableRtps() {
  const out: Record<string, number> = {};
  for (const risk of ['low', 'medium', 'high'] as PlinkoRisk[]) {
    for (let rows = 8; rows <= 16; rows++) {
      const m = getPlinkoMultipliers(rows as PlinkoRows, risk);
      out[`plinko ${risk} ${rows}`] = m.reduce((s, x, k) => s + x * nCr(rows, k) / 2 ** rows, 0);
    }
  }
  for (const risk of ['low', 'medium', 'high'] as WheelRisk[]) {
    for (const seg of [10, 20, 30, 40, 50] as WheelSegments[]) {
      const w = getWheelSegments(seg, risk);
      out[`wheel ${risk} ${seg}`] = w.reduce((a, b) => a + b, 0) / w.length;
    }
  }
  for (const risk of ['classic', 'low', 'medium', 'high'] as KenoRisk[]) {
    for (let picks = 1; picks <= 10; picks++) {
      const table = getKenoPaytable(risk, picks);
      let ev = 0;
      for (let h = 0; h <= picks; h++) ev += (table[h] ?? 0) * (nCr(picks, h) * nCr(40 - picks, 10 - h)) / nCr(40, 10);
      out[`keno ${risk} ${picks}`] = ev;
    }
  }
  // Diamonds: 5 gems, 7 colours, uniform.
  const counts = new Map<string, number>();
  const rec = (arr: number[]) => {
    if (arr.length === 5) {
      const c = new Map<number, number>(); arr.forEach((g) => c.set(g, (c.get(g) ?? 0) + 1));
      const g = [...c.values()].sort((a, b) => b - a);
      const name = g[0] === 5 ? '5 of a Kind' : g[0] === 4 ? '4 of a Kind' : g[0] === 3 && g[1] === 2 ? 'Full House' : g[0] === 3 ? '3 of a Kind' : g[0] === 2 && g[1] === 2 ? 'Two Pair' : g[0] === 2 ? 'One Pair' : 'No Match';
      counts.set(name, (counts.get(name) ?? 0) + 1);
      return;
    }
    for (let i = 0; i < 7; i++) rec([...arr, i]);
  };
  rec([]);
  out['diamonds'] = DIAMONDS_PAYTABLE.reduce((s, row) => s + row.multiplier * (counts.get(row.name) ?? 0) / 7 ** 5, 0);
  for (const [d, t] of Object.entries(CASES_TABLES)) out[`cases ${d}`] = t.reduce((s, i) => s + i.multiplier * i.weight / 10000, 0);
  return out;
}

describe('paytables', () => {
  it('every paytable returns between 96% and 100% to the player', () => {
    const bad = Object.entries(allPaytableRtps()).filter(([, v]) => v < 0.96 || v > 1.0);
    expect(bad.map(([k, v]) => `${k}: ${(v * 100).toFixed(2)}%`)).toEqual([]);
  });
});
