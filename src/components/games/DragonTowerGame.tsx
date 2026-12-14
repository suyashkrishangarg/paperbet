import { Egg, Flame, Skull } from 'lucide-react';
import React, { useState } from 'react';
import { generateTowerRows, getTowerMultiplier, TOWER_CONFIG, TOWER_LEVELS, type TowerDifficulty } from '../../engine/games/dragonTower';
import { formatINR, round8 } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCashout, sfxGem, sfxMine } from '../../utils/sound';
import { GameBoard, ResultReadout, SettingSelect } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

type Phase = 'idle' | 'playing' | 'lost' | 'won';

export const DragonTowerGame: React.FC = () => {
  const runner = useGameRunner('dragonTower');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const diff = runner.params.difficulty as TowerDifficulty;
  const cfg = TOWER_CONFIG[diff];
  const levels = Number(runner.params.levels) || 1;
  const picks: number[] = Array.isArray(runner.params.picks) && runner.params.picks.length ? runner.params.picks : new Array(levels).fill(runner.params.column ?? 0);
  const isAuto = runner.mode !== 'manual';

  const [phase, setPhase] = useState<Phase>('idle');
  const [bet, setBet] = useState(0);
  const [rows, setRows] = useState<number[][]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const cleared = phase === 'lost' ? picked.length - 1 : picked.length;

  const start = () => {
    const st = useSimulatorStore.getState();
    const b = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (b > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(b, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    setBalance(round8(st.balance - b));
    setRows(generateTowerRows({ serverSeed: st.seeds.serverSeed, clientSeed: st.seeds.clientSeed, nonce: st.seeds.nonce }, diff));
    setBet(b); setPicked([]); setPhase('playing');
  };

  const settle = (won: boolean, lvl: number) => {
    const mult = won ? getTowerMultiplier(diff, lvl) : 0;
    setBalance(round8(useSimulatorStore.getState().balance + bet));
    recordSingleOutcome({ gameId: 'dragonTower', bet, payout: round8(bet * mult), multiplier: mult, won,
      outcome: won ? `Lvl ${lvl} ${mult}×` : `Fell @ ${lvl + 1}`, targetLabel: cfg.label, note: won ? `Cashed out @ ${mult}×` : 'Hit a skull' });
    runner.pushLastRound({ payoutMult: mult, won, outcome: won ? `Level ${lvl}` : `Fell at ${lvl + 1}`, value: mult }, bet);
  };

  const pick = (lvl: number, col: number) => {
    if (isAuto) {
      if (runner.running) return;
      const next = picks.slice(0, Math.max(levels, lvl + 1));
      for (let i = 0; i < lvl; i++) if (next[i] === undefined) next[i] = 0;
      if (lvl === levels - 1 && next[lvl] === col && levels > 1) { runner.setParams({ picks: next.slice(0, lvl), levels: lvl }); return; }
      next[lvl] = col;
      runner.setParams({ picks: next.slice(0, Math.max(levels, lvl + 1)), levels: Math.max(levels, lvl + 1) });
      return;
    }
    if (phase !== 'playing' || lvl !== picked.length) return;
    const nextPicked = [...picked, col];
    setPicked(nextPicked);
    if (!rows[lvl].includes(col)) { sfxMine(); setPhase('lost'); settle(false, lvl); return; }
    sfxGem();
    if (nextPicked.length >= TOWER_LEVELS) { sfxCashout(); setPhase('won'); settle(true, TOWER_LEVELS); }
  };

  const auto = runner.lastRound?.result.detail as { rows: number[][]; picks: number[]; cleared: number } | undefined;
  const showAuto = isAuto && auto;

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={phase === 'playing'}
        settings={
          <fieldset className="panel-settings" disabled={phase === 'playing'}>
            <SettingSelect label="Difficulty" value={diff} onChange={(v) => runner.setParams({ difficulty: v, picks: [], column: 0 })}
              options={(Object.keys(TOWER_CONFIG) as TowerDifficulty[]).map((k) => ({ value: k, label: TOWER_CONFIG[k].label }))} />
          </fieldset>
        }
        autoNote={<>Click one egg per row on the board to set the path. {levels} level{levels > 1 ? 's' : ''} → <b>{getTowerMultiplier(diff, levels)}×</b></>}
        manual={
          phase === 'playing' ? (
            <button type="button" className="primary-btn" disabled={picked.length === 0} onClick={() => { sfxCashout(); setPhase('won'); settle(true, picked.length); }}>
              Cash out {picked.length ? formatINR(round8(bet * getTowerMultiplier(diff, picked.length)), sym) : ''}
            </button>
          ) : (
            <button type="button" className="primary-btn" onClick={start}>Bet</button>
          )
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '1.00×', sub: isAuto ? `Climbing ${levels} levels` : 'Pick one safe egg per level' }} />
        <div className="tower">
          {Array.from({ length: TOWER_LEVELS }, (_, lvl) => {
            const mult = getTowerMultiplier(diff, lvl + 1);
            const current = !isAuto && phase === 'playing' && lvl === picked.length;
            const autoRow = isAuto && lvl < levels;
            return (
              <div key={lvl} className={`tower-row ${current ? 'current' : ''} ${autoRow ? 'planned' : ''}`} style={{ gridTemplateColumns: `64px repeat(${cfg.cols}, 1fr)` }}>
                <span className="tower-mult">{mult}×</span>
                {Array.from({ length: cfg.cols }, (_, col) => {
                  let cls = '', icon: React.ReactNode = null;
                  if (isAuto) {
                    const sel = lvl < levels && picks[lvl] === col;
                    if (showAuto && lvl < levels) {
                      const safe = auto!.rows[lvl]?.includes(col);
                      if (sel) { cls = safe && lvl < auto!.cleared + 1 ? 'safe picked' : lvl <= auto!.cleared ? 'boom' : 'picked'; icon = safe ? <Flame size={16} /> : <Skull size={16} />; }
                      else if (lvl <= auto!.cleared) { cls = safe ? 'safe' : ''; icon = safe ? <Flame size={14} /> : <Skull size={13} />; }
                    } else if (sel) { cls = 'picked'; icon = <Egg size={16} />; }
                  } else {
                    const reveal = phase === 'lost' || phase === 'won' || lvl < picked.length;
                    const isPick = picked[lvl] === col;
                    const safe = rows[lvl]?.includes(col);
                    if (reveal && rows.length) {
                      if (isPick && !safe) { cls = 'boom'; icon = <Skull size={16} />; }
                      else if (safe) { cls = isPick ? 'safe picked' : 'safe'; icon = <Flame size={isPick ? 16 : 14} />; }
                      else icon = <Skull size={13} />;
                    }
                  }
                  return (
                    <button key={col} type="button" className={`tower-cell ${cls}`} disabled={isAuto ? runner.running : !current}
                      onClick={() => pick(lvl, col)}>{icon}</button>
                  );
                })}
              </div>
            );
          })}
        </div>
        {!isAuto && cleared > 0 && phase === 'playing' && <div className="board-hint">Level {cleared} cleared · next {getTowerMultiplier(diff, cleared + 1)}×</div>}
      </GameBoard>
    </div>
  );
};
