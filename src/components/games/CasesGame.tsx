import React from 'react';
import { CASES_TABLES, type CaseItem, type CasesDifficulty } from '../../engine/games/cases';
import { useGameRunner } from '../../hooks/useGameRunner';
import { GameBoard, ResultReadout, Segmented } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

const TILE = 88;
const GAP = 8;

export const CasesGame: React.FC = () => {
  const runner = useGameRunner('cases');
  const diff = runner.params.difficulty as CasesDifficulty;
  const table = CASES_TABLES[diff];
  const d = runner.lastRound?.result.detail as { strip: CaseItem[]; winningIndex: number; wonItem: CaseItem } | undefined;
  const strip = d?.strip ?? Array.from({ length: 30 }, (_, i) => table[i % table.length]);
  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        settings={
          <Segmented label="Difficulty" value={diff} onChange={(v) => runner.setParams({ difficulty: v })}
            options={(['easy', 'medium', 'hard', 'expert'] as CasesDifficulty[]).map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '0.00×', sub: `Top prize ${table[table.length - 1].multiplier}×` }} />
        <div className="slide-window">
          <div className="slide-marker" />
          <div key={runner.lastRound?.seq ?? 0} className="slide-reel"
            style={{ transform: d ? `translateX(calc(50% - ${d.winningIndex * (TILE + GAP) + TILE / 2}px))` : 'translateX(0)' }}>
            {strip.map((it, i) => (
              <div key={i} className="slide-tile case-tile" style={{ borderTopColor: it.color, borderColor: d && i === d.winningIndex ? it.color : undefined }}>
                <small style={{ color: it.color }}>{it.label}</small>
                <b>{it.multiplier}×</b>
              </div>
            ))}
          </div>
        </div>
        <div className="payout-strip">
          {table.map((it) => (
            <div key={it.label} className={`payout-chip ${d?.wonItem.label === it.label ? 'active' : ''}`} style={{ borderBottom: `3px solid ${it.color}` }}>
              <div>{it.label} · {(it.weight / 100).toFixed(1)}%</div><div>{it.multiplier}×</div>
            </div>
          ))}
        </div>
      </GameBoard>
    </div>
  );
};
