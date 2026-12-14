/**
 * Ad configuration, driven entirely by build-time env vars (.env / Cloudflare Pages settings).
 * No env vars set → no ads, no empty boxes.
 *
 *   VITE_AD_PROVIDER=adsense            # 'adsense' | 'html' | 'none'
 *   VITE_ADSENSE_CLIENT=ca-pub-1234567890123456
 *   VITE_AD_SLOT_GAME_BELOW=1234567890  # AdSense ad-unit id per placement (VITE_AD_SLOT_<PLACEMENT>)
 *
 * A-ADS (aads.com): one unit id fills every placement, or override per placement:
 *   VITE_AD_PROVIDER=aads
 *   VITE_AADS_UNIT=2448856               # VITE_AADS_UNIT_<PLACEMENT> overrides it for one placement
 *
 * Any other network (Adsterra banners…) gives you an HTML snippet per zone:
 *   VITE_AD_PROVIDER=html
 *   VITE_AD_HTML_GAME_BELOW='<script src="https://network.example/zone.js?id=1"></script>'
 * Snippets run inside a sandboxed iframe sized to the placement, so they can't break the page.
 *
 * Several providers can run together, in priority order: VITE_AD_PROVIDER=adsense,aads fills each
 * placement with AdSense where it has an ad-unit id and with A-ADS everywhere else.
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

export type AdProvider = 'adsense' | 'aads' | 'html';
/** Providers in priority order, from VITE_AD_PROVIDER (comma-separated; 'none' or empty = no ads). */
export const AD_PROVIDERS: AdProvider[] = (env.VITE_AD_PROVIDER ?? 'none')
  .split(',')
  .map((x) => x.trim().toLowerCase())
  .filter((x): x is AdProvider => x === 'adsense' || x === 'aads' || x === 'html');
export const ADSENSE_CLIENT = env.VITE_ADSENSE_CLIENT ?? '';
export const adSlotId = (p: AdPlacement) => env[`VITE_AD_SLOT_${key(p)}`] ?? '';
export const adHtml = (p: AdPlacement) => env[`VITE_AD_HTML_${key(p)}`] ?? '';
export const aadsUnit = (p: AdPlacement) => (env[`VITE_AADS_UNIT_${key(p)}`] || env.VITE_AADS_UNIT || '').trim();
export const useAdsense = AD_PROVIDERS.includes('adsense') && Boolean(ADSENSE_CLIENT);

/** Which provider fills this placement: the first configured one in priority order, or null. */
export function adSourceFor(p: AdPlacement): AdProvider | null {
  for (const prov of AD_PROVIDERS) {
    if (prov === 'adsense' && ADSENSE_CLIENT && adSlotId(p)) return prov;
    if (prov === 'aads' && /^\d+$/.test(aadsUnit(p))) return prov;
    if (prov === 'html' && adHtml(p)) return prov;
  }
  return null;
}

export const adPreview = typeof location !== 'undefined' && new URLSearchParams(location.search).has('adpreview');

/** Premium users (future ₹ subscription) see no ads. Flip this from the entitlement check later. */
/** Pro pass holders see no ads (a rewarded-ad unlock keeps ads on). */
export const isAdFree = () => isAdFreeUser();

export function placementEnabled(p: AdPlacement): boolean {
  if (isAdFree()) return false;
  if (adPreview) return true;
  return adSourceFor(p) !== null;
}

let loaded = false;
/** Loads the AdSense library once (also enables Auto ads / vignettes if switched on in AdSense). */
export function loadAdProvider() {
  if (loaded || !useAdsense || isAdFree()) return;
  loaded = true;
  if (document.querySelector('script[src*="adsbygoogle.js"]')) return; // already in the pre-rendered <head>
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
  document.head.appendChild(s);
}
