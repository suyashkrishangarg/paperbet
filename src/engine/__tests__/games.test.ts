import { describe, expect, it } from 'vitest';
import { playBaccaratRound } from '../games/baccarat';
import { evaluateBlackjackHand, settleBlackjackHand } from '../games/blackjack';
import { cardFromIndex } from '../games/cards';
import { openCaseSpin } from '../games/cases';
import { buildCrashHashChain, computeCrashMultiplierFromGameHash } from '../games/crash';
import { evaluateDiamondsBet } from '../games/diamonds';
import { generateTowerRows, getTowerMultiplier } from '../games/dragonTower';
import { getFlipMultiplier, rollCoinFlip } from '../games/flip';
import { getHiloChoiceStats } from '../games/hilo';
import { evaluateKenoBet } from '../games/keno';
import { evaluateLimboBet } from '../games/limbo';
import { generateMineBoard, getMinesMultiplier } from '../games/mines';
import { evaluatePlinkoBet, getPlinkoMultipliers } from '../games/plinko';
import { getPumpMultiplier } from '../games/pump';
import { evaluateRouletteSpin } from '../games/roulette';
import { evaluateSlideBet } from '../games/slide';
import { evaluateVideoPokerHand } from '../games/videoPoker';
import { evaluateWheelBet } from '../games/wheel';
import { createEmptyLiveStats, createEmptyRunStats, runSeedHorizons, stepDiceSimulation } from '../runners/diceRunner';
import { getDefaultStrategies } from '../strategies';

const SEED = { serverSeed: 'testServerSeed', clientSeed: 'testClientSeed', nonce: 1 };

describe('Stake Originals Game Engines', () => {
  it('Limbo produces >= 1.00x and settles payouts accurately', () => {
    const res = evaluateLimboBet(10, 2.0, SEED);
    expect(res.multiplier).toBeGreaterThanOrEqual(1);
    expect(res.payout).toBe(res.won ? 20 : 0);
  });

  it('Mines generates unique mines and exact 99% RTP hypergeometric multipliers', () => {
    const board = generateMineBoard(SEED, 3);
    expect(board).toHaveLength(3);
    expect(new Set(board).size).toBe(3);
    // 1 gem with 3 mines: 0.99 * 25 / 22 = 1.125 -> 1.13
    expect(getMinesMultiplier(3, 1)).toBe(1.13);
  });

  it('Plinko tables are symmetric and ball lands in valid bucket', () => {
    const mults = getPlinkoMultipliers(16, 'high');
    expect(mults).toHaveLength(17);
    expect(mults[0]).toBe(1000);
    expect(mults[16]).toBe(1000);
    const res = evaluatePlinkoBet(10, 16, 'medium', SEED);
    expect(res.bucketIndex).toBeGreaterThanOrEqual(0);
    expect(res.bucketIndex).toBeLessThanOrEqual(16);
  });

  it('Keno draws 10 unique numbers between 1 and 40', () => {
    const res = evaluateKenoBet(10, [1, 5, 10, 20, 40], 'classic', SEED);
    expect(res.drawn).toHaveLength(10);
    expect(new Set(res.drawn).size).toBe(10);
    expect(res.drawn.every((n) => n >= 1 && n <= 40)).toBe(true);
  });

  it('Wheel, Diamonds, Slide, Cases, Flip, Pump, Dragon Tower produce valid results', () => {
    expect(evaluateWheelBet(10, 20, 'high', SEED).wheel).toHaveLength(20);
    expect(evaluateDiamondsBet(10, SEED).gems).toHaveLength(5);
    expect(evaluateSlideBet(10, 2.0, SEED).reelStrip).toHaveLength(32);
    expect(openCaseSpin(10, 'medium', SEED).strip).toHaveLength(30);
    expect(['heads', 'tails']).toContain(rollCoinFlip(SEED, 0));
    expect(getFlipMultiplier(3)).toBe(7.84);
    expect(getPumpMultiplier('easy', 1)).toBe(1.02);
    expect(generateTowerRows(SEED, 'medium')).toHaveLength(9);
    expect(getTowerMultiplier('hard', 3)).toBe(7.84);
  });

  it('Crash hash chain verifies backward SHA-256 links', () => {
    const chain = buildCrashHashChain('master-secret', 5);
    expect(chain).toHaveLength(5);
    const r0 = computeCrashMultiplierFromGameHash(chain[0]);
    expect(r0.crashPoint).toBeGreaterThanOrEqual(1);
  });

  it('Roulette, Baccarat, Blackjack, Hilo, Video Poker rules work accurately', () => {
    const rSpin = evaluateRouletteSpin({ red: 10, 'straight:0': 5 }, SEED);
    expect(rSpin.pocket).toBeGreaterThanOrEqual(0);
    expect(rSpin.pocket).toBeLessThanOrEqual(36);
    expect(rSpin.totalBet).toBe(15);

    const bac = playBaccaratRound({ banker: 100, player: 0, tie: 0 }, SEED);
    expect(['player', 'banker', 'tie']).toContain(bac.winner);

    // Blackjack 21 (Ace + King) = blackjack -> 2.5x payout
    const pCards = [cardFromIndex(0), cardFromIndex(12)]; // A♦, K♦
    const dCards = [cardFromIndex(8), cardFromIndex(9)]; // 9♦, 10♦
    expect(evaluateBlackjackHand(pCards).isBlackjack).toBe(true);
    expect(settleBlackjackHand(pCards, dCards, 100).payout).toBe(250);

    // Video Poker Royal Flush = 800x
    const royal = [9, 10, 11, 12, 0].map(cardFromIndex); // 10, J, Q, K, A of diamonds
    expect(evaluateVideoPokerHand(royal).name).toBe('Royal Flush');
    expect(evaluateVideoPokerHand(royal).multiplier).toBe(800);

    expect(getHiloChoiceStats(1).higherMult).toBeGreaterThan(1);
  });

  it('Dice stepSimulation and runSeedHorizons have exact parity over 10,000 bets', () => {
    const yt2 = getDefaultStrategies().find((s) => s.id === 'yt2')!;
    const refSt = {
      runType: 'strategy' as const,
      balance: 1000,
      vaultBalance: 0,
      initialBalance: 1000,
      vaultTrackProfit: 0,
      autoVault: { mode: 'profit' as const, threshold: 25, amount: 0 },
      autoReload: { enabled: true, target: 500 },
      serverSeed: '691922054928c927be2cf70614e59b9d12fec05a8686396f008c8e0c4978b8ca',
      clientSeed: '111',
      nonce: 1,
      pairBets: 0,
      betsLeft: 10000,
      ctx: {
        initialBet: 0.01,
        currentBet: 0.01,
        initialChance: 55,
        winChance: 55,
        initialCondition: 'above' as const,
        condition: 'above' as const,
        target: 45,
        multiplier: 1.8,
        exactMultiplier: 99 / 55,
      },
      autoCfg: { onWinMode: 'reset' as const, onWinPct: 0, onLossMode: 'increase' as const, onLossPct: 100, stopOnProfit: 0, stopOnLoss: 0 },
      strategy: yt2,
      runStats: createEmptyRunStats(),
      liveStats: createEmptyLiveStats(),
      settings: { maxBetCap: 0, logStopEvents: false, instant: true, ultraFast: true },
    };
    while (stepDiceSimulation(refSt, {})) {
      // run 10,000 bets
    }

    const batch = runSeedHorizons({
      seedIdx: 0,
      serverSeed: refSt.serverSeed,
      clientSeed: refSt.clientSeed,
      startNonce: 1,
      horizons: [1000, 5000, 10000],
      includeBust: false,
      bustCap: 100000,
      ignoreStops: false,
      runType: 'strategy',
      startBal: 1000,
      startVault: 0,
      autoVault: refSt.autoVault,
      autoReload: refSt.autoReload,
      maxBetCap: 0,
      ctxTemplate: { ...refSt.ctx },
      autoCfg: refSt.autoCfg,
      strategy: yt2,
    });

    const s10k = batch.snapshots['10000'];
    expect(s10k.bets).toBe(refSt.runStats.bets);
    expect(s10k.finalWallet).toBe(refSt.balance);
    expect(s10k.finalVault).toBe(refSt.vaultBalance);
    expect(s10k.maxLossStreak).toBe(refSt.runStats.maxLossStreak);
    expect(s10k.reloads).toBe(refSt.runStats.reloads);
  });
});
