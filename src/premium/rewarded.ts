/**
 * Rewarded ads ("watch an ad to unlock Pro for an hour").
 * Production: Google Ad Manager rewarded web ads (set VITE_GAM_REWARDED_UNIT, e.g. /1234567/paperbet_rewarded).
 * Dev or ?adpreview without a unit: a simulated 10-second ad so the flow can be tested.
 */
import { adPreview } from '../ads/config';

const UNIT = import.meta.env.VITE_GAM_REWARDED_UNIT as string | undefined;
export type RewardedMode = 'gam' | 'simulated' | 'none';
export const rewardedMode = (): RewardedMode => (UNIT ? 'gam' : import.meta.env.DEV || adPreview ? 'simulated' : 'none');

/* eslint-disable @typescript-eslint/no-explicit-any */
type GT = any;
let gptLoading: Promise<GT> | null = null;
function loadGpt(): Promise<GT> {
  if (gptLoading) return gptLoading;
  gptLoading = new Promise((resolve, reject) => {
    const w = window as any;
    w.googletag = w.googletag || { cmd: [] };
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
    s.onload = () => resolve(w.googletag);
    s.onerror = () => { gptLoading = null; reject(new Error('Ad script blocked')); };
    document.head.appendChild(s);
  });
  return gptLoading;
}

/** Shows a Google Ad Manager rewarded ad. Resolves 'granted' only if the user earned the reward. */
export async function showGamRewarded(): Promise<'granted' | 'dismissed' | 'unavailable'> {
  let gt: GT;
  try { gt = await loadGpt(); } catch { return 'unavailable'; }
  return new Promise((resolve) => {
    let granted = false;
    let done = false;
    const finish = (r: 'granted' | 'dismissed' | 'unavailable', slot?: unknown) => {
      if (done) return;
      done = true;
      if (slot) gt.destroySlots([slot]);
      resolve(r);
    };
    gt.cmd.push(() => {
      const slot = gt.defineOutOfPageSlot(UNIT, gt.enums.OutOfPageFormat.REWARDED);
      if (!slot) return finish('unavailable'); // format not supported on this page/device
      slot.addService(gt.pubads());
      const pa = gt.pubads();
      pa.addEventListener('rewardedSlotReady', (e: any) => { if (e.slot === slot) e.makeRewardedVisible(); });
      pa.addEventListener('rewardedSlotGranted', (e: any) => { if (e.slot === slot) granted = true; });
      pa.addEventListener('rewardedSlotClosed', (e: any) => { if (e.slot === slot) finish(granted ? 'granted' : 'dismissed', slot); });
      pa.addEventListener('slotRenderEnded', (e: any) => { if (e.slot === slot && e.isEmpty) finish('unavailable', slot); });
      gt.enableServices();
      gt.display(slot);
      setTimeout(() => finish(granted ? 'granted' : 'unavailable', slot), 120_000);
    });
  });
}
