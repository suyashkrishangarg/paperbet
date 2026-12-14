import React from 'react';
import { getKenoPaytable, type KenoRisk } from '../../engine/games/keno';
import { useGameRunner } from '../../hooks/useGameRunner';
import { GameBoard, ResultReadout, SettingSelect } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

export const KenoGame: React.FC = () => {
  const runner = useGameRunner('keno');
  const picks: number[] = runner.params.picks ?? [];
  const risk = runner.params.risk as KenoRisk;
  const d = runner.lastRound?.result.detail as { drawn: number[]; hits: number[] } | undefined;
  const drawn = new Set(d?.drawn ?? []);
  const picked = new Set(picks);
  const paytable = picks.length ? getKenoPaytable(risk, picks.length) : [];

  const toggle = (n: number) => {
    if (runner.running) return;
    const next = picked.has(n) ? picks.filter((x) => x !== n) : picks.length >= 10 ? picks : [...picks, n];
    runner.setParams({ picks: next });
  };
  const autoPick = () => {
    const pool = Array.from({ length: 40 }, (_, i) => i + 1);
    const out: number[] = [];
    const count = picks.length || 10;
    while (out.length < count) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    runner.setParams({ picks: out.sort((a, b) => a - b) });
  };

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        settings={
          <>
            <SettingSelect label="Risk" value={risk} onChange={(v) => runner.setParams({ risk: v })}
              options={(['classic', 'low', 'medium', 'high'] as KenoRisk[]).map((r) => ({ value: r, label: r[0].toUpperCase() + r.slice(1) }))} />
            <div className="field-row-2">
              <button type="button" className="sec-btn sm" onClick={autoPick}>Auto pick</button>
              <button type="button" className="sec-btn sm" onClick={() => runner.setParams({ picks: [] })}>Clear</button>
            </div>
          </>
        }
        autoNote="Auto and Strategy play the tiles selected on the board."
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: `${picks.length}/10`, sub: 'Pick 1–10 numbers, 10 are drawn each round' }} />
        <div className="keno-grid">
          {Array.from({ length: 40 }, (_, i) => i + 1).map((n) => {
            const cls = picked.has(n) && drawn.has(n) ? 'hit' : picked.has(n) ? 'picked' : drawn.has(n) ? 'miss-drawn' : '';
            return <button key={n} type="button" className={`keno-tile ${cls}`} onClick={() => toggle(n)} aria-pressed={picked.has(n)}>{n}</button>;
          })}
        </div>
        <div className="payout-strip">
          {paytable.length === 0 ? (
            <span className="hint">Select tiles to see the payout table.</span>
          ) : (
            paytable.map((m, h) => (
              <div key={h} className={`payout-chip ${d && d.hits.length === h ? 'active' : ''}`}>
                <div>{h} hits</div><div>{m}×</div>
              </div>
            ))
          )}
        </div>
      </GameBoard>
    </div>
  );
};
