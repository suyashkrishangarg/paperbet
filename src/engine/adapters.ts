/**
 * Game adapters: one pure "resolve a single bet" function per game, so Auto, Strategy and the
 * Backtest Lab can run every game with the same engine.
 *
 * resolve() never touches balances: it returns the payout multiplier for a 1-unit bet.
 * Decision games (Mines, Hilo, Blackjack, ...) are played by a fixed, documented policy,
 * the same way Stake's own autobet plays them (pre-picked tiles, fixed pumps, etc).
 */
import { hmacSha256Hex, type StakeRngInput } from './provablyFair';
import { roundHalfUp } from './math';
import type { GameId } from './types';
import { evaluateDiceWin, rollStakeDice } from './games/dice';
import { rollLimbo } from './games/limbo';
import { computeCrashMultiplierFromGameHash, DEFAULT_CRASH_SALT } from './games/crash';
import { rollSlide } from './games/slide';
import { generateMineBoard, getMinesMultiplier, MINES_GRID_SIZE } from './games/mines';
import { getPlinkoMultipliers, rollPlinko, type PlinkoRisk, type PlinkoRows } from './games/plinko';
import { evaluateKenoBet, type KenoRisk } from './games/keno';
import { rollWheel, type WheelRisk, type WheelSegments } from './games/wheel';
import { rollDiamonds } from './games/diamonds';
import { generateTowerRows, getTowerMultiplier, TOWER_CONFIG, TOWER_LEVELS, type TowerDifficulty } from './games/dragonTower';
import { generatePumpPopSet, getPumpMultiplier, PUMP_CONFIG, PUMP_POOL_SIZE, type PumpDifficulty } from './games/pump';
import { getFlipMultiplier, rollCoinFlip, type CoinSide } from './games/flip';
import { drawHiloCard, evaluateHiloStep, getHiloChoiceStats } from './games/hilo';
import { drawBlackjackCards, evaluateBlackjackHand, settleBlackjackHand } from './games/blackjack';
import { dealVideoPokerDeck10, evaluateVideoPokerHand } from './games/videoPoker';
import { evaluateRouletteSpin, type RouletteBetMap } from './games/roulette';
import { playBaccaratRound, type BaccaratWinner } from './games/baccarat';
import { CASES_TABLES, openCaseSpin, type CasesDifficulty } from './games/cases';
import type { PlayingCard } from './games/cards';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type GameParams = Record<string, any>;

export interface RoundResult {
  /** Payout multiplier on the stake (0 = lost everything, 1 = push, 2 = doubled). */
  payoutMult: number;
  /** Counts as a win for streaks / strategies. */
  won: boolean;
  /** Short outcome text for the bet log and history pills. */
  outcome: string;
  /** Number plotted / shown big on the board. */
  value: number;
  /** Game-specific data used to animate the board. */
  detail?: any;
}

export interface NumericParam {
  key: string;
  label: string;
  min: number;
  max: number;
  step?: number;
}

export interface GameAdapter {
  id: GameId;
  defaultParams: GameParams;
  resolve(params: GameParams, rng: StakeRngInput): RoundResult;
  /** Human label of the current setup, e.g. "Over 50.50" or "3 mines · 5 tiles". */
  describe(params: GameParams): string;
  /** Win probability (0-100) the "win chance" strategy actions work on, if the game has one knob. */
  chance?: { get(p: GameParams): number; set(p: GameParams, chancePct: number): GameParams };
  /** "Switch side" action (Over/Under, Heads/Tails, Player/Banker, Red/Black). */
  switchSide?: { label: string; apply(p: GameParams): GameParams };
  /** Numeric settings a strategy can change with the "Set game setting" action. */
  numericParams?: NumericParam[];
  /** True when one bet always stakes exactly the bet amount (all games do; documented for clarity). */
}

const rng0 = (r: StakeRngInput): StakeRngInput => ({ serverSeed: r.serverSeed, clientSeed: r.clientSeed, nonce: r.nonce });
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const multFromChance = (chancePct: number) => roundHalfUp(99 / clamp(chancePct, 0.0099, 98), 2);
const chanceFromMult = (m: number) => 99 / Math.max(1.01, m);

/* ───────────── Target-multiplier games ───────────── */

const dice: GameAdapter = {
  id: 'dice',
  defaultParams: { target: 50.5, condition: 'above' },
  resolve(p, r) {
    const { rollInt, roll } = rollStakeDice(rng0(r));
    const target = Number(p.target);
    const won = evaluateDiceWin(rollInt, target, p.condition);
    const chance = p.condition === 'above' ? 100 - target : target;
    return { payoutMult: won ? 99 / chance : 0, won, outcome: roll.toFixed(2), value: roll };
  },
  describe: (p) => `${p.condition === 'above' ? 'Over' : 'Under'} ${Number(p.target).toFixed(2)}`,
  chance: {
    get: (p) => (p.condition === 'above' ? 100 - p.target : p.target),
    set: (p, c) => {
      const ch = clamp(roundHalfUp(c, 2), 0.01, 98);
      return { ...p, target: p.condition === 'above' ? roundHalfUp(100 - ch, 2) : ch };
    },
  },
  switchSide: {
    label: 'Switch Over / Under',
    apply: (p) => ({ ...p, condition: p.condition === 'above' ? 'below' : 'above', target: roundHalfUp(100 - p.target, 2) }),
  },
};

const targetGame = (id: GameId, roll: (r: StakeRngInput) => number, word: string): GameAdapter => ({
  id,
  defaultParams: { target: 2 },
  resolve(p, r) {
    const target = clamp(roundHalfUp(Number(p.target) || 2, 2), 1.01, 1_000_000);
    const point = roll(r);
    const won = point >= target;
    return { payoutMult: won ? target : 0, won, outcome: `${point.toFixed(2)}×`, value: point, detail: { point, target } };
  },
  describe: (p) => `${word} ${Number(p.target).toFixed(2)}×`,
  chance: {
    get: (p) => chanceFromMult(p.target),
    set: (p, c) => ({ ...p, target: multFromChance(c) }),
  },
  numericParams: [{ key: 'target', label: word === 'Cashout' ? 'Auto cashout (×)' : 'Target multiplier (×)', min: 1.01, max: 1_000_000, step: 0.01 }],
});

/** Crash point for a single-player round derived from the player's seed pair (see README). */
export function crashPointFromSeeds(r: StakeRngInput): number {
  const gameHash = hmacSha256Hex(r.serverSeed, `${r.clientSeed}:${r.nonce}`);
  return computeCrashMultiplierFromGameHash(gameHash, DEFAULT_CRASH_SALT).crashPoint;
}

const limbo = targetGame('limbo', (r) => rollLimbo(rng0(r)).multiplier, 'Target');
const slide = targetGame('slide', (r) => rollSlide(rng0(r)).multiplier, 'Target');
const crash = { ...targetGame('crash', crashPointFromSeeds, 'Cashout'), id: 'crash' as GameId };

/* ───────────── Instant games ───────────── */

const plinko: GameAdapter = {
  id: 'plinko',
  defaultParams: { risk: 'medium', rows: 16 },
  resolve(p, r) {
    const res = rollPlinko(rng0(r), p.rows as PlinkoRows, p.risk as PlinkoRisk);
    return { payoutMult: res.multiplier, won: res.multiplier >= 1, outcome: `${res.multiplier}×`, value: res.multiplier, detail: res };
  },
  describe: (p) => `${cap(p.risk)} · ${p.rows} rows`,
  numericParams: [{ key: 'rows', label: 'Rows', min: 8, max: 16, step: 1 }],
};

const keno: GameAdapter = {
  id: 'keno',
  defaultParams: { risk: 'classic', picks: [3, 8, 14, 19, 22, 27, 31, 36, 38, 40] },
  resolve(p, r) {
    const res = evaluateKenoBet(1, p.picks ?? [], p.risk as KenoRisk, rng0(r));
    return { payoutMult: res.multiplier, won: res.multiplier >= 1, outcome: `${res.hits.length} hits · ${res.multiplier}×`, value: res.multiplier, detail: res };
  },
  describe: (p) => `${cap(p.risk)} · ${(p.picks ?? []).length} picks`,
};

const wheel: GameAdapter = {
  id: 'wheel',
  defaultParams: { risk: 'medium', segments: 30 },
  resolve(p, r) {
    const res = rollWheel(rng0(r), Number(p.segments) as WheelSegments, p.risk as WheelRisk);
    return { payoutMult: res.multiplier, won: res.multiplier >= 1, outcome: `${res.multiplier}×`, value: res.multiplier, detail: res };
  },
  describe: (p) => `${cap(p.risk)} · ${p.segments} segments`,
};

const diamonds: GameAdapter = {
  id: 'diamonds',
  defaultParams: {},
  resolve(_p, r) {
    const res = rollDiamonds(rng0(r));
    return { payoutMult: res.multiplier, won: res.multiplier >= 1, outcome: `${res.handName} ${res.multiplier}×`, value: res.multiplier, detail: res };
  },
  describe: () => '5 gems',
};

const cases: GameAdapter = {
  id: 'cases',
  defaultParams: { difficulty: 'medium' },
  resolve(p, r) {
    const res = openCaseSpin(1, (p.difficulty ?? 'medium') as CasesDifficulty, rng0(r));
    const m = res.wonItem.multiplier;
    return { payoutMult: m, won: m >= 1, outcome: `${res.wonItem.label} ${m}×`, value: m, detail: res };
  },
  describe: (p) => cap(p.difficulty),
};

const roulette: GameAdapter = {
  id: 'roulette',
  defaultParams: { bets: { red: 1 } },
  resolve(p, r) {
    const weights = (p.bets ?? { red: 1 }) as RouletteBetMap;
    const total = Object.values(weights).reduce<number>((s, v) => s + Math.max(0, v ?? 0), 0) || 1;
    const norm: RouletteBetMap = {};
    for (const [k, v] of Object.entries(weights)) norm[k as keyof RouletteBetMap] = Math.max(0, v ?? 0) / total;
    const res = evaluateRouletteSpin(norm, rng0(r));
    const m = res.payout;
    return { payoutMult: m, won: m > 1 - 1e-9, outcome: `${res.pocket} ${res.color}`, value: res.pocket, detail: res };
  },
  describe: (p) => Object.keys(p.bets ?? {}).map(rouletteLabel).join(' + ') || 'No bets',
  switchSide: {
    label: 'Switch Red/Black, Odd/Even, Low/High',
    apply: (p) => {
      const swap: Record<string, string> = { red: 'black', black: 'red', odd: 'even', even: 'odd', low: 'high', high: 'low' };
      const next: RouletteBetMap = {};
      for (const [k, v] of Object.entries(p.bets ?? {})) next[(swap[k] ?? k) as keyof RouletteBetMap] = v as number;
      return { ...p, bets: next };
    },
  },
};

const baccarat: GameAdapter = {
  id: 'baccarat',
  defaultParams: { side: 'banker' },
  resolve(p, r) {
    const side = (p.side ?? 'banker') as BaccaratWinner;
    const res = playBaccaratRound({ player: side === 'player' ? 1 : 0, banker: side === 'banker' ? 1 : 0, tie: side === 'tie' ? 1 : 0 }, rng0(r));
    const m = res.payout;
    return { payoutMult: m, won: m >= 1, outcome: `${cap(res.winner)} ${res.playerScore}-${res.bankerScore}`, value: m, detail: res };
  },
  describe: (p) => `Bet on ${cap(p.side)}`,
  switchSide: { label: 'Switch Player / Banker', apply: (p) => ({ ...p, side: p.side === 'player' ? 'banker' : 'player' }) },
};

/* ───────────── Pre-picked (Stake autobet style) ───────────── */

const mines: GameAdapter = {
  id: 'mines',
  defaultParams: { mines: 3, tiles: [6, 7, 8] },
  resolve(p, r) {
    const m = clamp(Math.floor(p.mines) || 3, 1, 24);
    const tiles: number[] = Array.from(new Set<number>((p.tiles ?? []).filter((t: number) => t >= 0 && t < MINES_GRID_SIZE))).slice(0, 25 - m);
    const board = generateMineBoard(rng0(r), m);
    const mineSet = new Set(board);
    const hit = tiles.find((t) => mineSet.has(t));
    const won = tiles.length > 0 && hit === undefined;
    const mult = won ? getMinesMultiplier(m, tiles.length) : 0;
    return { payoutMult: mult, won, outcome: won ? `${tiles.length} gems ${mult}×` : 'Mine', value: mult, detail: { mines: board, tiles, hit } };
  },
  describe: (p) => `${p.mines} mines · ${(p.tiles ?? []).length} tiles`,
  numericParams: [{ key: 'mines', label: 'Mines', min: 1, max: 24, step: 1 }],
};

const dragonTower: GameAdapter = {
  id: 'dragonTower',
  defaultParams: { difficulty: 'easy', levels: 3, column: 0 },
  resolve(p, r) {
    const diff = (p.difficulty ?? 'easy') as TowerDifficulty;
    const cfg = TOWER_CONFIG[diff];
    const levels = clamp(Math.floor(p.levels) || 1, 1, TOWER_LEVELS);
    const rows = generateTowerRows(rng0(r), diff);
    const picks: number[] = Array.isArray(p.picks) && p.picks.length ? p.picks : new Array(levels).fill(clamp(p.column ?? 0, 0, cfg.cols - 1));
    let cleared = 0;
    for (let lvl = 0; lvl < levels; lvl++) {
      if (!rows[lvl].includes(picks[lvl] ?? 0)) break;
      cleared++;
    }
    const won = cleared === levels;
    const mult = won ? getTowerMultiplier(diff, levels) : 0;
    return { payoutMult: mult, won, outcome: won ? `Lvl ${levels} ${mult}×` : `Fell @ ${cleared + 1}`, value: mult, detail: { rows, picks, cleared } };
  },
  describe: (p) => `${cap(p.difficulty)} · climb ${p.levels}`,
  numericParams: [{ key: 'levels', label: 'Levels to climb', min: 1, max: TOWER_LEVELS, step: 1 }],
};

const pump: GameAdapter = {
  id: 'pump',
  defaultParams: { difficulty: 'easy', pumps: 5 },
  resolve(p, r) {
    const diff = (p.difficulty ?? 'easy') as PumpDifficulty;
    const n = clamp(Math.floor(p.pumps) || 1, 1, PUMP_POOL_SIZE - PUMP_CONFIG[diff].pops);
    const pops = generatePumpPopSet(rng0(r), diff);
    let safe = 0;
    while (safe < n && !pops.has(safe)) safe++;
    const won = safe === n;
    const mult = won ? getPumpMultiplier(diff, n) : 0;
    return { payoutMult: mult, won, outcome: won ? `${n} pumps ${mult}×` : `Pop @ ${safe + 1}`, value: mult, detail: { safe, target: n } };
  },
  describe: (p) => `${cap(p.difficulty)} · ${p.pumps} pumps`,
  numericParams: [{ key: 'pumps', label: 'Pumps', min: 1, max: 24, step: 1 }],
};

const flip: GameAdapter = {
  id: 'flip',
  defaultParams: { side: 'heads', flips: 1 },
  resolve(p, r) {
    const n = clamp(Math.floor(p.flips) || 1, 1, 20);
    const outcomes: CoinSide[] = [];
    let won = true;
    for (let i = 0; i < n; i++) {
      const side = rollCoinFlip(rng0(r), i);
      outcomes.push(side);
      if (side !== p.side) { won = false; break; }
    }
    const mult = won ? getFlipMultiplier(n) : 0;
    return { payoutMult: mult, won, outcome: won ? `${n}× ${p.side} ${mult}×` : `${outcomes.length - 1} streak`, value: mult, detail: { outcomes } };
  },
  describe: (p) => `${cap(p.side)} × ${p.flips}`,
  switchSide: { label: 'Switch Heads / Tails', apply: (p) => ({ ...p, side: p.side === 'heads' ? 'tails' : 'heads' }) },
  numericParams: [{ key: 'flips', label: 'Flips in a row', min: 1, max: 20, step: 1 }],
};

/* ───────────── Policy-played card games ───────────── */

/** Hilo autoplay: always takes the likelier side, cashes out once the target multiplier is reached. */
const hilo: GameAdapter = {
  id: 'hilo',
  defaultParams: { cashoutAt: 2 },
  resolve(p, r) {
    const target = Math.max(1.01, Number(p.cashoutAt) || 2);
    const base = rng0(r);
    let card = drawHiloCard(base, 0);
    let cursor = 1;
    let mult = 1;
    const cards: PlayingCard[] = [card];
    while (mult < target && cursor < 60) {
      const stats = getHiloChoiceStats(card.rankValue);
      const dir: 'higher' | 'lower' = stats.higherProb >= stats.lowerProb ? 'higher' : 'lower';
      const next = drawHiloCard(base, cursor++);
      cards.push(next);
      const step = evaluateHiloStep(card.rankValue, next.rankValue, dir);
      if (!step.won) return { payoutMult: 0, won: false, outcome: `Lost @ ${cards.length - 1}`, value: 0, detail: { cards } };
      mult = roundHalfUp(mult * step.stepMultiplier, 4);
      card = next;
    }
    return { payoutMult: mult, won: true, outcome: `${mult.toFixed(2)}×`, value: mult, detail: { cards } };
  },
  describe: (p) => `Cash out at ${Number(p.cashoutAt).toFixed(2)}×`,
  chance: { get: (p) => chanceFromMult(p.cashoutAt), set: (p, c) => ({ ...p, cashoutAt: multFromChance(c) }) },
  numericParams: [{ key: 'cashoutAt', label: 'Cash out at (×)', min: 1.01, max: 1000, step: 0.01 }],
};

/** Blackjack autoplay: standard basic strategy (no split, no insurance), dealer stands on 17. */
export function basicStrategyAction(player: PlayingCard[], dealerUp: PlayingCard): 'hit' | 'stand' | 'double' {
  const { total, isSoft } = evaluateBlackjackHand(player);
  const up = dealerUp.rankValue === 1 ? 11 : Math.min(10, dealerUp.rankValue);
  const canDouble = player.length === 2;
  if (isSoft) {
    if (total >= 19) return 'stand';
    if (total === 18) {
      if (up >= 3 && up <= 6) return canDouble ? 'double' : 'stand';
      return up <= 8 ? 'stand' : 'hit';
    }
    const dblFrom: Record<number, number> = { 17: 3, 16: 4, 15: 4, 14: 5, 13: 5 };
    if (canDouble && dblFrom[total] && up >= dblFrom[total] && up <= 6) return 'double';
    return 'hit';
  }
  if (total >= 17) return 'stand';
  if (total >= 13) return up <= 6 ? 'stand' : 'hit';
  if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
  if (total === 11) return canDouble ? 'double' : 'hit';
  if (total === 10) return canDouble && up <= 9 ? 'double' : 'hit';
  if (total === 9) return canDouble && up >= 3 && up <= 6 ? 'double' : 'hit';
  return 'hit';
}

const blackjack: GameAdapter = {
  id: 'blackjack',
  defaultParams: { policy: 'basic' },
  resolve(_p, r) {
    const base = rng0(r);
    const first = drawBlackjackCards(base, 0, 4);
    const player = [first[0], first[2]];
    const dealer = [first[1], first[3]];
    let cursor = 4;
    let stake = 1;
    const pe = evaluateBlackjackHand(player);
    const de = evaluateBlackjackHand(dealer);
    if (!pe.isBlackjack && !de.isBlackjack) {
      for (;;) {
        const act = basicStrategyAction(player, dealer[0]);
        if (act === 'stand') break;
        player.push(drawBlackjackCards(base, cursor++, 1)[0]);
        if (act === 'double') { stake = 2; break; }
        if (evaluateBlackjackHand(player).total >= 21) break;
      }
      if (!evaluateBlackjackHand(player).isBust) {
        while (evaluateBlackjackHand(dealer).total < 17) dealer.push(drawBlackjackCards(base, cursor++, 1)[0]);
      }
    }
    const s = settleBlackjackHand(player, dealer, 1);
    const m = s.multiplier * stake;
    return {
      payoutMult: m,
      won: s.outcome !== 'loss',
      outcome: `${cap(s.outcome)}${stake === 2 ? ' (dbl)' : ''}`,
      value: m,
      detail: { player, dealer, outcome: s.outcome, doubled: stake === 2 },
    };
  },
  describe: () => 'Basic strategy',
};

/** Video poker autoplay: simplified Jacks-or-Better hold strategy. */
export function videoPokerHolds(hand: PlayingCard[]): boolean[] {
  const v = hand.map((c) => (c.rankValue === 1 ? 14 : c.rankValue));
  const made = evaluateVideoPokerHand(hand);
  const byRank = new Map<number, number[]>();
  v.forEach((rv, i) => byRank.set(rv, [...(byRank.get(rv) ?? []), i]));
  const hold = (idx: number[]) => hand.map((_, i) => idx.includes(i));
  if (['Royal Flush', 'Straight Flush', 'Four of a Kind', 'Full House', 'Flush', 'Straight'].includes(made.name)) return hand.map(() => true);
  const groups = [...byRank.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
  if (groups[0][1].length === 3) return hold(groups[0][1]);
  const pairs = groups.filter((g) => g[1].length === 2);
  if (pairs.length === 2) return hold([...pairs[0][1], ...pairs[1][1]]);
  const bySuit = new Map<string, number[]>();
  hand.forEach((c, i) => bySuit.set(c.suit, [...(bySuit.get(c.suit) ?? []), i]));
  const flush4 = [...bySuit.values()].find((idx) => idx.length === 4);
  if (pairs.length === 1 && pairs[0][0] >= 11) return hold(pairs[0][1]);
  if (flush4) return hold(flush4);
  if (pairs.length === 1) return hold(pairs[0][1]);
  const sorted = [...new Set(v)].sort((a, b) => a - b);
  for (let lo = 2; lo <= 10; lo++) {
    const run = [lo, lo + 1, lo + 2, lo + 3];
    if (run.every((x) => sorted.includes(x))) return hold(run.map((x) => v.indexOf(x)));
  }
  const highs = v.map((rv, i) => ({ rv, i })).filter((x) => x.rv >= 11).sort((a, b) => b.rv - a.rv).slice(0, 2);
  return hold(highs.map((h) => h.i));
}

const videoPoker: GameAdapter = {
  id: 'videoPoker',
  defaultParams: { policy: 'simple' },
  resolve(_p, r) {
    const deck = dealVideoPokerDeck10(rng0(r));
    const hand = deck.slice(0, 5);
    const held = videoPokerHolds(hand);
    let rep = 5;
    const final = hand.map((c, i) => (held[i] ? c : deck[rep++]));
    const res = evaluateVideoPokerHand(final);
    return { payoutMult: res.multiplier, won: res.multiplier >= 1, outcome: `${res.name} ${res.multiplier}×`, value: res.multiplier, detail: { hand, held, final, name: res.name } };
  },
  describe: () => 'Simple hold strategy',
};

/* ───────────── Registry ───────────── */

export const GAME_ADAPTERS: Record<GameId, GameAdapter> = {
  dice, limbo, crash, slide, mines, plinko, keno, wheel, diamonds, cases, roulette, baccarat,
  dragonTower, pump, flip, hilo, blackjack, videoPoker,
};

export const getAdapter = (id: GameId): GameAdapter => GAME_ADAPTERS[id];

export function resolveRound(id: GameId, params: GameParams | undefined, rng: StakeRngInput): RoundResult {
  const a = GAME_ADAPTERS[id];
  return a.resolve({ ...a.defaultParams, ...(params ?? {}) }, rng);
}

export function cap(s: unknown): string {
  const str = String(s ?? '');
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function rouletteLabel(k: string): string {
  if (k.startsWith('straight:')) return `#${k.split(':')[1]}`;
  const map: Record<string, string> = { dozen1: '1st 12', dozen2: '2nd 12', dozen3: '3rd 12', col1: 'Col 1', col2: 'Col 2', col3: 'Col 3', low: '1-18', high: '19-36' };
  return map[k] ?? cap(k);
}

export { CASES_TABLES, getPlinkoMultipliers };
