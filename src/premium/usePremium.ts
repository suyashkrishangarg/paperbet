import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { verifyPass } from '../../server/pass';

/**
 * Pro access. Two ways in:
 *  - Pro pass (₹, 30 days): a token signed by our server, verified here with the public key. Also removes ads.
 *  - Rewarded ad: Pro features for REWARD_MINUTES. Ads stay on.
 */
/**
 * Launch switch: every visitor gets Pro features for free. Set VITE_PRO_FOR_EVERYONE=false to bring
 * back the pass and the rewarded unlock. Ads are not affected (only a paid pass removes them).
 */
export const PRO_FOR_EVERYONE = import.meta.env.VITE_PRO_FOR_EVERYONE !== 'false';

export const REWARD_MINUTES = Math.max(5, Number(import.meta.env.VITE_REWARDED_MINUTES) || 60);

const PUBLIC_KEY: JsonWebKey | null = (() => {
  try { return import.meta.env.VITE_PASS_PUBLIC_KEY ? (JSON.parse(import.meta.env.VITE_PASS_PUBLIC_KEY) as JsonWebKey) : null; } catch { return null; }
})();

interface PremiumState {
  passToken: string | null;
  passPaymentId: string | null;
  /** Expiry of a *verified* pass (ms); 0 when none. Not trusted from storage: set only after verification. */
  passExp: number;
  rewardedUntil: number;
  paywall: { open: boolean; reason: string };
  init: () => Promise<void>;
  setPass: (token: string) => Promise<boolean>;
  clearPass: () => void;
  grantRewarded: () => void;
  openPaywall: (reason?: string) => void;
  closePaywall: () => void;
}

export const usePremium = create<PremiumState>()(
  persist(
    (set, get) => ({
      passToken: null,
      passPaymentId: null,
      passExp: 0,
      rewardedUntil: 0,
      paywall: { open: false, reason: '' },
      init: async () => {
        const t = get().passToken;
        if (!t) return;
        const ok = await get().setPass(t);
        if (!ok) set({ passToken: null, passPaymentId: null, passExp: 0 });
      },
      setPass: async (token) => {
        if (!PUBLIC_KEY) return false;
        const p = await verifyPass(token, PUBLIC_KEY);
        if (!p) return false;
        set({ passToken: token, passPaymentId: p.pid, passExp: p.exp });
        return true;
      },
      clearPass: () => set({ passToken: null, passPaymentId: null, passExp: 0 }),
      grantRewarded: () => set({ rewardedUntil: Math.max(Date.now(), get().rewardedUntil) + REWARD_MINUTES * 60_000 }),
      openPaywall: (reason = '') => set({ paywall: { open: true, reason } }),
      closePaywall: () => set({ paywall: { open: false, reason: '' } }),
    }),
    {
      name: 'paperbet-premium-v1',
      partialize: (s) => ({ passToken: s.passToken, passPaymentId: s.passPaymentId, rewardedUntil: s.rewardedUntil }),
    },
  ),
);

export const hasPass = () => usePremium.getState().passExp > Date.now();
export const isPro = () => PRO_FOR_EVERYONE || hasPass() || usePremium.getState().rewardedUntil > Date.now();
export const isAdFreeUser = () => hasPass();

/** Re-renders when Pro status changes, including when a timed unlock runs out. */
export function useProStatus() {
  const passExp = usePremium((s) => s.passExp);
  const rewardedUntil = usePremium((s) => s.rewardedUntil);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);
  const pass = passExp > now;
  const until = Math.max(pass ? passExp : 0, rewardedUntil > now ? rewardedUntil : 0);
  return { pro: PRO_FOR_EVERYONE || until > now, pass, until, msLeft: Math.max(0, until - now) };
}

/** Ask for Pro: returns true if the user already has it, otherwise opens the paywall. */
export function requirePro(reason: string): boolean {
  if (isPro()) return true;
  usePremium.getState().openPaywall(reason);
  return false;
}

export const formatLeft = (ms: number) => {
  const m = Math.ceil(ms / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
};
