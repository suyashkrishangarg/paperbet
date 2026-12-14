import React, { useState } from 'react';
import type { PlayingCard } from '../../engine/games/cards';
import { drawHiloCard, evaluateHiloStep, getHiloChoiceStats } from '../../engine/games/hilo';
import { formatINR, round8, roundHalfUp } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCard, sfxCashout, sfxLoss } from '../../utils/sound';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';
import { PlayingCardView } from '../shared/PlayingCard';
import { TargetChanceBar } from '../shared/TargetChanceBar';

type Phase = 'idle' | 'playing' | 'won' | 'lost';

export const HiloGame: React.FC = () => {
  const runner = useGameRunner('hilo');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const isAuto = runner.mode !== 'manual';

  const [phase, setPhase] = useState<Phase>('idle');
  const [bet, setBet] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [cards, setCards] = useState<PlayingCard[]>([]);
  const [cum, setCum] = useState(1);

  const seedIn = () => {
    const s = useSimulatorStore.getState().seeds;
    return { serverSeed: s.serverSeed, clientSeed: s.clientSeed, nonce: s.nonce };
  };
  const current = cards[cards.length - 1];
  const stats = current ? getHiloChoiceStats(current.rankValue) : null;

  const start = () => {
    const st = useSimulatorStore.getState();
    const b = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (b > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(b, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    sfxCard();
    setBalance(round8(st.balance - b));
    setBet(b); setCards([drawHiloCard(seedIn(), 0)]); setCursor(1); setCum(1); setPhase('playing');
  };
  const settle = (won: boolean, m: number, outcome: string, note: string) => {
    setBalance(round8(useSimulatorStore.getState().balance + bet));
    recordSingleOutcome({ gameId: 'hilo', bet, payout: round8(bet * m), multiplier: m, won, outcome, targetLabel: `${cards.length} cards`, note });
    runner.pushLastRound({ payoutMult: m, won, outcome, value: m }, bet);
  };
  const skip = () => {
    if (phase !== 'playing') return;
    sfxCard();
    setCards((p) => [...p, drawHiloCard(seedIn(), cursor)]);
    setCursor((c) => c + 1);
  };
  const guess = (dir: 'higher' | 'lower') => {
    if (phase !== 'playing' || !current) return;
    const next = drawHiloCard(seedIn(), cursor);
    setCursor((c) => c + 1);
    setCards((p) => [...p, next]);
    const step = evaluateHiloStep(current.rankValue, next.rankValue, dir);
    if (!step.won) { sfxLoss(); setPhase('lost'); settle(false, 0, `${next.rank}${next.suitSymbol}`, `Missed ${dir} from ${current.rank}`); return; }
    sfxCard();
    setCum((m) => roundHalfUp(m * step.stepMultiplier, 4));
  };
  const cashout = () => {
    if (phase !== 'playing' || cum <= 1) return;
    sfxCashout(); setPhase('won');
    settle(true, cum, `${cum.toFixed(2)}×`, `Cashed out @ ${cum.toFixed(2)}×`);
  };

  const autoCards = (runner.lastRound?.result.detail as { cards: PlayingCard[] } | undefined)?.cards ?? [];
  const shown = isAuto ? autoCards : cards;
  const big = shown[shown.length - 1] ?? null;

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={phase === 'playing'}
        settings={isAuto ? <TargetChanceBar runner={runner} paramKey="cashoutAt" label="Cash out at" /> : undefined}
        autoNote="Each round always picks the more likely side (Higher or Lower) and cashes out once the multiplier reaches the target."
        manual={
          phase === 'playing' && stats ? (
            <>
              <div className="field-row-2">
                <button type="button" className="primary-btn blue" onClick={() => guess('higher')}>
                  ▲ {stats.higherLabel}<small> {(stats.higherProb * 100).toFixed(1)}% · {stats.higherMult}×</small>
                </button>
                <button type="button" className="primary-btn blue" onClick={() => guess('lower')}>
                  ▼ {stats.lowerLabel}<small> {(stats.lowerProb * 100).toFixed(1)}% · {stats.lowerMult}×</small>
                </button>
              </div>
              <button type="button" className="sec-btn" onClick={skip}>Skip card</button>
              <button type="button" className="primary-btn" disabled={cum <= 1} onClick={cashout}>
                Cash out {cum > 1 ? `${formatINR(round8(bet * cum), sym)} (${cum.toFixed(2)}×)` : ''}
              </button>
            </>
          ) : (
            <button type="button" className="primary-btn" onClick={start}>Bet</button>
          )
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: '1.00×', sub: 'Guess higher or lower; each right call multiplies your payout' }} />
        <div className="pump-stage">
          <div className="hilo-big">
            <PlayingCardView key={`${runner.lastRound?.seq ?? 0}-${shown.length}`} card={big} />
          </div>
          {!isAuto && phase === 'playing' && <div className="board-hint">Current multiplier <b>{cum.toFixed(2)}×</b></div>}
          <div className="card-row small">
            {shown.slice(-12).map((c, i) => <PlayingCardView key={i} card={c} dim={i < Math.min(12, shown.length) - 1} />)}
          </div>
        </div>
      </GameBoard>
    </div>
  );
};
