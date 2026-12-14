import React, { useState } from 'react';
import { getFlipMultiplier, rollCoinFlip, type CoinSide } from '../../engine/games/flip';
import { formatINR, round8 } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCashout, sfxGem, sfxLoss } from '../../utils/sound';
import { GameBoard, ResultReadout, Segmented, SettingNumber } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';

type Phase = 'idle' | 'playing' | 'won' | 'lost';
const MAX_STREAK = 20;

export const FlipGame: React.FC = () => {
  const runner = useGameRunner('flip');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const isAuto = runner.mode !== 'manual';
  const side = runner.params.side as CoinSide;
  const flips = Number(runner.params.flips) || 1;

  const [phase, setPhase] = useState<Phase>('idle');
  const [bet, setBet] = useState(0);
  const [history, setHistory] = useState<CoinSide[]>([]);
  const streak = phase === 'lost' ? history.length - 1 : history.length;

  const start = () => {
    const st = useSimulatorStore.getState();
    const b = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (b > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(b, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    setBalance(round8(st.balance - b));
    setBet(b); setHistory([]); setPhase('playing');
  };
  const settle = (won: boolean, n: number) => {
    const m = won ? getFlipMultiplier(n) : 0;
    setBalance(round8(useSimulatorStore.getState().balance + bet));
    recordSingleOutcome({ gameId: 'flip', bet, payout: round8(bet * m), multiplier: m, won,
      outcome: won ? `${n} streak ${m}×` : `Lost @ ${n + 1}`, targetLabel: 'Manual flips', note: won ? `Cashed out @ ${m}×` : 'Wrong call' });
    runner.pushLastRound({ payoutMult: m, won, outcome: won ? `${n} in a row` : `Missed flip ${n + 1}`, value: m }, bet);
  };
  const call = (guess: CoinSide) => {
    if (phase !== 'playing') return;
    const st = useSimulatorStore.getState();
    const out = rollCoinFlip({ serverSeed: st.seeds.serverSeed, clientSeed: st.seeds.clientSeed, nonce: st.seeds.nonce }, history.length);
    const h = [...history, out];
    setHistory(h);
    if (out !== guess) { sfxLoss(); setPhase('lost'); settle(false, history.length); return; }
    sfxGem();
    if (h.length >= MAX_STREAK) { sfxCashout(); setPhase('won'); settle(true, h.length); }
  };

  const autoOut = (runner.lastRound?.result.detail as { outcomes: CoinSide[] } | undefined)?.outcomes;
  const shown = isAuto ? autoOut ?? [] : history;
  const last = shown[shown.length - 1];

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={phase === 'playing'}
        settings={
          isAuto ? (
            <>
              <Segmented label="Call" value={side} onChange={(v) => runner.setParams({ side: v })}
                options={[{ value: 'heads', label: 'Heads' }, { value: 'tails', label: 'Tails' }]} />
              <SettingNumber label="Flips in a row" hint={`${getFlipMultiplier(flips)}×`} value={flips} min={1} max={MAX_STREAK}
                onChange={(v) => runner.setParams({ flips: Math.round(v) })} />
            </>
          ) : undefined
        }
        autoNote="Each round calls the same side for the set number of flips and cashes out if every call is right."
        manual={
          phase === 'playing' ? (
            <>
              <div className="field-row-2">
                <button type="button" className="primary-btn coin-h" onClick={() => call('heads')}>Heads</button>
                <button type="button" className="primary-btn coin-t" onClick={() => call('tails')}>Tails</button>
              </div>
              <button type="button" className="sec-btn" disabled={streak === 0} onClick={() => { sfxCashout(); setPhase('won'); settle(true, streak); }}>
                Cash out {streak ? formatINR(round8(bet * getFlipMultiplier(streak)), sym) : ''}
              </button>
            </>
          ) : (
            <button type="button" className="primary-btn" onClick={start}>Bet</button>
          )
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '1.00×', sub: 'Each correct call doubles the multiplier (0.98 × 2ⁿ)' }} />
        <div className="pump-stage">
          <div key={`${runner.lastRound?.seq ?? 0}-${history.length}`} className={`coin ${last ?? ''}`}>{last ? (last === 'heads' ? 'H' : 'T') : '?'}</div>
          <div className="coin-trail">
            {shown.map((c, i) => <span key={i} className={`coin-mini ${c}`}>{c === 'heads' ? 'H' : 'T'}</span>)}
          </div>
          {!isAuto && phase === 'playing' && <div className="board-hint">Streak {streak} · now {getFlipMultiplier(streak)}× · next {getFlipMultiplier(streak + 1)}×</div>}
        </div>
      </GameBoard>
    </div>
  );
};
