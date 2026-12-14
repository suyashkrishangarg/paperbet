import React from 'react';
import { useGameRunner } from '../../hooks/useGameRunner';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';
import { TargetChanceBar } from '../shared/TargetChanceBar';
import { ProfitLine } from './LimboGame';

const TILE = 88;
const GAP = 8;

export const SlideGame: React.FC = () => {
  const runner = useGameRunner('slide');
  const target = Number(runner.params.target) || 2;
  const d = runner.lastRound?.result.detail as { reelStrip: number[]; winningIndex: number } | undefined;
  const reel = d?.reelStrip ?? Array.from({ length: 30 }, (_, i) => [1.2, 2, 1.5, 3.4, 1.1, 5, 1.8][i % 7]);
  const won = runner.lastRound?.result.won;

  return (
    <div className="game-shell">
      <GamePanel runner={runner} settings={<ProfitLine bet={runner.betAmount} mult={target} />} />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact format={(v) => `${v.toFixed(2)}×`}
          idle={{ value: '—', sub: `Win if the reel stops on ${target.toFixed(2)}× or higher` }} />
        <div className="slide-window">
          <div className="slide-marker" />
          <div
            key={runner.lastRound?.seq ?? 0}
            className="slide-reel"
            style={{ transform: d ? `translateX(calc(50% - ${d.winningIndex * (TILE + GAP) + TILE / 2}px))` : 'translateX(0)' }}
          >
            {reel.map((m, idx) => (
              <div key={idx} className={`slide-tile ${d && idx === d.winningIndex ? (won ? 'win' : 'loss') : ''} ${m >= target ? 'hot' : ''}`}>
                {m.toFixed(2)}×
              </div>
            ))}
          </div>
        </div>
        <TargetChanceBar runner={runner} paramKey="target" label="Target multiplier" disabled={runner.running} />
      </GameBoard>
    </div>
  );
};
