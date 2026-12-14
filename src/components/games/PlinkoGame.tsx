import React, { useEffect, useRef } from 'react';
import { getPlinkoMultipliers, type PlinkoRisk, type PlinkoRows } from '../../engine/games/plinko';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { GameBoard, ResultReadout, Segmented, SettingSelect } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

interface Ball { directions: (0 | 1)[]; start: number; dur: number }

export const PlinkoGame: React.FC = () => {
  const runner = useGameRunner('plinko');
  const animate = useSimulatorStore((s) => s.settings.animations && !s.settings.ultraFast && !s.settings.instant);
  const rows = Number(runner.params.rows) as PlinkoRows;
  const risk = runner.params.risk as PlinkoRisk;
  const mults = getPlinkoMultipliers(rows, risk);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const balls = useRef<Ball[]>([]);
  const d = runner.lastRound?.result.detail as { directions: (0 | 1)[]; bucketIndex: number } | undefined;

  useEffect(() => {
    if (d && animate) balls.current.push({ directions: d.directions, start: performance.now(), dur: 900 + rows * 45 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runner.lastRound?.seq]);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvasRef.current;
      const ctx = c?.getContext('2d');
      if (c && ctx) {
        const w = c.width, h = c.height, topY = 24, botY = h - 18;
        const rowGap = (botY - topY) / rows;
        const colGap = Math.min(34, (w - 40) / (rows + 2));
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = '#d9dbe3';
        for (let r = 0; r < rows; r++) {
          const n = r + 3, y = topY + r * rowGap, x0 = w / 2 - ((n - 1) * colGap) / 2;
          for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.arc(x0 + i * colGap, y, 3, 0, Math.PI * 2); ctx.fill(); }
        }
        const now = performance.now();
        balls.current = balls.current.filter((b) => now - b.start < b.dur + 200);
        for (const b of balls.current) {
          const p = Math.min(1, (now - b.start) / b.dur);
          const exact = p * rows, rf = Math.min(rows - 1, Math.floor(exact)), frac = exact - rf;
          let rights = 0; for (let i = 0; i < rf; i++) rights += b.directions[i];
          const xFor = (ri: number, rc: number) => w / 2 + (rc - ri / 2) * colGap;
          const x = xFor(rf, rights) + (xFor(rf + 1, rights + b.directions[rf]) - xFor(rf, rights)) * frac;
          const y = topY + exact * rowGap - Math.sin(frac * Math.PI) * 5 - 6;
          ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
          ctx.fillStyle = '#f4f5f7'; ctx.shadowColor = 'rgba(46, 230, 166, 0.7)'; ctx.shadowBlur = 12; ctx.fill(); ctx.shadowBlur = 0;
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [rows]);

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        settings={
          <>
            <Segmented label="Risk" value={risk} onChange={(v) => runner.setParams({ risk: v })}
              options={[{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
            <SettingSelect label="Rows" value={rows} onChange={(v) => runner.setParams({ rows: v })}
              options={[8, 9, 10, 11, 12, 13, 14, 15, 16].map((r) => ({ value: r, label: `${r} rows` }))} />
          </>
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '0.00×', sub: `Max ${mults[0]}× on the edges` }} />
        <div className="plinko-wrap">
          <canvas ref={canvasRef} width={640} height={330} className="plinko-canvas" />
          <div className="plinko-buckets" style={{ gridTemplateColumns: `repeat(${mults.length}, minmax(0, 1fr))` }}>
            {mults.map((m, i) => (
              <div key={i} className={`plinko-bucket ${d?.bucketIndex === i ? 'hit' : ''} ${m >= 10 ? 'hot' : m >= 2 ? 'warm' : m >= 1 ? 'mild' : 'cold'}`}>
                {m}×
              </div>
            ))}
          </div>
        </div>
      </GameBoard>
    </div>
  );
};
