import { getCurrencyMeta } from './currencies';

export function roundHalfUp(val: number, dec: number): number {
  const f = 10 ** dec;
  if (val >= 0) return Math.round((val + Number.EPSILON) * f) / f;
  return -Math.round((-val + Number.EPSILON) * f) / f;
}

export function round8(val: number): number {
  return roundHalfUp(val, 8);
}

export function formatINR(num: number, symbol = '₹'): string {
  const clean = round8(num);
  const meta = getCurrencyMeta(undefined, symbol);
  const abs = Math.abs(clean);
  const absStr = abs.toLocaleString(meta.locale, {
    minimumFractionDigits: meta.minDecimals,
    maximumFractionDigits: meta.maxDecimals,
  });
  return (clean < 0 ? `-${symbol}` : symbol) + absStr;
}

export function formatCompactINR(num: number, symbol = '₹'): string {
  const clean = round8(num);
  const abs = Math.abs(clean);
  const prefix = clean < 0 ? `-${symbol}` : symbol;
  if (symbol === '₹') {
    if (abs >= 1e7) return `${prefix}${(abs / 1e7).toFixed(2)}Cr`;
    if (abs >= 1e5) return `${prefix}${(abs / 1e5).toFixed(2)}L`;
    return formatINR(clean, symbol);
  }
  if (abs >= 1e9) return `${prefix}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${prefix}${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e4) return `${prefix}${(abs / 1e3).toFixed(2)}K`;
  return formatINR(clean, symbol);
}

export const formatCurrency = formatINR;
export const formatCompactCurrency = formatCompactINR;

export function formatInputNum(num: number): string {
  const clean = round8(num);
  const str = clean.toFixed(8).replace(/\.?0+$/, '');
  if (!str.includes('.')) return `${str}.00`;
  const [, dec] = str.split('.');
  return dec.length === 1 ? `${str}0` : str;
}

export function nCr(n: number, r: number): number {
  if (r < 0 || r > n) return 0;
  if (r === 0 || r === n) return 1;
  const k = Math.min(r, n - r);
  let res = 1;
  for (let i = 0; i < k; i++) {
    res = (res * (n - i)) / (i + 1);
  }
  return res;
}

export function downsamplePreserveExtremes<T extends { profit: number }>(pts: T[], maxBuckets: number): T[] {
  const n = pts.length;
  if (n <= maxBuckets * 2 || maxBuckets < 2) return pts;
  const out: T[] = [pts[0]];
  const step = (n - 2) / maxBuckets;
  for (let b = 0; b < maxBuckets; b++) {
    const start = 1 + Math.floor(b * step);
    const end = b === maxBuckets - 1 ? n - 1 : 1 + Math.floor((b + 1) * step);
    if (start >= end) continue;
    let minIdx = start;
    let maxIdx = start;
    let minV = pts[start].profit;
    let maxV = minV;
    for (let i = start + 1; i < end; i++) {
      const v = pts[i].profit;
      if (v < minV) {
        minV = v;
        minIdx = i;
      }
      if (v > maxV) {
        maxV = v;
        maxIdx = i;
      }
    }
    if (minIdx === maxIdx) {
      out.push(pts[minIdx]);
    } else if (minIdx < maxIdx) {
      out.push(pts[minIdx], pts[maxIdx]);
    } else {
      out.push(pts[maxIdx], pts[minIdx]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}
