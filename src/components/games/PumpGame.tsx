import React, { useState } from 'react';
import { generatePumpPopSet, getPumpMultiplier, PUMP_CONFIG, PUMP_POOL_SIZE, type PumpDifficulty } from '../../engine/games/pump';
import { formatINR, round8 } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCashout, sfxGem, sfxPop } from '../../utils/sound';
import { GameBoard, ResultReadout, Segmented, SettingNumber } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

type Phase = 'idle' | 'playing' | 'popped' | 'cashed';

export const PumpGame: React.FC = () => {
  const runner = useGameRunner('pump');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const diff = runner.params.difficulty as PumpDifficulty;
  const maxSafe = PUMP_POOL_SIZE - PUMP_CONFIG[diff].pops;
  const autoPumps = Math.min(maxSafe, Number(runner.params.pumps) || 1);
  const isAuto = runner.mode !== 'manual';

  const [phase, setPhase] = useState<Phase>('idle');
  const [bet, setBet] = useState(0);
  const [pops, setPops] = useState<Set<number>>(new Set());
  const [pumps, setPumps] = useState(0);
  const mult = getPumpMultiplier(diff, pumps);

  const start = () => {
    const st = useSimulatorStore.getState();
    const b = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (b > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(b, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    setBalance(round8(st.balance - b));
    setPops(generatePumpPopSet({ serverSeed: st.seeds.serverSeed, clientSeed: st.seeds.clientSeed, nonce: st.seeds.nonce }, diff));
    setBet(b); setPumps(0); setPhase('playing');
  };
  const settle = (won: boolean, n: number) => {
    const m = won ? getPumpMultiplier(diff, n) : 0;
    setBalance(round8(useSimulatorStore.getState().balance + bet));
    recordSingleOutcome({ gameId: 'pump', bet, payout: round8(bet * m), multiplier: m, won,
      outcome: won ? `${n} pumps ${m}×` : `Pop @ ${n + 1}`, targetLabel: PUMP_CONFIG[diff].label, note: won ? `Cashed out @ ${m}×` : 'Balloon popped' });
    runner.pushLastRound({ payoutMult: m, won, outcome: won ? `${n} pumps` : `Popped at ${n + 1}`, value: m }, bet);
  };
  const pump = () => {
    if (phase !== 'playing') return;
    if (pops.has(pumps)) { sfxPop(); setPhase('popped'); settle(false, pumps); return; }
    sfxGem();
    const n = pumps + 1; setPumps(n);
    if (n >= maxSafe) { sfxCashout(); setPhase('cashed'); settle(true, n); }
  };

  const auto = runner.lastRound?.result.detail as { safe: number; target: number } | undefined;
  const popped = isAuto ? Boolean(runner.lastRound && !runner.lastRound.result.won) : phase === 'popped';
  const shownPumps = isAuto ? auto?.safe ?? 0 : pumps;
  const scale = 1 + Math.min(0.9, shownPumps * 0.05);

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={phase === 'playing'}
        settings={
          <fieldset className="panel-settings" disabled={phase === 'playing'}>
            <Segmented label="Difficulty" value={diff} onChange={(v) => runner.setParams({ difficulty: v })}
              options={(Object.keys(PUMP_CONFIG) as PumpDifficulty[]).map((k) => ({ value: k, label: k[0].toUpperCase() + k.slice(1) }))} />
            {isAuto && (
              <SettingNumber label="Pumps per round" hint={`${getPumpMultiplier(diff, autoPumps)}×`} value={autoPumps} min={1} max={maxSafe}
                onChange={(v) => runner.setParams({ pumps: Math.round(v) })} />
            )}
          </fieldset>
        }
        autoNote="Each round pumps the set number of times and cashes out if the balloon survives."
        manual={
          phase === 'playing' ? (
            <div className="field-row-2">
              <button type="button" className="primary-btn blue" onClick={pump}>Pump</button>
              <button type="button" className="primary-btn" disabled={pumps === 0} onClick={() => { sfxCashout(); setPhase('cashed'); settle(true, pumps); }}>
                Cash out
              </button>
            </div>
          ) : (
            <button type="button" className="primary-btn" onClick={start}>Bet</button>
          )
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '1.00×', sub: 'Pump to grow the multiplier, cash out before it pops' }} />
        <div className="pump-stage">
          <div key={runner.lastRound?.seq ?? 0} className={`balloon ${popped ? 'popped' : ''}`} style={{ transform: `scale(${popped ? 0.85 : scale})` }}>
            {popped ? 'POP!' : `${(isAuto ? getPumpMultiplier(diff, shownPumps) : mult).toFixed(2)}×`}
          </div>
          <div className="board-hint">
            {isAuto ? `Plan: ${autoPumps} pumps → ${getPumpMultiplier(diff, autoPumps)}×` : `Pumps ${pumps} / ${maxSafe} · next ${getPumpMultiplier(diff, pumps + 1)}×`}
          </div>
        </div>
      </GameBoard>
    </div>
  );
};
