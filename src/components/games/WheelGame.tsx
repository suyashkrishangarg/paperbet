import React, { useRef } from 'react';
import { getWheelSegments, type WheelRisk, type WheelSegments } from '../../engine/games/wheel';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { GameBoard, ResultReadout, Segmented, SettingSelect } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

const colour = (m: number) => (m === 0 ? '#2b2e38' : m >= 9 ? '#ff5470' : m >= 2 ? '#ffbe4d' : m >= 1.5 ? '#4da3ff' : '#2ee6a6');

export const WheelGame: React.FC = () => {
  const runner = useGameRunner('wheel');
  const animate = useSimulatorStore((s) => s.settings.animations && !s.settings.ultraFast && !s.settings.instant);
  const risk = runner.params.risk as WheelRisk;
  const segments = Number(runner.params.segments) as WheelSegments;
  const wheel = getWheelSegments(segments, risk);
  const seg = 360 / segments;
  const d = runner.lastRound?.result.detail as { segmentIndex: number; multiplier: number } | undefined;
  const turns = useRef(0);
  const lastSeq = useRef(0);
  if (d && runner.lastRound && runner.lastRound.seq !== lastSeq.current) {
    lastSeq.current = runner.lastRound.seq;
    turns.current += 1;
  }
  const rotation = d ? turns.current * 1440 - (d.segmentIndex + 0.5) * seg : 0;
  const unique = [...new Set(wheel)].sort((a, b) => a - b);

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        settings={
          <>
            <Segmented label="Risk" value={risk} onChange={(v) => runner.setParams({ risk: v })}
              options={[{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
            <SettingSelect label="Segments" value={segments} onChange={(v) => runner.setParams({ segments: v })}
              options={[10, 20, 30, 40, 50].map((n) => ({ value: n, label: `${n} segments` }))} />
          </>
        }
      />
      <GameBoard runner={runner}>
        <div className="wheel-wrap">
          <div className="wheel-pointer" />
          <svg viewBox="-110 -110 220 220" className="wheel-svg"
            style={{ transform: `rotate(${rotation}deg)`, transition: animate ? 'transform 0.9s cubic-bezier(0.15, 0.85, 0.2, 1)' : 'none' }}>
            {wheel.map((m, i) => {
              const a0 = ((i * seg - 90) * Math.PI) / 180, a1 = (((i + 1) * seg - 90) * Math.PI) / 180;
              return <path key={i} d={`M 0 0 L ${Math.cos(a0) * 100} ${Math.sin(a0) * 100} A 100 100 0 0 1 ${Math.cos(a1) * 100} ${Math.sin(a1) * 100} Z`} fill={colour(m)} stroke="#121319" strokeWidth="1.5" />;
            })}
            <circle r="68" fill="#121319" stroke="#31343f" strokeWidth="3" />
          </svg>
          <div className="wheel-center"><ResultReadout runner={runner} compact idle={{ value: '0.00×', sub: 'Spin the wheel' }} /></div>
        </div>
        <div className="payout-strip">
          {unique.map((m) => (
            <div key={m} className={`payout-chip ${d?.multiplier === m ? 'active' : ''}`} style={{ borderBottom: `3px solid ${colour(m)}` }}>
              {m}×
            </div>
          ))}
        </div>
      </GameBoard>
    </div>
  );
};
