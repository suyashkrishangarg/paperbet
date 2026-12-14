export type CurrencyCode =
  | 'USD'
  | 'INR'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'BRL'
  | 'JPY'
  | 'USDT'
  | 'USDC'
  | 'BTC'
  | 'ETH'
  | 'SOL'
  | 'LTC'
  | 'DOGE'
  | 'XRP'
  | 'TRX';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  kind: 'fiat' | 'crypto';
  locale: string;
  minDecimals: number;
  maxDecimals: number;
  usdPrice: number; // Approx paper USD value per 1 unit
  starterBalance: number;
  faucetAmount: number;
  presets: number[];
  color: string;
  iconBg: string;
}

export const CURRENCIES: CurrencyMeta[] = [
  {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    kind: 'fiat',
    locale: 'en-US',
    minDecimals: 2,
    maxDecimals: 4,
    usdPrice: 1,
    starterBalance: 10_000,
    faucetAmount: 1_000,
    presets: [100, 1000, 10000, 100000],
    color: '#00e701',
    iconBg: 'rgba(0, 231, 1, 0.16)',
  },
  {
    code: 'INR',
    name: 'Indian Rupee',
    symbol: '₹',
    kind: 'fiat',
    locale: 'en-IN',
    minDecimals: 2,
    maxDecimals: 4,
    usdPrice: 1 / 85,
    starterBalance: 10_000,
    faucetAmount: 1_000,
    presets: [500, 5000, 10000, 100000],
    color: '#ffb347',
    iconBg: 'rgba(255, 179, 71, 0.16)',
  },
  {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    kind: 'fiat',
    locale: 'en-IE',
    minDecimals: 2,
    maxDecimals: 4,
    usdPrice: 1.08,
    starterBalance: 10_000,
    faucetAmount: 1_000,
    presets: [100, 1000, 10000, 100000],
    color: '#60a5fa',
    iconBg: 'rgba(96, 165, 250, 0.16)',
  },
  {
    code: 'GBP',
    name: 'British Pound',
    symbol: '£',
    kind: 'fiat',
    locale: 'en-GB',
    minDecimals: 2,
    maxDecimals: 4,
    usdPrice: 1.27,
    starterBalance: 10_000,
    faucetAmount: 1_000,
    presets: [100, 1000, 10000, 100000],
    color: '#c084fc',
    iconBg: 'rgba(192, 132, 252, 0.16)',
  },
  {
    code: 'CAD',
    name: 'Canadian Dollar',
    symbol: 'CA$',
    kind: 'fiat',
    locale: 'en-CA',
    minDecimals: 2,
    maxDecimals: 4,
    usdPrice: 0.72,
    starterBalance: 10_000,
    faucetAmount: 1_000,
    presets: [100, 1000, 10000, 100000],
    color: '#f87171',
    iconBg: 'rgba(248, 113, 113, 0.16)',
  },
  {
    code: 'BRL',
    name: 'Brazilian Real',
    symbol: 'R$',
    kind: 'fiat',
    locale: 'en-US',
    minDecimals: 2,
    maxDecimals: 4,
    usdPrice: 0.17,
    starterBalance: 50_000,
    faucetAmount: 5_000,
    presets: [500, 5000, 50000, 250000],
    color: '#4ade80',
    iconBg: 'rgba(74, 222, 128, 0.16)',
  },
  {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    kind: 'fiat',
    locale: 'en-US',
    minDecimals: 0,
    maxDecimals: 2,
    usdPrice: 1 / 152,
    starterBalance: 1_000_000,
    faucetAmount: 100_000,
    presets: [10000, 100000, 1000000, 10000000],
    color: '#fb7185',
    iconBg: 'rgba(251, 113, 133, 0.16)',
  },
  {
    code: 'BTC',
    name: 'Bitcoin',
    symbol: '₿',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 6,
    maxDecimals: 8,
    usdPrice: 95_000,
    starterBalance: 0.25,
    faucetAmount: 0.01,
    presets: [0.01, 0.1, 0.5, 2],
    color: '#f7931a',
    iconBg: 'rgba(247, 147, 26, 0.18)',
  },
  {
    code: 'ETH',
    name: 'Ethereum',
    symbol: 'Ξ',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 4,
    maxDecimals: 8,
    usdPrice: 3_200,
    starterBalance: 5,
    faucetAmount: 0.25,
    presets: [0.1, 1, 5, 25],
    color: '#627eea',
    iconBg: 'rgba(98, 126, 234, 0.2)',
  },
  {
    code: 'USDT',
    name: 'Tether',
    symbol: '₮',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 2,
    maxDecimals: 6,
    usdPrice: 1,
    starterBalance: 10_000,
    faucetAmount: 1_000,
    presets: [100, 1000, 10000, 100000],
    color: '#26a17b',
    iconBg: 'rgba(38, 161, 123, 0.18)',
  },
  {
    code: 'USDC',
    name: 'USD Coin',
    symbol: 'U$',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 2,
    maxDecimals: 6,
    usdPrice: 1,
    starterBalance: 10_000,
    faucetAmount: 1_000,
    presets: [100, 1000, 10000, 100000],
    color: '#2775ca',
    iconBg: 'rgba(39, 117, 202, 0.18)',
  },
  {
    code: 'SOL',
    name: 'Solana',
    symbol: '◎',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 4,
    maxDecimals: 8,
    usdPrice: 210,
    starterBalance: 50,
    faucetAmount: 5,
    presets: [1, 10, 50, 250],
    color: '#14f195',
    iconBg: 'rgba(20, 241, 149, 0.16)',
  },
  {
    code: 'LTC',
    name: 'Litecoin',
    symbol: 'Ł',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 4,
    maxDecimals: 8,
    usdPrice: 110,
    starterBalance: 100,
    faucetAmount: 10,
    presets: [1, 10, 100, 500],
    color: '#cbd5e1',
    iconBg: 'rgba(203, 213, 225, 0.16)',
  },
  {
    code: 'DOGE',
    name: 'Dogecoin',
    symbol: 'Ð',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 2,
    maxDecimals: 4,
    usdPrice: 0.35,
    starterBalance: 25_000,
    faucetAmount: 2_500,
    presets: [500, 5000, 25000, 100000],
    color: '#eab308',
    iconBg: 'rgba(234, 179, 8, 0.18)',
  },
  {
    code: 'XRP',
    name: 'Ripple',
    symbol: '✕',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 2,
    maxDecimals: 6,
    usdPrice: 2.2,
    starterBalance: 5_000,
    faucetAmount: 500,
    presets: [100, 1000, 5000, 25000],
    color: '#38bdf8',
    iconBg: 'rgba(56, 189, 248, 0.18)',
  },
  {
    code: 'TRX',
    name: 'TRON',
    symbol: '◈',
    kind: 'crypto',
    locale: 'en-US',
    minDecimals: 2,
    maxDecimals: 6,
    usdPrice: 0.25,
    starterBalance: 50_000,
    faucetAmount: 5_000,
    presets: [1000, 10000, 50000, 250000],
    color: '#f43f5e',
    iconBg: 'rgba(244, 63, 94, 0.18)',
  },
];

export const CURRENCY_BY_CODE: Record<CurrencyCode, CurrencyMeta> = Object.fromEntries(
  CURRENCIES.map((c) => [c.code, c])
) as Record<CurrencyCode, CurrencyMeta>;

export function getCurrencyMeta(code?: CurrencyCode | string, symbol?: string): CurrencyMeta {
  if (code && code in CURRENCY_BY_CODE) {
    return CURRENCY_BY_CODE[code as CurrencyCode];
  }
  if (symbol) {
    const bySym = CURRENCIES.find((c) => c.symbol === symbol);
    if (bySym) return bySym;
  }
  return CURRENCY_BY_CODE.USD;
}

export function getInitialCurrencyWallets(): Record<CurrencyCode, { balance: number; vaultBalance: number }> {
  const out = {} as Record<CurrencyCode, { balance: number; vaultBalance: number }>;
  for (const c of CURRENCIES) {
    out[c.code] = { balance: c.starterBalance, vaultBalance: 0 };
  }
  return out;
}
