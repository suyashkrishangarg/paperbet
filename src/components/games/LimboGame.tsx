import React from 'react';
import { limboWinChance } from '../../engine/games/limbo';
import { useGameRunner } from '../../hooks/useGameRunner';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel, profitOnWin } from '../shared/GamePanel';
import { TargetChanceBar } from '../shared/TargetChanceBar';

export const LimboGame: React.FC = () => {
  const runner = useGameRunner('limbo');
  const target = Number(runner.params.target) || 2;

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        settings={<ProfitLine bet={runner.betAmount} mult={target} />}
      />
      <GameBoard runner={runner}>
        <ResultReadout
          runner={runner}
          format={(v) => `${v.toFixed(2)}×`}
          idle={{ value: '1.00×', sub: `Win if the result reaches ${target.toFixed(2)}× (${limboWinChance(target).toFixed(2)}% chance)` }}
        />
        <TargetChanceBar runner={runner} paramKey="target" label="Target multiplier" disabled={runner.running} />
      </GameBoard>
    </div>
  );
};

export const ProfitLine: React.FC<{ bet: string; mult: number }> = ({ bet, mult }) => (
  <div className="field-group">
    <div className="field-header"><span>Profit on win</span></div>
    <div className="input-box readonly">
      <input type="text" readOnly value={profitOnWin(bet, mult)} />
    </div>
  </div>
);
