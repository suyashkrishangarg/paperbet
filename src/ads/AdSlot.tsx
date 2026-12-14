import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { usePremium } from '../premium/usePremium';
import { AD_SIZES, ADSENSE_CLIENT, aadsUnit, adHtml, adPreview, adSlotId, adSourceFor, loadAdProvider, placementEnabled, type AdPlacement } from './config';

const isMobile = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;

/**
 * One ad placement. Reserves its size up front (no layout shift), loads only when scrolled near,
 * and is labelled "Advertisement" as ad networks require.
 */
export const AdSlot: React.FC<{ placement: AdPlacement; className?: string }> = ({ placement, className }) => {
  usePremium((s) => s.passExp); // re-render when a Pro pass turns ads off
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [mobile] = useState(isMobile);
  const [w, h] = mobile ? AD_SIZES[placement].mobile : AD_SIZES[placement].desktop;
  const enabled = placementEnabled(placement) && w > 0;
  const source = adSourceFor(placement);

  useEffect(() => {
    if (!enabled || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [enabled]);

  useEffect(() => {
    if (!visible || adPreview || source !== 'adsense') return;
    loadAdProvider();
    try {
      ((window as unknown as { adsbygoogle: unknown[] }).adsbygoogle ||= []).push({});
    } catch { /* ad blocked or not ready */ }
  }, [visible, source]);

  if (!enabled) return null;
  return (
    <div ref={ref} className={`ad-slot ad-${placement} ${className ?? ''}`} style={{ minHeight: h + 16 }}>
      <span className="ad-label">Advertisement</span>
      {visible && (adPreview ? (
        <div className="ad-preview" style={{ width: w, height: h }}>{placement} · {w}×{h}</div>
      ) : source === 'adsense' ? (
        <ins className="adsbygoogle" style={{ display: 'inline-block', width: w, height: h }} data-ad-client={ADSENSE_CLIENT} data-ad-slot={adSlotId(placement)} />
      ) : source === 'aads' ? (
        <iframe title="Advertisement" data-aa={aadsUnit(placement)} src={`https://acceptable.a-ads.com/${aadsUnit(placement)}/?size=Adaptive`}
          width={w} height={h} scrolling="no" style={{ border: 0, padding: 0, overflow: 'hidden', background: 'transparent', display: 'block', margin: '0 auto' }} />
      ) : (
        <iframe title="Advertisement" width={w} height={h} scrolling="no" style={{ border: 0 }}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-same-origin"
          srcDoc={`<!DOCTYPE html><html><body style="margin:0">${adHtml(placement)}</body></html>`} />
      ))}
    </div>
  );
};

/** Sticky bottom banner on phones (320×50, well under the 30% screen limit). Dismissible. */
export const MobileAnchorAd: React.FC = () => {
  const [closed, setClosed] = useState(false);
  usePremium((s) => s.passExp);
  if (closed || !isMobile() || !placementEnabled('mobile-anchor')) return null;
  return (
    <div className="ad-anchor">
      <button type="button" className="ad-anchor-x" aria-label="Close ad" onClick={() => setClosed(true)}><X size={14} /></button>
      <AdSlot placement="mobile-anchor" />
    </div>
  );
};
