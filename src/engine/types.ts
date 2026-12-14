import type { CurrencyCode } from './currencies';

export type GameId =
  | 'dice'
  | 'limbo'
  | 'mines'
  | 'plinko'
  | 'crash'
  | 'keno'
  | 'wheel'
  | 'hilo'
  | 'diamonds'
  | 'dragonTower'
  | 'slide'
  | 'roulette'
  | 'blackjack'
  | 'baccarat'
  | 'videoPoker'
  | 'flip'
  | 'pump'
  | 'cases';

export type PlayMode = 'manual' | 'auto' | 'strategy';
export type SpeedMode = 'normal' | 'instant' | 'ultra';
export type DiceConditionSide = 'above' | 'below';

export interface SeedPair {
  serverSeed: string;
  clientSeed: string;
  nextServerSeed: string;
  nextClientSeed: string;
  nonce: number;
  pairBets: number;
  revealedServerSeed: string | null;
}

export interface AutoVaultConfig {
  mode: 'off' | 'profit' | 'balance';
  threshold: number;
  amount: number;
}

export interface AutoReloadConfig {
  enabled: boolean;
  target: number;
}

export interface SimulatorSettings {
  sound: boolean;
  instant: boolean;
  ultraFast: boolean;
  animations: boolean;
  showMaxBet: boolean;
  hotkeys: boolean;
  maxBetCap: number;
  logStopEvents: boolean;
  theatreMode: boolean;
  currencyCode: CurrencyCode;
  currencySymbol: string;
}

export interface LiveStats {
  open: boolean;
  floating: boolean;
  filter: 'all' | 'run';
  bets: number;
  wins: number;
  losses: number;
  wagered: number;
  profit: number;
  peakProfit: number;
  maxDrawdown: number;
  curWinStreak: number;
  curLossStreak: number;
  maxWinStreak: number;
  maxLossStreak: number;
  highestBet: number;
  highestMultHit: number;
  biggestWin: number;
  biggestLoss: number;
  totalVaulted: number;
  reloads: number;
}

export interface RunStats {
  bets: number;
  wins: number;
  losses: number;
  wagered: number;
  winStreak: number;
  lossStreak: number;
  maxWinStreak: number;
  maxLossStreak: number;
  profit: number;
  lossCheckProfit: number;
  peakProfit: number;
  maxDrawdown: number;
  highestBet: number;
  highestMultHit: number;
  biggestWin: number;
  biggestLoss: number;
  totalVaulted: number;
  reloads: number;
}

export interface ProfitPoint {
  betNum: number;
  roll: number | null;
  profit: number;
}

export interface BetLogEntry {
  id: string;
  gameId: GameId;
  nonce: number;
  serverSeed?: string;
  clientSeed?: string;
  outcome: string;
  targetLabel: string;
  bet: number;
  multiplier: number;
  won: boolean;
  payout: number;
  netProfit: number;
  vaultedAmt?: number;
  note: string;
  isStopEvent?: boolean;
  isReloadEvent?: boolean;
  timestamp: number;
}

export interface StrategyCondition {
  type: 'bet' | 'profit';
  when?: 'every' | 'every_streak' | 'first_streak' | 'streak_gt' | 'streak_lt';
  count?: number;
  metric: 'wins' | 'losses' | 'bets' | 'balance' | 'profit' | 'loss';
  op?: 'gt' | 'gte' | 'lt' | 'lte';
  threshold?: number;
  action:
    | 'increase_bet_pct'
    | 'decrease_bet_pct'
    | 'add_bet_flat'
    | 'sub_bet_flat'
    | 'set_bet'
    | 'reset_bet'
    | 'increase_chance_pct'
    | 'decrease_chance_pct'
    | 'add_chance_flat'
    | 'sub_chance_flat'
    | 'set_chance'
    | 'reset_chance'
    | 'switch_over_under'
    | 'set_multiplier'
    | 'add_multiplier_flat'
    | 'set_param'
    | 'reset_params'
    | 'stop_autobet';
  value: number;
  /** For 'set_param': which numeric game setting to change (e.g. 'mines', 'pumps', 'target'). */
  param?: string;
}

export interface StrategyDefaults {
  betAmount: number;
  multiplier: number;
  condition: DiceConditionSide;
}

export interface StrategyDefinition {
  id: string;
  name: string;
  defaults: StrategyDefaults;
  conditions: StrategyCondition[];
  /** Optional notes, e.g. where the strategy came from. */
  description?: string;
  /** Optional link to the source (a video or post). */
  source?: string;
  /** Optional game the strategy was designed for. */
  game?: GameId;
}

export interface AutoBetConfig {
  betsLeft: number;
  onWinMode: 'reset' | 'increase';
  onWinPct: number;
  onLossMode: 'reset' | 'increase';
  onLossPct: number;
  stopOnProfit: number;
  stopOnLoss: number;
}
