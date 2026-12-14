import React from 'react';
import { getRouletteColor, type RouletteBetKey, type RouletteBetMap } from '../../engine/games/roulette';
import { useGameRunner } from '../../hooks/useGameRunner';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

const ROWS = [3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 2, 5, 8, 11, 14, 17, 20, 23, 26, 29, 32, 35, 1, 4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34];
const OUTSIDE: [RouletteBetKey, string][] = [['low', '1–18'], ['even', 'Even'], ['red', 'Red'], ['black', 'Black'], ['odd', 'Odd'], ['high', '19–36']];
const DOZENS: [RouletteBetKey, string][] = [['dozen1', '1st 12'], ['dozen2', '2nd 12'], ['dozen3', '3rd 12']];

export const RouletteGame: React.FC = () => {
  const runner = useGameRunner('roulette');
  const bets = (runner.params.bets ?? {}) as RouletteBetMap;
  const total = Object.values(bets).reduce<number>((s, v) => s + (v ?? 0), 0);
  const d = runner.lastRound?.result.detail as { pocket: number; color: string } | undefined;

  const add = (k: RouletteBetKey, e: React.MouseEvent) => {
    if (runner.running) return;
    const next = { ...bets };
    const cur = next[k] ?? 0;
    if (e.shiftKey || e.button === 2) { if (cur <= 1) delete next[k]; else next[k] = cur - 1; }
    else next[k] = cur + 1;
    runner.setParams({ bets: next });
  };
  const chip = (k: RouletteBetKey) => (bets[k] ? <span className="rl-chip">{Math.round(((bets[k] ?? 0) / total) * 100)}%</span> : null);
  const won = (k: RouletteBetKey) => d && bets[k] && runner.lastRound!.result.payoutMult > 0 && isWinning(k, d.pocket);

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        settings={
          <div className="field-row-2">
            <button type="button" className="sec-btn sm" onClick={() => runner.setParams({ bets: {} })}>Clear chips</button>
            <button type="button" className="sec-btn sm" onClick={() => runner.setParams({ bets: { red: 1 } })}>Red only</button>
          </div>
        }
        autoNote="Your stake is split across the chips on the felt in the shown percentages. Shift-click removes a chip."
      />
      <GameBoard runner={runner}>
        <div className="rl-top">
          <div className={`rl-ball ${d ? d.color : ''}`} key={runner.lastRound?.seq ?? 0}>{d ? d.pocket : '–'}</div>
          <ResultReadout runner={runner} compact idle={{ value: '0.00×', sub: total ? `${Object.keys(bets).length} bets on the felt` : 'Click the felt to place chips' }} />
        </div>
        <div className="rl-felt" onContextMenu={(e) => e.preventDefault()}>
          <button type="button" className={`rl-zero ${bets['straight:0'] ? 'on' : ''} ${d?.pocket === 0 ? 'landed' : ''}`} onMouseDown={(e) => add('straight:0', e)}>0{chip('straight:0')}</button>
          <div className="rl-grid">
            {ROWS.map((n) => {
              const k = `straight:${n}` as RouletteBetKey;
              return (
                <button key={n} type="button" onMouseDown={(e) => add(k, e)}
                  className={`rl-num ${getRouletteColor(n)} ${bets[k] ? 'on' : ''} ${d?.pocket === n ? 'landed' : ''}`}>
                  {n}{chip(k)}
                </button>
              );
            })}
          </div>
        </div>
        <div className="rl-outside three">
          {DOZENS.map(([k, l]) => <button key={k} type="button" className={`rl-out ${bets[k] ? 'on' : ''} ${won(k) ? 'win' : ''}`} onMouseDown={(e) => add(k, e)}>{l}{chip(k)}</button>)}
        </div>
        <div className="rl-outside">
          {OUTSIDE.map(([k, l]) => <button key={k} type="button" className={`rl-out ${k} ${bets[k] ? 'on' : ''} ${won(k) ? 'win' : ''}`} onMouseDown={(e) => add(k, e)}>{l}{chip(k)}</button>)}
        </div>
      </GameBoard>
    </div>
  );
};

function isWinning(k: RouletteBetKey, pocket: number): boolean {
  if (pocket === 0) return false;
  const red = getRouletteColor(pocket) === 'red';
  switch (k) {
    case 'red': return red; case 'black': return !red; case 'even': return pocket % 2 === 0; case 'odd': return pocket % 2 === 1;
    case 'low': return pocket <= 18; case 'high': return pocket >= 19;
    case 'dozen1': return pocket <= 12; case 'dozen2': return pocket > 12 && pocket <= 24; case 'dozen3': return pocket > 24;
    default: return false;
  }
}
