import React, { useState } from 'react';
import { drawBlackjackCards, evaluateBlackjackHand, settleBlackjackHand, type BlackjackOutcome } from '../../engine/games/blackjack';
import type { PlayingCard } from '../../engine/games/cards';
import { basicStrategyAction } from '../../engine/adapters';
import { formatINR, round8 } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCard, sfxLoss, sfxWin } from '../../utils/sound';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';
import { PlayingCardView } from '../shared/PlayingCard';

type Phase = 'idle' | 'playing' | 'done';
const LABEL: Record<BlackjackOutcome, string> = { blackjack: 'Blackjack', win: 'Win', push: 'Push', loss: 'Loss' };

const Hand: React.FC<{ title: string; cards: PlayingCard[]; hideSecond?: boolean }> = ({ title, cards, hideSecond }) => {
  const ev = evaluateBlackjackHand(hideSecond ? cards.slice(0, 1) : cards);
  return (
    <div className="bj-hand">
      <div className="bj-hand-title">{title} {cards.length > 0 && <span className="bj-total">{ev.total}{ev.isSoft && !ev.isBlackjack ? ' soft' : ''}</span>}</div>
      <div className="card-row">
        {cards.map((c, i) => <PlayingCardView key={i} card={hideSecond && i === 1 ? null : c} delay={i < 2 ? i * 90 : 0} />)}
      </div>
    </div>
  );
};

export const BlackjackGame: React.FC = () => {
  const runner = useGameRunner('blackjack');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const isAuto = runner.mode !== 'manual';

  const [phase, setPhase] = useState<Phase>('idle');
  const [wager, setWager] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [player, setPlayer] = useState<PlayingCard[]>([]);
  const [dealer, setDealer] = useState<PlayingCard[]>([]);

  const seedIn = () => {
    const s = useSimulatorStore.getState().seeds;
    return { serverSeed: s.serverSeed, clientSeed: s.clientSeed, nonce: s.nonce };
  };

  const finish = (p: PlayingCard[], d: PlayingCard[], w: number, baseBet: number) => {
    const res = settleBlackjackHand(p, d, w);
    setPhase('done');
    if (res.outcome === 'loss') sfxLoss(); else if (res.outcome !== 'push') sfxWin();
    setBalance(round8(useSimulatorStore.getState().balance + w));
    const doubled = w > baseBet + 1e-9;
    const m = doubled ? res.multiplier * 2 : res.multiplier;
    const outcome = `${LABEL[res.outcome]}${doubled ? ' (dbl)' : ''}`;
    recordSingleOutcome({ gameId: 'blackjack', bet: w, payout: res.payout, multiplier: res.multiplier, won: res.outcome !== 'loss', outcome,
      targetLabel: `P ${evaluateBlackjackHand(p).total} vs D ${evaluateBlackjackHand(d).total}`, note: outcome });
    runner.pushLastRound({ payoutMult: m, won: res.outcome !== 'loss', outcome, value: m }, baseBet);
  };

  const deal = () => {
    const st = useSimulatorStore.getState();
    const b = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (b > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(b, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    sfxCard();
    setBalance(round8(st.balance - b));
    const c = drawBlackjackCards(seedIn(), 0, 4);
    const p = [c[0], c[2]];
    const d = [c[1], c[3]];
    setWager(b); setPlayer(p); setDealer(d); setCursor(4);
    if (evaluateBlackjackHand(p).isBlackjack || evaluateBlackjackHand(d).isBlackjack) finish(p, d, b, b);
    else setPhase('playing');
  };
  const dealerPlay = (p: PlayingCard[], w: number, cur: number, baseBet: number) => {
    const d = [...dealer];
    if (!evaluateBlackjackHand(p).isBust) while (evaluateBlackjackHand(d).total < 17) d.push(drawBlackjackCards(seedIn(), cur++, 1)[0]);
    setDealer(d); setCursor(cur);
    finish(p, d, w, baseBet);
  };
  const hit = () => {
    if (phase !== 'playing') return;
    sfxCard();
    const p = [...player, drawBlackjackCards(seedIn(), cursor, 1)[0]];
    setPlayer(p);
    const ev = evaluateBlackjackHand(p);
    if (ev.isBust || ev.total === 21) dealerPlay(p, wager, cursor + 1, wager);
    else setCursor(cursor + 1);
  };
  const stand = () => { if (phase === 'playing') dealerPlay(player, wager, cursor, wager); };
  const double = () => {
    const st = useSimulatorStore.getState();
    if (phase !== 'playing' || player.length !== 2) return;
    if (wager > st.balance + 1e-9) { runner.setStatus({ text: 'Insufficient balance to double.', tone: 'warn' }); return; }
    sfxCard();
    setBalance(round8(st.balance - wager));
    const p = [...player, drawBlackjackCards(seedIn(), cursor, 1)[0]];
    setPlayer(p);
    setWager(round8(wager * 2));
    dealerPlay(p, round8(wager * 2), cursor + 1, wager);
  };

  const ad = runner.lastRound?.result.detail as { player: PlayingCard[]; dealer: PlayingCard[] } | undefined;
  const showP = isAuto ? ad?.player ?? [] : player;
  const showD = isAuto ? ad?.dealer ?? [] : dealer;
  const hint = !isAuto && phase === 'playing' && dealer[0] ? basicStrategyAction(player, dealer[0]) : null;

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={phase === 'playing'}
        autoNote="Auto plays every hand with basic strategy (hit, stand or double; no splits). The dealer stands on all 17s. Blackjack pays 3:2."
        manual={
          phase === 'playing' ? (
            <>
              <div className="field-row-2">
                <button type="button" className="primary-btn blue" onClick={hit}>Hit</button>
                <button type="button" className="primary-btn blue" onClick={stand}>Stand</button>
              </div>
              <button type="button" className="sec-btn" disabled={player.length !== 2} onClick={double}>Double</button>
              {hint && <div className="hint">Basic strategy says: <b>{hint[0].toUpperCase() + hint.slice(1)}</b></div>}
            </>
          ) : (
            <button type="button" className="primary-btn" onClick={deal}>Bet</button>
          )
        }
      />
      <GameBoard runner={runner}>
        <ResultReadout runner={runner} compact idle={{ value: 'Deal', sub: 'Blackjack pays 3:2 · dealer stands on 17' }} />
        <div className="bj-table" key={isAuto ? runner.lastRound?.seq : undefined}>
          <Hand title="Dealer" cards={showD} hideSecond={!isAuto && phase === 'playing'} />
          <Hand title="Player" cards={showP} />
        </div>
      </GameBoard>
    </div>
  );
};
