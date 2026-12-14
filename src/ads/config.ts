/**
 * Ad configuration, driven entirely by build-time env vars (.env / Cloudflare Pages settings).
 * No env vars set → no ads, no empty boxes.
 *
 *   VITE_AD_PROVIDER=adsense            # 'adsense' | 'html' | 'none'
 *   VITE_ADSENSE_CLIENT=ca-pub-1234567890123456
 *   VITE_AD_SLOT_GAME_BELOW=1234567890  # AdSense ad-unit id per placement (VITE_AD_SLOT_<PLACEMENT>)
 *
 * Any other network (Bitmedia, A-ADS, Coinzilla, Adsterra banners…) gives you an HTML snippet per zone:
 *   VITE_AD_PROVIDER=html
 *   VITE_AD_HTML_GAME_BELOW='<script src="https://network.example/zone.js?id=1"></script>'
 * Snippets run inside a sandboxed iframe sized to the placement, so they can't break the page.
 *
 * Add ?adpreview to any URL to see every placement as a labelled grey box.
 */
import { isAdFreeUser } from '../premium/usePremium';

export type AdPlacement =
  | 'lobby-top'
  | 'lobby-mid'
  | 'game-below'
  | 'guide-side'
  | 'guide-bottom'
  | 'mobile-anchor';

/** Reserved size per placement: [desktop w×h, mobile w×h]. Reserving space avoids layout shift (CLS). */
export const AD_SIZES: Record<AdPlacement, { desktop: [number, number]; mobile: [number, number] }> = {
  'lobby-top': { desktop: [728, 90], mobile: [320, 100] },
  'lobby-mid': { desktop: [728, 90], mobile: [300, 250] },
  'game-below': { desktop: [728, 90], mobile: [320, 100] },
  'guide-side': { desktop: [300, 250], mobile: [300, 250] },
  'guide-bottom': { desktop: [728, 90], mobile: [300, 250] },
  'mobile-anchor': { desktop: [0, 0], mobile: [320, 50] },
};

const env = import.meta.env as Record<string, string | undefined>;
const key = (p: AdPlacement) => p.toUpperCase().replace(/-/g, '_');

export const AD_PROVIDER = (env.VITE_AD_PROVIDER ?? 'none') as 'adsense' | 'html' | 'none';
export const ADSENSE_CLIENT = env.VITE_ADSENSE_CLIENT ?? '';
export const adSlotId = (p: AdPlacement) => env[`VITE_AD_SLOT_${key(p)}`] ?? '';
export const adHtml = (p: AdPlacement) => env[`VITE_AD_HTML_${key(p)}`] ?? '';

export const adPreview = typeof location !== 'undefined' && new URLSearchParams(location.search).has('adpreview');

/** Premium users (future ₹ subscription) see no ads. Flip this from the entitlement check later. */
/** Pro pass holders see no ads (a rewarded-ad unlock keeps ads on). */
export const isAdFree = () => isAdFreeUser();

export function placementEnabled(p: AdPlacement): boolean {
  if (isAdFree()) return false;
  if (adPreview) return true;
  if (AD_PROVIDER === 'adsense') return Boolean(ADSENSE_CLIENT && adSlotId(p));
  if (AD_PROVIDER === 'html') return Boolean(adHtml(p));
  return false;
}

let loaded = false;
/** Loads the AdSense library once (also enables Auto ads / vignettes if switched on in AdSense). */
export function loadAdProvider() {
  if (loaded || AD_PROVIDER !== 'adsense' || !ADSENSE_CLIENT || isAdFree()) return;
  loaded = true;
  if (document.querySelector('script[src*="adsbygoogle.js"]')) return; // already in the pre-rendered <head>
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
  document.head.appendChild(s);
}
