import { Gem } from 'lucide-react';
import React from 'react';
import { DIAMONDS_PAYTABLE, type DiamondGem } from '../../engine/games/diamonds';
import { useGameRunner } from '../../hooks/useGameRunner';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

export const DiamondsGame: React.FC = () => {
  const runner = useGameRunner('diamonds');
  const d = runner.lastRound?.result.detail as { gems: DiamondGem[]; handName: string } | undefined;
  return (
    <div className="game-shell">
      <GamePanel runner={runner} />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '0.00×', sub: 'Match gems for up to 50×' }} />
        <div className="gem-row" key={runner.lastRound?.seq ?? 0}>
          {(d?.gems ?? Array<null>(5).fill(null)).map((g, i) => (
            <div key={i} className={`gem-slot ${g ? 'filled' : ''}`} style={g ? { borderColor: g.color, boxShadow: `0 0 18px ${g.color}44`, animationDelay: `${i * 60}ms` } : undefined}>
              <Gem size={34} style={{ color: g ? g.color : 'var(--text-dim)' }} />
              <span>{g ? g.name : '—'}</span>
            </div>
          ))}
        </div>
        <div className="payout-strip">
          {DIAMONDS_PAYTABLE.filter((r) => r.multiplier > 0).map((r) => (
            <div key={r.name} className={`payout-chip ${d?.handName === r.name ? 'active' : ''}`}>
              <div>{r.name}</div><div>{r.multiplier}×</div>
            </div>
          ))}
        </div>
      </GameBoard>
    </div>
  );
};
