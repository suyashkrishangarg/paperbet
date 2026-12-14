import React, { useEffect, useRef, useState } from 'react';
import { downsamplePreserveExtremes, formatINR } from '../../engine/math';
import type { ProfitPoint } from '../../engine/types';
import { useSimulatorStore } from '../../store/useSimulatorStore';

interface ProfitCurveCanvasProps {
  points: ProfitPoint[];
  height?: number;
  interactiveTooltip?: boolean;
}

interface CoordPoint {
  x: number;
  y: number;
  data: ProfitPoint;
}

export const ProfitCurveCanvas: React.FC<ProfitCurveCanvasProps> = ({
  points,
  interactiveTooltip = true,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const coordsRef = useRef<CoordPoint[]>([]);
  const currencySymbol = useSimulatorStore((s) => s.settings.currencySymbol);
  const [tooltip, setTooltip] = useState<{ html: string } | null>(null);

  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap || document.hidden) return;

      const dpr = window.devicePixelRatio || 1;
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w === 0 || h === 0) return;

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      let minV = 0;
      let maxV = 0;
      for (let i = 0; i < points.length; i++) {
        const v = points[i].profit;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      const rawMin = minV;
      const rawMax = maxV;
      if (maxV - minV < 1e-9) {
        minV = -1;
        maxV = 1;
      } else {
        const pad = (maxV - minV) * 0.14;
        minV -= pad;
        maxV += pad;
      }

      const padX = 10;
      const padY = 12;
      const plotW = Math.max(1, w - padX * 2);
      const plotH = Math.max(1, h - padY * 2);
      const valToY = (v: number) => padY + ((maxV - v) / (maxV - minV)) * plotH;
      const zeroY = valToY(0);

      ctx.save();
      ctx.strokeStyle = 'rgba(46, 51, 64, 0.35)';
      ctx.lineWidth = 1;
      for (let g = 1; g <= 3; g++) {
        const gy = padY + (plotH * g) / 4;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(170, 176, 190, 0.42)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, zeroY);
      ctx.lineTo(w, zeroY);
      ctx.stroke();
      ctx.restore();

      if (points.length <= 1) {
        ctx.fillStyle = '#8c8f9b';
        ctx.font = '600 12px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Place a bet to plot profit curve', w / 2, zeroY - 12);
        coordsRef.current = [];
        return;
      }

      const drawPts = downsamplePreserveExtremes(points, Math.max(120, Math.floor(plotW)));
      const maxBetNum = Math.max(1, drawPts[drawPts.length - 1].betNum);
      const coords: CoordPoint[] = drawPts.map((p) => ({
        x: padX + (p.betNum / maxBetNum) * plotW,
        y: valToY(p.profit),
        data: p,
      }));
      coordsRef.current = coords;

      const drawBand = (isPos: boolean) => {
        ctx.save();
        ctx.beginPath();
        if (isPos) ctx.rect(0, 0, w, zeroY);
        else ctx.rect(0, zeroY, w, h - zeroY);
        ctx.clip();

        ctx.beginPath();
        ctx.moveTo(coords[0].x, zeroY);
        for (const c of coords) ctx.lineTo(c.x, c.y);
        ctx.lineTo(coords[coords.length - 1].x, zeroY);
        ctx.closePath();
        ctx.fillStyle = isPos ? 'rgba(46, 230, 166, 0.22)' : 'rgba(255, 84, 112, 0.24)';
        ctx.fill();

        ctx.beginPath();
        coords.forEach((c, i) => {
          if (i === 0) ctx.moveTo(c.x, c.y);
          else ctx.lineTo(c.x, c.y);
        });
        ctx.strokeStyle = isPos ? '#2ee6a6' : '#ff5470';
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      };

      drawBand(true);
      drawBand(false);

      ctx.save();
      ctx.font = '600 10px Inter, sans-serif';
      ctx.fillStyle = 'rgba(170, 176, 190, 0.72)';
      ctx.textAlign = 'right';
      ctx.fillText('+' + formatINR(Math.max(0, rawMax), currencySymbol), w - 6, 12);
      if (rawMin < 0) ctx.fillText(formatINR(rawMin, currencySymbol), w - 6, h - 5);
      ctx.restore();

      const last = coords[coords.length - 1];
      ctx.beginPath();
      ctx.arc(last.x, last.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = last.data.profit >= 0 ? '#2ee6a6' : '#ff5470';
      ctx.fill();
    };

    const raf = requestAnimationFrame(draw);
    const ro = new ResizeObserver(draw);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [points, currencySymbol]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!interactiveTooltip || !coordsRef.current.length || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    let closest = coordsRef.current[0];
    let minD = Math.abs(mx - closest.x);
    for (let i = 1; i < coordsRef.current.length; i++) {
      const d = Math.abs(mx - coordsRef.current[i].x);
      if (d < minD) {
        minD = d;
        closest = coordsRef.current[i];
      }
    }
    const d = closest.data;
    const rollStr = d.roll !== null ? ` · Roll ${d.roll.toFixed(2)}` : '';
    const color = d.profit >= 0 ? 'var(--green)' : 'var(--red)';
    setTooltip({
      html: `Bet #${d.betNum}${rollStr} · <b style="color:${color}">${d.profit > 0 ? '+' : ''}${formatINR(d.profit, currencySymbol)}</b>`,
    });
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTooltip(null)}
      />
      {tooltip && (
        <div
          className="ls-tooltip"
          style={{ display: 'block' }}
          dangerouslySetInnerHTML={{ __html: tooltip.html }}
        />
      )}
    </div>
  );
};
