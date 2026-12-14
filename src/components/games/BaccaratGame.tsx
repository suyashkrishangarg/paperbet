import React from 'react';
import type { PlayingCard } from '../../engine/games/cards';
import { useGameRunner } from '../../hooks/useGameRunner';
import { GameBoard, ResultReadout, Segmented } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';
import { PlayingCardView } from '../shared/PlayingCard';

export const BaccaratGame: React.FC = () => {
  const runner = useGameRunner('baccarat');
  const side = runner.params.side as 'player' | 'banker' | 'tie';
  const d = runner.lastRound?.result.detail as { playerCards: PlayingCard[]; bankerCards: PlayingCard[]; playerScore: number; bankerScore: number; winner: string } | undefined;
  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        settings={
          <Segmented label="Bet on" value={side} onChange={(v) => runner.setParams({ side: v })}
            options={[{ value: 'player', label: 'Player 2×' }, { value: 'banker', label: 'Banker 1.95×' }, { value: 'tie', label: 'Tie 9×' }]} />
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '—', sub: `Betting on ${side}` }} />
        <div className="bacc-table" key={runner.lastRound?.seq ?? 0}>
          {([['Player', d?.playerCards, d?.playerScore, 'player'], ['Banker', d?.bankerCards, d?.bankerScore, 'banker']] as const).map(([label, cards, score, key]) => (
            <div key={key} className={`bacc-side ${d?.winner === key ? 'win' : ''} ${side === key ? 'picked' : ''}`}>
              <div className="bacc-head"><span>{label}</span><b>{score ?? '–'}</b></div>
              <div className="card-row">
                {(cards ?? [null, null]).map((c, i) => <PlayingCardView key={i} card={c} delay={i * 90} />)}
              </div>
            </div>
          ))}
        </div>
      </GameBoard>
    </div>
  );
};
