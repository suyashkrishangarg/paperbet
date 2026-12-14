export interface VipTier {
  name: string;
  minWagered: number;
  color: string;
  badgeBg: string;
}

export const VIP_TIERS: VipTier[] = [
  { name: 'Unranked', minWagered: 0, color: '#b1bad3', badgeBg: '#213743' },
  { name: 'Bronze', minWagered: 10_000, color: '#cd7f32', badgeBg: 'rgba(205, 127, 50, 0.16)' },
  { name: 'Silver', minWagered: 100_000, color: '#d8dee9', badgeBg: 'rgba(216, 222, 233, 0.16)' },
  { name: 'Gold', minWagered: 500_000, color: '#ffd166', badgeBg: 'rgba(255, 209, 102, 0.18)' },
  { name: 'Platinum I', minWagered: 2_500_000, color: '#79b8ff', badgeBg: 'rgba(121, 184, 255, 0.18)' },
  { name: 'Platinum II', minWagered: 10_000_000, color: '#6ef08f', badgeBg: 'rgba(110, 240, 143, 0.18)' },
  { name: 'Diamond', minWagered: 50_000_000, color: '#c084fc', badgeBg: 'rgba(192, 132, 252, 0.2)' },
];

export function getVipProgress(wagered: number): {
  current: VipTier;
  next: VipTier | null;
  progressPct: number;
  remaining: number;
} {
  let idx = 0;
  for (let i = VIP_TIERS.length - 1; i >= 0; i--) {
    if (wagered >= VIP_TIERS[i].minWagered) {
      idx = i;
      break;
    }
  }
  const current = VIP_TIERS[idx];
  const next = idx < VIP_TIERS.length - 1 ? VIP_TIERS[idx + 1] : null;
  if (!next) {
    return { current, next: null, progressPct: 100, remaining: 0 };
  }
  const span = next.minWagered - current.minWagered;
  const done = Math.max(0, wagered - current.minWagered);
  const progressPct = Math.min(100, Math.max(0, (done / span) * 100));
  return {
    current,
    next,
    progressPct,
    remaining: Math.max(0, next.minWagered - wagered),
  };
}
