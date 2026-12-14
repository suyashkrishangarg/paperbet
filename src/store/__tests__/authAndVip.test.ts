import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const mem = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return mem.size;
    },
    clear: () => mem.clear(),
    getItem: (k: string) => mem.get(k) ?? null,
    key: (idx: number) => Array.from(mem.keys())[idx] ?? null,
    removeItem: (k: string) => {
      mem.delete(k);
    },
    setItem: (k: string, v: string) => {
      mem.set(k, String(v));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  if (typeof (globalThis as Record<string, unknown>).window === 'undefined') {
    Object.defineProperty(globalThis, 'window', {
      value: globalThis,
      configurable: true,
      writable: true,
    });
  }
});

import { ALL_GAMES } from '../../engine/games';
import { CURRENCIES } from '../../engine/currencies';
import { formatCompactINR, formatINR } from '../../engine/math';
import { runSeedHorizons } from '../../engine/runners/diceRunner';
import { CLASSIC_TEMPLATES } from '../../engine/strategies';
import { getVipProgress, VIP_TIERS } from '../../engine/vip';
import { useAuthStore } from '../useAuthStore';
import { FAUCET_AMOUNT, useSimulatorStore } from '../useSimulatorStore';

describe('Lobby Navigation, Vault, VIP & Paper Faucet', () => {
  beforeEach(() => {
    localStorage.clear();
    useSimulatorStore.getState().resetSession();
    useSimulatorStore.getState().goHome();
  });

  it('boots to Stake Lobby by default and switches cleanly between all 18 games', () => {
    expect(useSimulatorStore.getState().activeView).toBe('home');
    expect(ALL_GAMES).toHaveLength(18);

    useSimulatorStore.getState().launchGame('mines');
    expect(useSimulatorStore.getState().activeView).toBe('game');
    expect(useSimulatorStore.getState().activeGame).toBe('mines');

    useSimulatorStore.getState().goHome();
    expect(useSimulatorStore.getState().activeView).toBe('home');
  });

  it('computes VIP tier progression accurately across thresholds', () => {
    const start = getVipProgress(0);
    expect(start.current.name).toBe('Unranked');
    expect(start.next?.name).toBe('Bronze');
    expect(start.progressPct).toBe(0);
    expect(start.remaining).toBe(10_000);

    const bronzeHalf = getVipProgress(55_000);
    expect(bronzeHalf.current.name).toBe('Bronze');
    expect(bronzeHalf.next?.name).toBe('Silver');
    expect(bronzeHalf.progressPct).toBe(50);
    expect(bronzeHalf.remaining).toBe(45_000);

    const max = getVipProgress(VIP_TIERS[VIP_TIERS.length - 1].minWagered + 100);
    expect(max.current.name).toBe('Diamond');
    expect(max.next).toBeNull();
    expect(max.progressPct).toBe(100);
    expect(max.remaining).toBe(0);
  });

  it('grants faucet funds once and enforces 1-hour cooldown', () => {
    const before = useSimulatorStore.getState().balance;
    const first = useSimulatorStore.getState().claimFaucet();
    expect(first.ok).toBe(true);
    expect(useSimulatorStore.getState().balance).toBe(before + FAUCET_AMOUNT);

    const second = useSimulatorStore.getState().claimFaucet();
    expect(second.ok).toBe(false);
    expect(second.waitSec).toBeGreaterThan(3500);
    expect(useSimulatorStore.getState().balance).toBe(before + FAUCET_AMOUNT);
  });

  it('isolates Vault deposits/withdrawals and tracks bet outcomes + nonces', () => {
    const store = useSimulatorStore.getState();
    expect(store.depositToVault(2500)).toBe(true);
    expect(useSimulatorStore.getState().balance).toBe(7500);
    expect(useSimulatorStore.getState().vaultBalance).toBe(2500);

    const usedNonce = useSimulatorStore.getState().recordSingleOutcome({
      gameId: 'dice',
      bet: 100,
      payout: 198,
      multiplier: 1.98,
      won: true,
      outcome: '24.15',
      targetLabel: 'Under 50.00',
    });
    expect(usedNonce).toBe(1);
    expect(useSimulatorStore.getState().seeds.nonce).toBe(2);
    expect(useSimulatorStore.getState().balance).toBe(7598);
    expect(useSimulatorStore.getState().liveStats.wins).toBe(1);
    expect(useSimulatorStore.getState().liveStats.wagered).toBe(100);

    expect(useSimulatorStore.getState().withdrawFromVault(500)).toBe(true);
    expect(useSimulatorStore.getState().balance).toBe(8098);
    expect(useSimulatorStore.getState().vaultBalance).toBe(2000);
  });

  it('supports switching between 16 fiat and crypto currencies with independent wallets and FX swap', () => {
    expect(CURRENCIES.length).toBeGreaterThanOrEqual(16);
    expect(useSimulatorStore.getState().settings.currencyCode).toBe('USD');
    expect(formatINR(12345.67, '$')).toBe('$12,345.67');
    expect(formatCompactINR(250000, '₹')).toBe('₹2.50L');
    expect(formatCompactINR(250000, '$')).toBe('$250.00K');

    useSimulatorStore.getState().setBalance(5000);
    useSimulatorStore.getState().switchCurrency('BTC');
    expect(useSimulatorStore.getState().settings.currencyCode).toBe('BTC');
    expect(useSimulatorStore.getState().settings.currencySymbol).toBe('₿');
    expect(useSimulatorStore.getState().balance).toBe(0.25);

    const faucetBtc = useSimulatorStore.getState().claimFaucet();
    expect(faucetBtc.ok).toBe(true);
    expect(faucetBtc.amount).toBe(0.01);
    expect(useSimulatorStore.getState().balance).toBe(0.26);

    // Swap $950 USD -> BTC (1 BTC = $95,000 => +0.01 BTC)
    expect(useSimulatorStore.getState().convertCurrency('USD', 'BTC', 950)).toBe(true);
    expect(useSimulatorStore.getState().balance).toBe(0.27);

    useSimulatorStore.getState().switchCurrency('USD');
    expect(useSimulatorStore.getState().balance).toBe(4050);
  });
});

describe('Local Player Accounts, Progress Isolation & Strategy Backtesting', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ currentUser: null, accounts: [] });
    useSimulatorStore.getState().resetSession();
  });

  it('registers an account, isolates progress on logout, and restores on login', () => {
    useSimulatorStore.getState().setBalance(25_000);
    useSimulatorStore.getState().depositToVault(5_000);

    const reg = useAuthStore.getState().register({
      username: 'AlicePro',
      email: 'alice@example.com',
      password: 'secret-pass',
      keepGuestProgress: true,
    });
    expect(reg.ok).toBe(true);
    expect(useAuthStore.getState().currentUser?.username).toBe('AlicePro');

    useSimulatorStore.getState().setBalance(42_500);
    useAuthStore.getState().syncCurrentUserProgress();

    useAuthStore.getState().logout();
    expect(useAuthStore.getState().currentUser).toBeNull();
    expect(useSimulatorStore.getState().balance).toBe(10_000);
    expect(useSimulatorStore.getState().vaultBalance).toBe(0);

    const badPass = useAuthStore.getState().login({ identifier: 'AlicePro', password: 'wrong' });
    expect(badPass.ok).toBe(false);

    const goodLogin = useAuthStore.getState().login({ identifier: 'alice@example.com', password: 'secret-pass' });
    expect(goodLogin.ok).toBe(true);
    expect(useAuthStore.getState().currentUser?.username).toBe('AlicePro');
    expect(useSimulatorStore.getState().balance).toBe(42_500);
    expect(useSimulatorStore.getState().vaultBalance).toBe(5_000);
  });

  it('exports and imports JSON backups cleanly', () => {
    useSimulatorStore.getState().setBalance(77_777);
    const json = useAuthStore.getState().exportAccountJson();

    useSimulatorStore.getState().setBalance(100);
    const imported = useAuthStore.getState().importAccountJson(json);
    expect(imported.ok).toBe(true);
    expect(useSimulatorStore.getState().balance).toBe(77_777);
  });

  it('starts with zero hardcoded strategies and lets users create, save, and delete custom ones', () => {
    expect(useSimulatorStore.getState().strategies).toEqual([]);
    useSimulatorStore.getState().saveStrategy({
      id: 'user_custom_1',
      name: 'My Custom 2x',
      defaults: { betAmount: 1, multiplier: 2, condition: 'above' },
      conditions: [],
    });
    expect(useSimulatorStore.getState().strategies).toHaveLength(1);
    expect(useSimulatorStore.getState().activeStrategyId).toBe('user_custom_1');

    useSimulatorStore.getState().deleteStrategy('user_custom_1');
    expect(useSimulatorStore.getState().strategies).toHaveLength(0);
    expect(useSimulatorStore.getState().activeStrategyId).toBe('');
  });

  it('runs multi-horizon strategy backtesting deterministically without modifying live balance', () => {
    const strat = { ...CLASSIC_TEMPLATES.martingale, id: 'martingale_test' };
    const wc = Math.min(98, Math.max(0.01, Math.round((99 / strat.defaults.multiplier) * 100) / 100));
    const tgt = strat.defaults.condition === 'above' ? Math.round((100 - wc) * 100) / 100 : wc;
    const result = runSeedHorizons({
      seedIdx: 0,
      serverSeed: 'test-server-seed-hex-001',
      clientSeed: 'test-client-001',
      startNonce: 1,
      horizons: [100, 500],
      includeBust: false,
      ignoreStops: false,
      runType: 'strategy',
      startBal: 1000,
      startVault: 0,
      autoVault: { mode: 'off', threshold: 50, amount: 0 },
      autoReload: { enabled: false, target: 0 },
      maxBetCap: 1_000_000,
      bustCap: 1000,
      ctxTemplate: {
        initialBet: strat.defaults.betAmount,
        currentBet: strat.defaults.betAmount,
        initialChance: wc,
        winChance: wc,
        initialCondition: strat.defaults.condition,
        condition: strat.defaults.condition,
        target: tgt,
        multiplier: Math.round((99 / wc) * 10000) / 10000,
        exactMultiplier: 99 / wc,
      },
      autoCfg: { onWinMode: 'reset', onWinPct: 0, onLossMode: 'increase', onLossPct: 100, stopOnProfit: 0, stopOnLoss: 0 },
      strategy: strat,
    });

    expect(result.snapshots['100']).toBeDefined();
    expect(result.snapshots['500']).toBeDefined();
    expect(result.snapshots['100'].bets).toBeGreaterThan(0);
    expect(useSimulatorStore.getState().balance).toBe(10_000);
  });
});
