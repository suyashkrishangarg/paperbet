import React, { useState } from 'react';
import type { PlayingCard } from '../../engine/games/cards';
import { dealVideoPokerDeck10, evaluateVideoPokerHand, settleVideoPoker, VIDEO_POKER_PAYTABLE } from '../../engine/games/videoPoker';
import { videoPokerHolds } from '../../engine/adapters';
import { formatINR, round8 } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCard, sfxLoss, sfxWin } from '../../utils/sound';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';
import { PlayingCardView } from '../shared/PlayingCard';

type Phase = 'idle' | 'holding' | 'done';
const NONE = [false, false, false, false, false];

export const VideoPokerGame: React.FC = () => {
  const runner = useGameRunner('videoPoker');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const isAuto = runner.mode !== 'manual';

  const [phase, setPhase] = useState<Phase>('idle');
  const [bet, setBet] = useState(0);
  const [deck, setDeck] = useState<PlayingCard[]>([]);
  const [hand, setHand] = useState<PlayingCard[]>([]);
  const [held, setHeld] = useState<boolean[]>(NONE);

  const deal = () => {
    const st = useSimulatorStore.getState();
    const b = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (b > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(b, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    sfxCard();
    setBalance(round8(st.balance - b));
    const d = dealVideoPokerDeck10({ serverSeed: st.seeds.serverSeed, clientSeed: st.seeds.clientSeed, nonce: st.seeds.nonce });
    setBet(b); setDeck(d); setHand(d.slice(0, 5)); setHeld(NONE); setPhase('holding');
  };
  const draw = () => {
    if (phase !== 'holding') return;
    sfxCard();
    let rep = 5;
    const final = hand.map((c, i) => (held[i] ? c : deck[rep++]));
    setHand(final);
    const s = settleVideoPoker(bet, final);
    if (s.won) sfxWin(); else sfxLoss();
    setPhase('done');
    setBalance(round8(useSimulatorStore.getState().balance + bet));
    const outcome = `${s.name} ${s.multiplier}×`;
    recordSingleOutcome({ gameId: 'videoPoker', bet, payout: s.payout, multiplier: s.multiplier, won: s.won, outcome,
      targetLabel: 'Jacks or Better', note: final.map((c) => `${c.rank}${c.suitSymbol}`).join(' ') });
    runner.pushLastRound({ payoutMult: s.multiplier, won: s.multiplier >= 1, outcome, value: s.multiplier }, bet);
  };

  const ad = runner.lastRound?.result.detail as { final: PlayingCard[]; held: boolean[]; name: string } | undefined;
  const cards: (PlayingCard | null)[] = isAuto ? ad?.final ?? [null, null, null, null, null] : hand.length ? hand : [null, null, null, null, null];
  const heldShown = isAuto ? ad?.held ?? NONE : held;
  const currentName = isAuto ? ad?.name : hand.length ? evaluateVideoPokerHand(hand).name : undefined;

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={phase === 'holding'}
        autoNote="Auto holds cards with a simple Jacks-or-Better strategy (made hands, trips, two pair, high pairs, four to a flush or straight, then high cards)."
        manual={
          phase === 'holding' ? (
            <>
              <button type="button" className="sec-btn" onClick={() => setHeld(videoPokerHolds(hand))}>Suggest holds</button>
              <button type="button" className="primary-btn" onClick={draw}>Draw</button>
            </>
          ) : (
            <button type="button" className="primary-btn" onClick={deal}>Deal</button>
          )
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: 'Deal', sub: 'Jacks or Better · click cards to hold' }} />
        <div className="vp-table">
          <div className="vp-paytable">
            {VIDEO_POKER_PAYTABLE.filter((r) => r.multiplier > 0).map((r) => (
              <div key={r.name} className={`vp-row ${currentName === r.name ? 'hit' : ''}`}>
                <span>{r.name}</span><b>{r.multiplier}×</b>
              </div>
            ))}
          </div>
          <div className="card-row" key={isAuto ? runner.lastRound?.seq : phase}>
            {cards.map((c, i) => (
              <PlayingCardView key={i} card={c} delay={i * 60} held={heldShown[i]}
                onClick={!isAuto && phase === 'holding' ? () => setHeld((h) => h.map((v, j) => (j === i ? !v : v))) : undefined} />
            ))}
          </div>
          {!isAuto && phase === 'holding' && <div className="board-hint">Current hand: {currentName}</div>}
        </div>
      </GameBoard>
    </div>
  );
};
