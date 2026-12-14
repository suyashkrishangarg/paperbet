import React, { useEffect, useRef, useState } from 'react';
import { crashPointFromSeeds } from '../../engine/adapters';
import { formatINR, round8 } from '../../engine/math';
import { useGameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { sfxCashout, sfxLoss } from '../../utils/sound';
import { GameBoard, ResultReadout } from '../shared/GameBoard';
import { GamePanel } from '../shared/GamePanel';
import { TargetChanceBar } from '../shared/TargetChanceBar';
import { ProfitLine } from './LimboGame';

/** Multiplier after t seconds of flight (≈2× at 7 s, 10× at 23 s). */
const multAt = (t: number) => Math.floor(Math.exp(0.1 * t) * 100) / 100;
const timeFor = (m: number) => Math.log(Math.max(1, m)) / 0.1;

interface Flight { bet: number; target: number; crashAt: number; start: number; cashedAt: number | null; done: boolean }

export const CrashGame: React.FC = () => {
  const runner = useGameRunner('crash');
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setBalance = useSimulatorStore((s) => s.setBalance);
  const recordSingleOutcome = useSimulatorStore((s) => s.recordSingleOutcome);
  const animate = useSimulatorStore((s) => s.settings.animations && !s.settings.instant && !s.settings.ultraFast);
  const target = Number(runner.params.target) || 2;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flight = useRef<Flight | null>(null);
  const replay = useRef<{ crashAt: number; cashAt: number | null; start: number; dur: number } | null>(null);
  const [live, setLive] = useState<{ mult: number; phase: 'idle' | 'flying' | 'crashed' | 'cashed' }>({ mult: 1, phase: 'idle' });

  // Replay auto/strategy rounds as a short curve animation.
  useEffect(() => {
    const r = runner.lastRound;
    if (!r || flight.current || !runner.running) return;
    const d = r.result.detail as { point: number; target: number };
    replay.current = { crashAt: d.point, cashAt: r.result.won ? d.target : null, start: performance.now(), dur: animate ? Math.min(900, 300 + 260 * Math.log10(d.point + 1) * 3) : 1 };
  }, [runner.lastRound, runner.running, animate]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const now = performance.now();
      let m = 1, crashed = false, cashMark: number | null = null;
      const f = flight.current;
      if (f && !f.done) {
        m = Math.min(multAt((now - f.start) / 1000), f.crashAt);
        if (f.cashedAt === null && m >= f.target && f.target <= f.crashAt) settle(f, f.target);
        if (m >= f.crashAt) { crashed = true; settle(f, null); }
        cashMark = f.cashedAt;
        setLive((l) => (l.mult === m && l.phase === (crashed ? 'crashed' : 'flying') ? l : { mult: m, phase: crashed ? 'crashed' : f.cashedAt ? 'cashed' : 'flying' }));
      } else if (f?.done) {
        m = f.crashAt; crashed = true; cashMark = f.cashedAt;
      } else if (replay.current) {
        const p = Math.min(1, (now - replay.current.start) / replay.current.dur);
        m = Math.pow(replay.current.crashAt, p);
        crashed = p >= 1;
        cashMark = replay.current.cashAt !== null && m >= replay.current.cashAt ? replay.current.cashAt : null;
      }
      draw(canvasRef.current, m, crashed, cashMark);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function settle(f: Flight, cashAt: number | null) {
    if (cashAt !== null) {
      if (f.cashedAt !== null) return;
      f.cashedAt = cashAt;
      sfxCashout();
      // Keep flying to show the crash, but pay now.
    }
    if (cashAt === null || f.cashedAt !== null) {
      const finished = cashAt === null;
      if (finished) {
        f.done = true;
        if (f.cashedAt === null) sfxLoss();
        const won = f.cashedAt !== null;
        const mult = won ? f.cashedAt! : 0;
        setBalance(round8(useSimulatorStore.getState().balance + f.bet));
        recordSingleOutcome({
          gameId: 'crash', bet: f.bet, payout: round8(f.bet * mult), multiplier: mult, won,
          outcome: `${f.crashAt.toFixed(2)}×`, targetLabel: `Cashout ${f.target.toFixed(2)}×`,
          note: won ? `Cashed out @ ${mult.toFixed(2)}×` : 'Crashed',
        });
        runner.pushLastRound({ payoutMult: mult, won, outcome: won ? `Cashed ${mult.toFixed(2)}×` : 'Crashed', value: f.crashAt, detail: { point: f.crashAt, target: f.target } }, f.bet);
        setTimeout(() => { if (flight.current === f) flight.current = null; setLive({ mult: f.crashAt, phase: won ? 'cashed' : 'crashed' }); }, 900);
      }
    }
  }

  const launch = () => {
    const st = useSimulatorStore.getState();
    const bet = round8(Math.max(0, Number.parseFloat(runner.betAmount) || 0));
    if (bet > st.balance + 1e-9) { runner.setStatus({ text: `Insufficient balance for ${formatINR(bet, sym)}`, tone: 'warn' }); return; }
    runner.setStatus({ text: '', tone: '' });
    const crashAt = crashPointFromSeeds({ serverSeed: st.seeds.serverSeed, clientSeed: st.seeds.clientSeed, nonce: st.seeds.nonce });
    setBalance(round8(st.balance - bet));
    replay.current = null;
    const f: Flight = { bet, target, crashAt, start: performance.now(), cashedAt: null, done: false };
    if (!animate) { flight.current = f; f.start -= timeFor(crashAt) * 1000 + 50; return; }
    flight.current = f;
  };

  const flying = Boolean(flight.current && !flight.current.done);
  const canCash = flying && flight.current!.cashedAt === null && live.mult > 1;

  return (
    <div className="game-shell">
      <GamePanel
        runner={runner}
        lockBet={flying}
        settings={<ProfitLine bet={runner.betAmount} mult={target} />}
        manual={
          flying ? (
            <button type="button" className="primary-btn blue" disabled={!canCash} onClick={() => flight.current && settle(flight.current, live.mult)}>
              {canCash ? `Cash out ${formatINR(round8((flight.current?.bet ?? 0) * live.mult), sym)}` : 'Waiting…'}
            </button>
          ) : (
            <button type="button" className="primary-btn" onClick={launch}>Bet</button>
          )
        }
        autoNote="Each round cashes out automatically at the target below. Rounds are generated from your own server seed, client seed and nonce."
      />
      <GameBoard runner={runner}>
        <div className="crash-stage">
          <canvas ref={canvasRef} width={760} height={340} className="crash-canvas" />
          <div className="crash-overlay">
            {flying || live.phase !== 'idle' ? (
              <div className={`dice-readout-roll ${live.phase === 'crashed' && !flight.current?.cashedAt ? 'loss' : live.phase === 'cashed' || flight.current?.cashedAt ? 'win' : ''}`}>
                {live.mult.toFixed(2)}×
              </div>
            ) : (
              <ResultReadout runner={runner} format={(v) => `${v.toFixed(2)}×`} idle={{ value: '1.00×', sub: `Auto cash out at ${target.toFixed(2)}×` }} />
            )}
          </div>
        </div>
        <TargetChanceBar runner={runner} paramKey="target" label="Auto cashout" disabled={runner.running || flying} />
      </GameBoard>
    </div>
  );
};

function draw(canvas: HTMLCanvasElement | null, mult: number, crashed: boolean, cashAt: number | null) {
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const w = canvas.width, h = canvas.height, pad = 34;
  ctx.clearRect(0, 0, w, h);
  const top = Math.max(2, mult * 1.25);
  const yFor = (m: number) => h - pad - ((m - 1) / (top - 1)) * (h - pad * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.fillStyle = '#737886';
  ctx.font = '600 12px Inter Variable, sans-serif';
  for (let i = 0; i <= 4; i++) {
    const m = 1 + ((top - 1) * i) / 4, y = yFor(m);
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - 10, y); ctx.stroke();
    ctx.fillText(`${m.toFixed(m < 10 ? 2 : 0)}×`, 2, y + 4);
  }
  const tEnd = timeFor(mult) || 0.001;
  const xFor = (t: number) => pad + (t / Math.max(tEnd, 3)) * (w - pad * 2);
  const grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0, crashed && cashAt === null ? 'rgba(255,84,112,0.0)' : 'rgba(123,97,255,0.0)');
  grad.addColorStop(1, crashed && cashAt === null ? 'rgba(255,84,112,0.35)' : 'rgba(123,97,255,0.35)');
  ctx.beginPath();
  ctx.moveTo(xFor(0), yFor(1));
  const steps = 60;
  for (let i = 1; i <= steps; i++) { const t = (tEnd * i) / steps; ctx.lineTo(xFor(t), yFor(Math.min(mult, Math.exp(0.1 * t)))); }
  ctx.strokeStyle = crashed && cashAt === null ? '#ff5470' : '#9a86ff';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.lineTo(xFor(tEnd), h - pad); ctx.lineTo(xFor(0), h - pad); ctx.closePath();
  ctx.fillStyle = grad; ctx.fill();
  if (cashAt !== null) {
    const x = xFor(timeFor(cashAt)), y = yFor(cashAt);
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fillStyle = '#2ee6a6'; ctx.fill();
    ctx.fillStyle = '#2ee6a6'; ctx.fillText(`Cashed ${cashAt.toFixed(2)}×`, Math.min(x + 10, w - 120), y - 10);
  }
}
