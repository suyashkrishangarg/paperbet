import { Bomb, Gem } from 'lucide-react';
import React, { useState } from 'react';
import { generateMineBoard, getMinesMultiplier, MINES_GRID_SIZE } from '../../engine/games/mines';
import { formatINR, round8 } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCashout, sfxGem, sfxMine } from '../../utils/sound';
import { GameBoard, ResultReadout, SettingSelect } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

type Phase = 'idle' | 'playing' | 'busted' | 'cashed';

export const MinesGame: React.FC = () => {
  const runner = useGameRunner('mines');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const mineCount = Number(runner.params.mines) || 3;
  const tiles: number[] = runner.params.tiles ?? [];
  const isAuto = runner.mode !== 'manual';

  const [phase, setPhase] = useState<Phase>('idle');
  const [bet, setBet] = useState(0);
  const [mines, setMines] = useState<Set<number>>(new Set());
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [hit, setHit] = useState<number | null>(null);

  const gems = phase === 'busted' ? 0 : revealed.size;
  const curMult = gems > 0 ? getMinesMultiplier(mineCount, gems) : 1;
  const nextMult = getMinesMultiplier(mineCount, revealed.size + 1);

  const start = () => {
    const st = useSimulatorStore.getState();
    const b = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (b > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(b, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    setBalance(round8(st.balance - b));
    setMines(new Set(generateMineBoard({ serverSeed: st.seeds.serverSeed, clientSeed: st.seeds.clientSeed, nonce: st.seeds.nonce }, mineCount)));
    setBet(b); setRevealed(new Set()); setHit(null); setPhase('playing');
  };

  const finish = (won: boolean, count: number) => {
    const mult = won ? getMinesMultiplier(mineCount, count) : 0;
    setBalance(round8(useSimulatorStore.getState().balance + bet));
    recordSingleOutcome({
      gameId: 'mines', bet, payout: round8(bet * mult), multiplier: mult, won,
      outcome: won ? `${count} gems ${mult}×` : 'Mine', targetLabel: `${mineCount} mines`,
      note: won ? `Cashed out @ ${mult}×` : 'Hit a mine',
    });
    runner.pushLastRound({ payoutMult: mult, won, outcome: won ? `${count} gems` : 'Mine', value: mult }, bet);
  };

  const reveal = (i: number) => {
    if (phase !== 'playing' || revealed.has(i)) return;
    if (mines.has(i)) { sfxMine(); setHit(i); setPhase('busted'); finish(false, revealed.size); return; }
    sfxGem();
    const next = new Set(revealed); next.add(i); setRevealed(next);
    if (next.size === MINES_GRID_SIZE - mineCount) { sfxCashout(); setPhase('cashed'); finish(true, next.size); }
  };

  const cashout = () => {
    if (phase !== 'playing' || revealed.size === 0) return;
    sfxCashout(); setPhase('cashed'); finish(true, revealed.size);
  };

  const toggleAutoTile = (i: number) => {
    if (runner.running) return;
    const next = tiles.includes(i) ? tiles.filter((t) => t !== i) : tiles.length >= MINES_GRID_SIZE - mineCount ? tiles : [...tiles, i];
    runner.setParams({ tiles: next });
  };

  // Board contents: manual round, or the last auto round on top of the selected tiles.
  const auto = runner.lastRound?.result.detail as { mines: number[]; tiles: number[]; hit?: number } | undefined;
  const showAutoResult = isAuto && auto && runner.lastRound;
  const autoMines = new Set(showAutoResult ? auto!.mines : []);

  const cell = (i: number) => {
    if (isAuto) {
      const sel = tiles.includes(i);
      const reveal = showAutoResult;
      const cls = reveal ? (autoMines.has(i) ? (sel ? 'mine' : 'mine dim') : sel ? 'gem' : 'gem dim') : sel ? 'selected' : '';
      const icon = reveal ? (autoMines.has(i) ? <Bomb size={sel ? 22 : 18} /> : <Gem size={sel ? 24 : 18} />) : null;
      return <button key={i} type="button" className={`mine-tile ${cls}`} disabled={runner.running} onClick={() => toggleAutoTile(i)} aria-pressed={sel}>{icon}</button>;
    }
    const over = phase === 'busted' || phase === 'cashed';
    let cls = '', icon: React.ReactNode = null;
    if (revealed.has(i)) { cls = 'gem'; icon = <Gem size={24} />; }
    else if (over && mines.has(i)) { cls = hit === i ? 'mine' : 'mine dim'; icon = <Bomb size={20} />; }
    else if (over) { cls = 'gem dim'; icon = <Gem size={18} />; }
    return <button key={i} type="button" className={`mine-tile ${cls}`} disabled={phase !== 'playing' || revealed.has(i)} onClick={() => reveal(i)}>{icon}</button>;
  };

  const autoMult = tiles.length ? getMinesMultiplier(mineCount, tiles.length) : 0;

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={phase === 'playing'}
        settings={
          <fieldset className="panel-settings" disabled={phase === 'playing'}>
            <SettingSelect label="Mines" hint={`${25 - mineCount} gems`} value={mineCount}
              onChange={(v) => runner.setParams({ mines: v, tiles: tiles.slice(0, 25 - v) })}
              options={Array.from({ length: 24 }, (_, i) => ({ value: i + 1, label: `${i + 1} ${i ? 'mines' : 'mine'}` }))} />
          </fieldset>
        }
        autoNote={<>Select the tiles to reveal on the board ({tiles.length} selected → <b>{autoMult ? `${autoMult}×` : '—'}</b> if all are gems).</>}
        manual={
          phase === 'playing' ? (
            <>
              <button type="button" className="sec-btn" onClick={() => {
                const avail = Array.from({ length: 25 }, (_, i) => i).filter((i) => !revealed.has(i));
                reveal(avail[Math.floor(Math.random() * avail.length)]);
              }}>Pick random tile</button>
              <button type="button" className="primary-btn" disabled={revealed.size === 0} onClick={cashout}>
                Cash out {revealed.size ? formatINR(round8(bet * curMult), sym) : ''}
              </button>
            </>
          ) : (
            <button type="button" className="primary-btn" onClick={start}>Bet</button>
          )
        }
      />
      <GameBoard runner={runner}>
        {isAuto ? (
          <ResultReadout runner={runner} compact idle={{ value: autoMult ? `${autoMult}×` : '—', sub: tiles.length ? `${tiles.length} tiles selected` : 'Select tiles to auto-reveal' }} />
        ) : phase === 'playing' ? (
          <div className="dice-readout compact">
            <div className="dice-readout-roll">{curMult.toFixed(2)}×</div>
            <div className="dice-readout-delta">{revealed.size} gems · next tile {nextMult}×</div>
          </div>
        ) : (
          <ResultReadout runner={runner} compact idle={{ value: '1.00×', sub: 'Press Bet, then uncover gems and cash out before a mine' }} />
        )}
        <div className="mines-grid">{Array.from({ length: MINES_GRID_SIZE }, (_, i) => cell(i))}</div>
      </GameBoard>
    </div>
  );
};
