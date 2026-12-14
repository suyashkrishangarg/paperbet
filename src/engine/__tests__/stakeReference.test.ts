/**
 * Step 2 — Stake parity without live bet data.
 *
 * 1. An independent reference of Stake's published provably-fair algorithm, built on Node's own
 *    crypto (not our hand-written SHA-256), checked against the engine for many seeds.
 * 2. Fixed-seed snapshots of every game's outcome, so the maths can never change by accident.
 *    If a snapshot changes, the outcome a given seed produces has changed: that must be deliberate.
 */
// @ts-ignore -- Node built-in (Vitest runs in Node); the app has no @types/node
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { GAME_ADAPTERS, resolveRound } from '../adapters';
import { rollStakeDice } from '../games/dice';
import { rollDiamonds } from '../games/diamonds';
import { rollCoinFlip } from '../games/flip';
import { rollKenoDraw } from '../games/keno';
import { rollLimbo } from '../games/limbo';
import { generateMineBoard } from '../games/mines';
import { rollPlinko } from '../games/plinko';
import { rollRoulette } from '../games/roulette';
import { rollWheel } from '../games/wheel';
import { dealVideoPokerDeck10 } from '../games/videoPoker';
import { generateFloats, hmacSha256Hex, sha256Hex } from '../provablyFair';
import type { GameId } from '../types';

/* ── Reference: Stake's published RNG (byteGenerator → 4 bytes per float) ── */
function* refBytes(serverSeed: string, clientSeed: string, nonce: number, cursor: number) {
  let round = Math.floor(cursor / 32);
  let pos = cursor % 32;
  for (;;) {
    const buf = createHmac('sha256', serverSeed).update(`${clientSeed}:${nonce}:${round}`).digest();
    for (; pos < 32; pos++) yield buf[pos];
    pos = 0;
    round++;
  }
}
function refFloats(s: string, c: string, n: number, count: number, cursor = 0): number[] {
  const g = refBytes(s, c, n, cursor);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const b = [0, 0, 0, 0].map(() => g.next().value as number);
    out.push(b.reduce((acc, v, j) => acc + v / 256 ** (j + 1), 0));
  }
  return out;
}
/** Stake's Fisher–Yates selection (Keno, Mines, Video Poker, Pump, Dragon Tower). */
function refShuffle(floats: number[], pool: number): number[] {
  const left = Array.from({ length: pool }, (_, i) => i);
  return floats.map((f) => left.splice(Math.floor(f * left.length), 1)[0]);
}

const SEEDS = Array.from({ length: 40 }, (_, i) => ({
  serverSeed: createHmac('sha256', 'paperbet-ref').update(`s${i}`).digest('hex'),
  clientSeed: i % 3 === 0 ? 'PaperBet' : `client-${i}`,
  nonce: i * 7 + 1,
}));

describe('Stake reference: RNG core', () => {
  it('HMAC-SHA256 and SHA-256 match Node crypto', () => {
    for (const s of SEEDS.slice(0, 10)) {
      expect(hmacSha256Hex(s.serverSeed, `${s.clientSeed}:${s.nonce}:0`)).toBe(
        createHmac('sha256', s.serverSeed).update(`${s.clientSeed}:${s.nonce}:0`).digest('hex'),
      );
    }
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('floats match across round boundaries (cursor > 32 bytes)', () => {
    for (const s of SEEDS) {
      expect(generateFloats({ ...s, count: 24 })).toEqual(refFloats(s.serverSeed, s.clientSeed, s.nonce, 24));
      expect(generateFloats({ ...s, cursor: 36, count: 5 })).toEqual(refFloats(s.serverSeed, s.clientSeed, s.nonce, 5, 36));
    }
  });
});

describe('Stake reference: per-game result mapping', () => {
  for (const s of SEEDS) {
    const f = (count: number) => refFloats(s.serverSeed, s.clientSeed, s.nonce, count);
    const tag = `${s.clientSeed}:${s.nonce}`;
    it(`seed ${tag}`, () => {
      // Dice: floor(float × 10001) / 100
      expect(rollStakeDice(s).rollInt).toBe(Math.floor(f(1)[0] * 10001));
      // Limbo: floor(0.99 / float × 100) / 100, at least 1.00×
      expect(rollLimbo(s).multiplier).toBe(Math.min(1e6, Math.max(1, Math.floor((0.99 / f(1)[0]) * 100) / 100)));
      // Roulette: floor(float × 37)
      expect(rollRoulette(s).pocket).toBe(Math.floor(f(1)[0] * 37));
      // Wheel: floor(float × segments)
      for (const seg of [10, 20, 30, 40, 50] as const) expect(rollWheel(s, seg, 'low').segmentIndex).toBe(Math.floor(f(1)[0] * seg));
      // Plinko: one float per row, floor(float × 2) → 0 left / 1 right
      expect(rollPlinko(s, 16, 'high').directions).toEqual(f(16).map((x) => Math.floor(x * 2)));
      // Diamonds: floor(float × 7) for 5 gems
      expect(rollDiamonds(s).gemIds).toEqual(f(5).map((x) => Math.floor(x * 7)));
      // Flip: floor(float × 2), one float per flip (cursor = flip index × 4 bytes)
      expect(rollCoinFlip(s, 0)).toBe(Math.floor(f(1)[0] * 2) === 0 ? 'heads' : 'tails');
      // Keno: 10 of 40 by Fisher–Yates
      expect(rollKenoDraw(s)).toEqual(refShuffle(f(10), 40).map((x) => x + 1));
      // Mines: first N positions of the Fisher–Yates shuffle of 25 tiles
      expect(generateMineBoard(s, 5)).toEqual(refShuffle(f(5), 25));
      // Video Poker: first 10 cards of a shuffled 52-card deck
      expect(dealVideoPokerDeck10(s).map((c) => c.index)).toEqual(refShuffle(f(10), 52));
    });
  }
});

describe('Fixed-seed snapshots (maths lock)', () => {
  const ids = Object.keys(GAME_ADAPTERS) as GameId[];
  for (const id of ids) {
    it(id, () => {
      const rows = SEEDS.slice(0, 25).map((s) => {
        const r = resolveRound(id, undefined, s);
        return `${s.nonce}\t${r.payoutMult}\t${r.won ? 'W' : 'L'}\t${r.outcome}`;
      });
      expect(rows.join('\n')).toMatchSnapshot();
    });
  }
});
