import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  CURRENCY_BY_CODE,
  getCurrencyMeta,
  getInitialCurrencyWallets,
  type CurrencyCode,
} from '../engine/currencies';
import { round8 } from '../engine/math';
import { randomHex } from '../engine/provablyFair';
import { createEmptyLiveStats, createEmptyRunStats } from '../engine/runners/diceRunner';
import { CLASSIC_TEMPLATES } from '../engine/strategies';
import type {
  AutoReloadConfig,
  AutoVaultConfig,
  BetLogEntry,
  GameId,
  LiveStats,
  ProfitPoint,
  RunStats,
  SeedPair,
  SimulatorSettings,
  StrategyDefinition,
} from '../engine/types';

export interface VerifyModalRequest {
  gameId: GameId;
  serverSeed: string;
  clientSeed: string;
  nonce: number;
}

export interface SimulatorSnapshot {
  balance: number;
  vaultBalance: number;
  wallets: Record<CurrencyCode, { balance: number; vaultBalance: number }>;
  favoriteGames: GameId[];
  /** Last-used settings per game (risk, rows, mines, target...), shared by play, auto and backtests. */
  gameParams?: Partial<Record<GameId, Record<string, unknown>>>;
  recentGames: GameId[];
  seeds: SeedPair;
  settings: SimulatorSettings;
  autoVault: AutoVaultConfig;
  autoReload: AutoReloadConfig;
  liveStats: LiveStats;
  liveHistory: ProfitPoint[];
  betLog: BetLogEntry[];
  strategies: StrategyDefinition[];
  activeStrategyId: string;
  lastFaucetClaimAt: number;
}

export const FAUCET_AMOUNT = 1000;
export const FAUCET_COOLDOWN_MS = 60 * 60 * 1000; // 1 hour

interface SimulatorState {
  activeView: 'home' | 'game';
  activeGame: GameId;
  balance: number;
  vaultBalance: number;
  wallets: Record<CurrencyCode, { balance: number; vaultBalance: number }>;
  favoriteGames: GameId[];
  gameParams: Partial<Record<GameId, Record<string, unknown>>>;
  recentGames: GameId[];
  seeds: SeedPair;
  settings: SimulatorSettings;
  autoVault: AutoVaultConfig;
  autoReload: AutoReloadConfig;
  lastFaucetClaimAt: number;

  liveStats: LiveStats;
  liveHistory: ProfitPoint[];
  runStats: RunStats;
  runHistory: ProfitPoint[];
  betLog: BetLogEntry[];
  recentRolls: {
    id: string;
    outcome: string;
    won: boolean;
    nonce: number;
    serverSeed?: string;
    clientSeed?: string;
    gameId: GameId;
  }[];

  strategies: StrategyDefinition[];
  activeStrategyId: string;

  // Modals
  walletModalOpen: boolean;
  fairnessModalOpen: boolean;
  fairnessTab: 'seeds' | 'verify';
  verifyPreset: VerifyModalRequest | null;
  strategyModalOpen: boolean;
  editingStrategyId: string | null;
  backtestModalOpen: boolean;
  riskCalcModalOpen: boolean;
  gameInfoModalOpen: boolean;
  accountModalOpen: boolean;

  // Navigation & Actions
  goHome: () => void;
  setGameParams: (game: GameId, params: Record<string, unknown>) => void;
  launchGame: (game: GameId) => void;
  setActiveGame: (game: GameId) => void;
  toggleFavoriteGame: (game: GameId) => void;
  switchCurrency: (code: CurrencyCode) => void;
  convertCurrency: (fromCode: CurrencyCode, toCode: CurrencyCode, amount: number) => boolean;
  setBalance: (bal: number) => void;
  depositToVault: (amt: number) => boolean;
  withdrawFromVault: (amt: number) => boolean;
  resetVault: () => void;
  claimFaucet: () => { ok: boolean; amount?: number; waitSec?: number };
  updateSettings: (partial: Partial<SimulatorSettings>) => void;
  setAutoVault: (partial: Partial<AutoVaultConfig>) => void;
  setAutoReload: (partial: Partial<AutoReloadConfig>) => void;
  rotateSeeds: (newClientSeed?: string) => void;
  setManualNonce: (nonce: number) => void;
  loadCustomSeeds: (serverSeed: string, clientSeed: string, nonce: number) => void;
  randomizeNextClientSeed: () => void;

  recordSingleOutcome: (params: {
    gameId: GameId;
    bet: number;
    payout: number;
    multiplier: number;
    won: boolean;
    outcome: string;
    targetLabel: string;
    note?: string;
    incrementNonce?: boolean;
  }) => number;

  applyDiceWorkerBatch: (payload: {
    balance: number;
    vaultBalance: number;
    nonce: number;
    pairBets: number;
    runStats: RunStats;
    liveStats: LiveStats;
    newLogs: BetLogEntry[];
    newHist: ProfitPoint[];
    newRunHist: ProfitPoint[];
  }) => void;

  beginNewRunStats: () => void;
  resetLiveStats: () => void;
  setLiveStatsUI: (partial: Partial<Pick<LiveStats, 'open' | 'floating' | 'filter'>>) => void;
  clearBetLog: () => void;

  setActiveStrategyId: (id: string) => void;
  saveStrategy: (strat: StrategyDefinition) => void;
  deleteStrategy: (id: string) => void;
  importStrategies: (list: StrategyDefinition[]) => number;
  restoreDefaultStrategies: () => void;

  openWalletModal: (open?: boolean) => void;
  openFairnessModal: (tab?: 'seeds' | 'verify', preset?: VerifyModalRequest | null) => void;
  closeFairnessModal: () => void;
  openStrategyModal: (strategyId?: string | null) => void;
  closeStrategyModal: () => void;
  openBacktestModal: (open?: boolean) => void;
  openRiskCalcModal: (open?: boolean) => void;
  openGameInfoModal: (open?: boolean) => void;
  openAccountModal: (open?: boolean) => void;

  getSerializableSnapshot: () => SimulatorSnapshot;
  applyAccountSnapshot: (snap: Partial<SimulatorSnapshot>) => void;
  resetSession: () => void;
}

function deduplicateStrategies(list: StrategyDefinition[]): StrategyDefinition[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const out: StrategyDefinition[] = [];
  for (const s of list) {
    if (!s || !s.id) continue;
    const norm = s.name.trim().toLowerCase();
    if (seenIds.has(s.id) || (norm && seenNames.has(norm))) continue;
    seenIds.add(s.id);
    if (norm) seenNames.add(norm);
    out.push(s);
  }
  return out;
}

function initialSeedPair(): SeedPair {
  return {
    serverSeed: randomHex(32),
    clientSeed: randomHex(8),
    nextServerSeed: randomHex(32),
    nextClientSeed: randomHex(8),
    nonce: 1,
    pairBets: 0,
    revealedServerSeed: null,
  };
}

export const useSimulatorStore = create<SimulatorState>()(
  persist(
    (set, get) => ({
      activeView: 'home',
      activeGame: 'dice',
      balance: 10000.0,
      vaultBalance: 0.0,
      wallets: getInitialCurrencyWallets(),
      favoriteGames: ['dice', 'crash', 'mines', 'plinko'],
      gameParams: {},
      recentGames: ['dice', 'crash', 'mines', 'blackjack'],
      seeds: initialSeedPair(),
      settings: {
        sound: true,
        instant: false,
        ultraFast: false,
        animations: true,
        showMaxBet: false,
        hotkeys: false,
        maxBetCap: 0,
        logStopEvents: true,
        theatreMode: false,
        currencyCode: 'USD',
        currencySymbol: '$',
      },
      autoVault: { mode: 'off', threshold: 50, amount: 0 },
      autoReload: { enabled: false, target: 0 },
      lastFaucetClaimAt: 0,

      liveStats: createEmptyLiveStats(),
      liveHistory: [{ betNum: 0, roll: null, profit: 0 }],
      runStats: createEmptyRunStats(),
      runHistory: [{ betNum: 0, roll: null, profit: 0 }],
      betLog: [],
      recentRolls: [],

      strategies: [],
      activeStrategyId: '',

      walletModalOpen: false,
      fairnessModalOpen: false,
      fairnessTab: 'seeds',
      verifyPreset: null,
      strategyModalOpen: false,
      editingStrategyId: null,
      backtestModalOpen: false,
      riskCalcModalOpen: false,
      gameInfoModalOpen: false,
      accountModalOpen: false,

      goHome: () => set({ activeView: 'home' }),
      setGameParams: (game, params) => set((s) => ({ gameParams: { ...s.gameParams, [game]: params } })),
      launchGame: (game) =>
        set((s) => ({
          activeGame: game,
          activeView: 'game',
          recentGames: [game, ...s.recentGames.filter((g) => g !== game)].slice(0, 6),
        })),
      setActiveGame: (game) =>
        set((s) => ({
          activeGame: game,
          activeView: 'game',
          recentGames: [game, ...s.recentGames.filter((g) => g !== game)].slice(0, 6),
        })),
      toggleFavoriteGame: (game) =>
        set((s) => ({
          favoriteGames: s.favoriteGames.includes(game)
            ? s.favoriteGames.filter((g) => g !== game)
            : [...s.favoriteGames, game],
        })),
      switchCurrency: (code) =>
        set((s) => {
          const curCode = s.settings.currencyCode || 'USD';
          const meta = CURRENCY_BY_CODE[code] ?? CURRENCY_BY_CODE.USD;
          const allWallets = { ...getInitialCurrencyWallets(), ...s.wallets };
          allWallets[curCode] = { balance: s.balance, vaultBalance: s.vaultBalance };
          const targetWallet = allWallets[meta.code] ?? { balance: meta.starterBalance, vaultBalance: 0 };
          return {
            wallets: allWallets,
            balance: round8(targetWallet.balance),
            vaultBalance: round8(targetWallet.vaultBalance),
            settings: {
              ...s.settings,
              currencyCode: meta.code,
              currencySymbol: meta.symbol,
            },
          };
        }),
      convertCurrency: (fromCode, toCode, amount) => {
        const s = get();
        const amt = round8(Math.max(0, amount));
        if (amt <= 0 || fromCode === toCode) return false;
        const fromMeta = CURRENCY_BY_CODE[fromCode];
        const toMeta = CURRENCY_BY_CODE[toCode];
        if (!fromMeta || !toMeta) return false;
        const curCode = s.settings.currencyCode || 'USD';
        const allWallets = { ...getInitialCurrencyWallets(), ...s.wallets };
        allWallets[curCode] = { balance: s.balance, vaultBalance: s.vaultBalance };
        const src = allWallets[fromCode];
        if (!src || amt > src.balance + 1e-9) return false;
        const converted = round8((amt * fromMeta.usdPrice) / toMeta.usdPrice);
        if (converted <= 0) return false;
        allWallets[fromCode] = { ...src, balance: round8(src.balance - amt) };
        allWallets[toCode] = { ...allWallets[toCode], balance: round8(allWallets[toCode].balance + converted) };
        set({
          wallets: allWallets,
          balance: curCode === fromCode ? allWallets[fromCode].balance : curCode === toCode ? allWallets[toCode].balance : s.balance,
        });
        return true;
      },
      setBalance: (bal) =>
        set((s) => {
          const clean = round8(Math.max(0, bal));
          const curCode = s.settings.currencyCode || 'USD';
          return {
            balance: clean,
            wallets: { ...s.wallets, [curCode]: { balance: clean, vaultBalance: s.vaultBalance } },
          };
        }),

      depositToVault: (amt) => {
        const clean = round8(Math.max(0, amt));
        const { balance, vaultBalance, settings, wallets } = get();
        if (clean <= 0 || clean > balance + 1e-9) return false;
        const nextBal = round8(balance - clean);
        const nextVault = round8(vaultBalance + clean);
        const curCode = settings.currencyCode || 'USD';
        set({
          balance: nextBal,
          vaultBalance: nextVault,
          wallets: { ...wallets, [curCode]: { balance: nextBal, vaultBalance: nextVault } },
        });
        return true;
      },

      withdrawFromVault: (amt) => {
        const clean = round8(Math.max(0, amt));
        const { balance, vaultBalance, settings, wallets } = get();
        if (clean <= 0 || clean > vaultBalance + 1e-9) return false;
        const nextVault = round8(vaultBalance - clean);
        const nextBal = round8(balance + clean);
        const curCode = settings.currencyCode || 'USD';
        set({
          vaultBalance: nextVault,
          balance: nextBal,
          wallets: { ...wallets, [curCode]: { balance: nextBal, vaultBalance: nextVault } },
        });
        return true;
      },

      resetVault: () =>
        set((s) => {
          const curCode = s.settings.currencyCode || 'USD';
          return {
            vaultBalance: 0,
            wallets: { ...s.wallets, [curCode]: { balance: s.balance, vaultBalance: 0 } },
          };
        }),

      claimFaucet: () => {
        const s = get();
        const now = Date.now();
        const elapsed = now - (s.lastFaucetClaimAt || 0);
        if (s.lastFaucetClaimAt > 0 && elapsed < FAUCET_COOLDOWN_MS) {
          return { ok: false, waitSec: Math.ceil((FAUCET_COOLDOWN_MS - elapsed) / 1000) };
        }
        const meta = getCurrencyMeta(s.settings.currencyCode, s.settings.currencySymbol);
        const amt = meta.faucetAmount;
        const nextBal = round8(s.balance + amt);
        set({
          balance: nextBal,
          wallets: { ...s.wallets, [meta.code]: { balance: nextBal, vaultBalance: s.vaultBalance } },
          lastFaucetClaimAt: now,
        });
        return { ok: true, amount: amt };
      },

      updateSettings: (partial) => set((s) => ({ settings: { ...s.settings, ...partial } })),
      setAutoVault: (partial) => set((s) => ({ autoVault: { ...s.autoVault, ...partial } })),
      setAutoReload: (partial) => set((s) => ({ autoReload: { ...s.autoReload, ...partial } })),

      rotateSeeds: (newClientSeed) =>
        set((s) => {
          const client = (newClientSeed ?? s.seeds.nextClientSeed).trim() || randomHex(8);
          return {
            seeds: {
              revealedServerSeed: s.seeds.serverSeed,
              serverSeed: s.seeds.nextServerSeed,
              clientSeed: client,
              nextServerSeed: randomHex(32),
              nextClientSeed: randomHex(8),
              nonce: 1,
              pairBets: 0,
            },
          };
        }),

      setManualNonce: (nonce) =>
        set((s) => ({ seeds: { ...s.seeds, nonce: Math.max(0, Math.floor(nonce)) } })),

      loadCustomSeeds: (serverSeed, clientSeed, nonce) =>
        set((s) => ({
          seeds: {
            ...s.seeds,
            serverSeed: serverSeed.trim(),
            clientSeed,
            nonce: Math.max(0, Math.floor(nonce)),
            pairBets: 0,
          },
        })),

      randomizeNextClientSeed: () =>
        set((s) => ({ seeds: { ...s.seeds, nextClientSeed: randomHex(8) } })),

      recordSingleOutcome: ({
        gameId,
        bet,
        payout,
        multiplier,
        won,
        outcome,
        targetLabel,
        note = 'Manual',
        incrementNonce = true,
      }) => {
        const s = get();
        const usedNonce = s.seeds.nonce;
        const cleanBet = round8(Math.max(0, bet));
        const cleanPayout = round8(Math.max(0, payout));
        const netProfit = round8(cleanPayout - cleanBet);
        const newBal = round8(Math.max(0, s.balance + netProfit));

        const ls = { ...s.liveStats };
        ls.bets += 1;
        if (won) {
          ls.wins += 1;
          ls.curWinStreak += 1;
          ls.curLossStreak = 0;
          if (ls.curWinStreak > ls.maxWinStreak) ls.maxWinStreak = ls.curWinStreak;
        } else {
          ls.losses += 1;
          ls.curLossStreak += 1;
          ls.curWinStreak = 0;
          if (ls.curLossStreak > ls.maxLossStreak) ls.maxLossStreak = ls.curLossStreak;
        }
        ls.wagered = round8(ls.wagered + cleanBet);
        ls.profit = round8(ls.profit + netProfit);
        if (cleanBet > ls.highestBet) ls.highestBet = cleanBet;
        if (won && multiplier > ls.highestMultHit) ls.highestMultHit = multiplier;
        if (netProfit > ls.biggestWin) ls.biggestWin = netProfit;
        if (netProfit < 0 && -netProfit > ls.biggestLoss) ls.biggestLoss = round8(-netProfit);
        if (ls.profit > ls.peakProfit) ls.peakProfit = ls.profit;
        const dd = round8(ls.peakProfit - ls.profit);
        if (dd > ls.maxDrawdown) ls.maxDrawdown = dd;

        const entry: BetLogEntry = {
          id: `${gameId}-${usedNonce}-${Date.now()}-${Math.random()}`,
          gameId,
          nonce: usedNonce,
          serverSeed: s.seeds.serverSeed,
          clientSeed: s.seeds.clientSeed,
          outcome,
          targetLabel,
          bet: cleanBet,
          multiplier,
          won,
          payout: cleanPayout,
          netProfit,
          note,
          timestamp: Date.now(),
        };

        const rollNum = Number.parseFloat(outcome);
        const nextHist = [...s.liveHistory, { betNum: ls.bets, roll: Number.isFinite(rollNum) ? rollNum : null, profit: ls.profit }];
        const trimmedHist = nextHist.length > 50000 ? nextHist.slice(-25000) : nextHist;

        set({
          balance: newBal,
          seeds: incrementNonce
            ? { ...s.seeds, nonce: s.seeds.nonce + 1, pairBets: s.seeds.pairBets + 1 }
            : s.seeds,
          liveStats: ls,
          liveHistory: trimmedHist,
          betLog: [entry, ...s.betLog].slice(0, 2000),
          recentRolls: [
            ...s.recentRolls,
            {
              id: entry.id,
              outcome,
              won,
              nonce: usedNonce,
              serverSeed: s.seeds.serverSeed,
              clientSeed: s.seeds.clientSeed,
              gameId,
            },
          ].slice(-22),
        });

        return usedNonce;
      },

      applyDiceWorkerBatch: (p) =>
        set((s) => {
          const placedAsc = p.newLogs
            .filter((x) => !x.isStopEvent && !x.isReloadEvent)
            .slice(0, 22)
            .reverse()
            .map((x) => ({
              id: x.id,
              outcome: x.outcome,
              won: x.won,
              nonce: x.nonce,
              serverSeed: x.serverSeed,
              clientSeed: x.clientSeed,
              gameId: x.gameId,
            }));

          const nextHist = p.newHist.length ? [...s.liveHistory, ...p.newHist] : s.liveHistory;
          const nextRunHist = p.newRunHist.length ? [...s.runHistory, ...p.newRunHist] : s.runHistory;

          return {
            balance: p.balance,
            vaultBalance: p.vaultBalance,
            seeds: { ...s.seeds, nonce: p.nonce, pairBets: p.pairBets },
            runStats: p.runStats,
            liveStats: { ...s.liveStats, ...p.liveStats },
            liveHistory: nextHist.length > 50000 ? nextHist.slice(-25000) : nextHist,
            runHistory: nextRunHist.length > 50000 ? nextRunHist.slice(-25000) : nextRunHist,
            betLog: p.newLogs.length ? [...p.newLogs, ...s.betLog].slice(0, 2000) : s.betLog,
            recentRolls: placedAsc.length ? [...s.recentRolls, ...placedAsc].slice(-22) : s.recentRolls,
          };
        }),

      beginNewRunStats: () =>
        set({
          runStats: createEmptyRunStats(),
          runHistory: [{ betNum: 0, roll: null, profit: 0 }],
        }),

      resetLiveStats: () =>
        set((s) => ({
          liveStats: createEmptyLiveStats(s.liveStats.open, s.liveStats.floating, s.liveStats.filter),
          liveHistory: [{ betNum: 0, roll: null, profit: 0 }],
          runStats: createEmptyRunStats(),
          runHistory: [{ betNum: 0, roll: null, profit: 0 }],
        })),

      setLiveStatsUI: (partial) => set((s) => ({ liveStats: { ...s.liveStats, ...partial } })),
      clearBetLog: () => set({ betLog: [], recentRolls: [] }),

      setActiveStrategyId: (id) => set({ activeStrategyId: id }),

      saveStrategy: (strat) =>
        set((s) => {
          const idx = s.strategies.findIndex((x) => x.id === strat.id);
          const next = idx >= 0 ? s.strategies.map((x, i) => (i === idx ? strat : x)) : [...s.strategies, strat];
          return { strategies: deduplicateStrategies(next), activeStrategyId: strat.id };
        }),

      deleteStrategy: (id) =>
        set((s) => {
          const filtered = s.strategies.filter((x) => x.id !== id);
          return {
            strategies: filtered,
            activeStrategyId: s.activeStrategyId === id ? (filtered[0]?.id ?? '') : s.activeStrategyId,
          };
        }),

      importStrategies: (list) => {
        const s = get();
        const existingIds = new Set(s.strategies.map((x) => x.id));
        const existingNames = new Set(s.strategies.map((x) => x.name.trim().toLowerCase()));
        const toAdd: StrategyDefinition[] = [];
        for (const item of list) {
          if (!item || !Array.isArray(item.conditions)) continue;
          const name = String(item.name || 'Imported Strategy').trim();
          const norm = name.toLowerCase();
          if (existingNames.has(norm) || (item.id && existingIds.has(item.id))) continue;
          const id = item.id || `imp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
          toAdd.push({ ...item, id, name });
          existingIds.add(id);
          existingNames.add(norm);
        }
        if (toAdd.length > 0) {
          set({
            strategies: [...s.strategies, ...toAdd],
            activeStrategyId: toAdd[0].id,
          });
        }
        return toAdd.length;
      },

      restoreDefaultStrategies: () => {
        const list: StrategyDefinition[] = Object.entries(CLASSIC_TEMPLATES).map(([k, tpl]) => ({
          ...JSON.parse(JSON.stringify(tpl)),
          id: `tpl_${k}`,
        }));
        set({ strategies: list, activeStrategyId: list[0]?.id ?? '' });
      },

      openWalletModal: (open = true) => set({ walletModalOpen: open }),
      openFairnessModal: (tab = 'seeds', preset = null) =>
        set({ fairnessModalOpen: true, fairnessTab: tab, verifyPreset: preset }),
      closeFairnessModal: () => set({ fairnessModalOpen: false, verifyPreset: null }),
      openStrategyModal: (strategyId = null) => set({ strategyModalOpen: true, editingStrategyId: strategyId }),
      closeStrategyModal: () => set({ strategyModalOpen: false, editingStrategyId: null }),
      openBacktestModal: (open = true) => set({ backtestModalOpen: open }),
      openRiskCalcModal: (open = true) => set({ riskCalcModalOpen: open }),
      openGameInfoModal: (open = true) => set({ gameInfoModalOpen: open }),
      openAccountModal: (open = true) => set({ accountModalOpen: open }),

      getSerializableSnapshot: () => {
        const s = get();
        const curCode = s.settings.currencyCode || 'USD';
        return {
          balance: s.balance,
          vaultBalance: s.vaultBalance,
          wallets: { ...s.wallets, [curCode]: { balance: s.balance, vaultBalance: s.vaultBalance } },
          favoriteGames: s.favoriteGames,
          recentGames: s.recentGames,
          seeds: s.seeds,
          settings: s.settings,
          autoVault: s.autoVault,
          autoReload: s.autoReload,
          liveStats: s.liveStats,
          liveHistory: s.liveHistory.slice(-5000),
          betLog: s.betLog.slice(0, 500),
          strategies: s.strategies,
          activeStrategyId: s.activeStrategyId,
          lastFaucetClaimAt: s.lastFaucetClaimAt,
        };
      },

      applyAccountSnapshot: (snap) =>
        set((s) => {
          const mergedStrats = deduplicateStrategies([...(snap.strategies ?? [])]);
          const nextSettings = snap.settings ? { ...s.settings, ...snap.settings } : s.settings;
          const nextMeta = getCurrencyMeta(nextSettings.currencyCode, nextSettings.currencySymbol);
          return {
            balance: typeof snap.balance === 'number' ? snap.balance : nextMeta.starterBalance,
            vaultBalance: typeof snap.vaultBalance === 'number' ? snap.vaultBalance : 0,
            wallets: snap.wallets ? { ...getInitialCurrencyWallets(), ...snap.wallets } : getInitialCurrencyWallets(),
            favoriteGames: Array.isArray(snap.favoriteGames) ? snap.favoriteGames : s.favoriteGames,
            recentGames: Array.isArray(snap.recentGames) ? snap.recentGames : s.recentGames,
            seeds: snap.seeds ?? initialSeedPair(),
            settings: { ...nextSettings, currencyCode: nextMeta.code, currencySymbol: nextMeta.symbol },
            autoVault: snap.autoVault ?? { mode: 'off', threshold: 50, amount: 0 },
            autoReload: snap.autoReload ?? { enabled: false, target: 0 },
            liveStats: snap.liveStats ? { ...createEmptyLiveStats(), ...snap.liveStats } : createEmptyLiveStats(),
            liveHistory: snap.liveHistory?.length ? snap.liveHistory : [{ betNum: 0, roll: null, profit: 0 }],
            betLog: Array.isArray(snap.betLog) ? snap.betLog : [],
            strategies: mergedStrats,
            activeStrategyId: mergedStrats.some((x) => x.id === snap.activeStrategyId)
              ? snap.activeStrategyId!
              : (mergedStrats[0]?.id ?? ''),
            lastFaucetClaimAt: snap.lastFaucetClaimAt ?? 0,
            runStats: createEmptyRunStats(),
            runHistory: [{ betNum: 0, roll: null, profit: 0 }],
            recentRolls: [],
          };
        }),

      resetSession: () =>
        set((s) => {
          const meta = getCurrencyMeta(s.settings.currencyCode, s.settings.currencySymbol);
          return {
            balance: meta.starterBalance,
            vaultBalance: 0.0,
            wallets: getInitialCurrencyWallets(),
            seeds: initialSeedPair(),
            autoVault: { mode: 'off', threshold: 50, amount: 0 },
            autoReload: { enabled: false, target: 0 },
            lastFaucetClaimAt: 0,
            liveStats: createEmptyLiveStats(s.liveStats.open, s.liveStats.floating, s.liveStats.filter),
            liveHistory: [{ betNum: 0, roll: null, profit: 0 }],
            runStats: createEmptyRunStats(),
            runHistory: [{ betNum: 0, roll: null, profit: 0 }],
            betLog: [],
            recentRolls: [],
          };
        }),
    }),
    {
      name: 'stake-originals-sim-v2',
      partialize: (s) => ({
        activeView: s.activeView,
        activeGame: s.activeGame,
        balance: s.balance,
        vaultBalance: s.vaultBalance,
        wallets: s.wallets,
        favoriteGames: s.favoriteGames,
        gameParams: s.gameParams,
        recentGames: s.recentGames,
        seeds: s.seeds,
        settings: s.settings,
        autoVault: s.autoVault,
        autoReload: s.autoReload,
        lastFaucetClaimAt: s.lastFaucetClaimAt,
        liveStats: s.liveStats,
        liveHistory: s.liveHistory.slice(-5000),
        betLog: s.betLog.slice(0, 500),
        strategies: s.strategies,
        activeStrategyId: s.activeStrategyId,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SimulatorState>;
        const mergedStrats = deduplicateStrategies([...(p.strategies ?? [])]);
        const mergedSettings = p.settings ? { ...current.settings, ...p.settings } : current.settings;
        const meta = getCurrencyMeta(mergedSettings.currencyCode, mergedSettings.currencySymbol);
        return {
          ...current,
          ...p,
          activeView: p.activeView ?? 'home',
          wallets: p.wallets ? { ...getInitialCurrencyWallets(), ...p.wallets } : current.wallets,
          settings: { ...mergedSettings, currencyCode: meta.code, currencySymbol: meta.symbol },
          strategies: mergedStrats,
          activeStrategyId: mergedStrats.some((x) => x.id === p.activeStrategyId)
            ? p.activeStrategyId!
            : (mergedStrats[0]?.id ?? ''),
        };
      },
    }
  )
);
