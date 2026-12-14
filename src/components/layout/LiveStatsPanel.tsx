import { BarChart2, Pin, RotateCcw, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { formatINR } from '../../engine/math';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { ProfitCurveCanvas } from '../shared/ProfitCurveCanvas';

interface LiveStatsPanelProps {
  betsPerSec?: number | null;
}

export const LiveStatsPanel: React.FC<LiveStatsPanelProps> = ({ betsPerSec = null }) => {
  const ls = useSimulatorStore((s) => s.liveStats);
  const liveHistory = useSimulatorStore((s) => s.liveHistory);
  const runStats = useSimulatorStore((s) => s.runStats);
  const runHistory = useSimulatorStore((s) => s.runHistory);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const setLiveStatsUI = useSimulatorStore((s) => s.setLiveStatsUI);
  const resetLiveStats = useSimulatorStore((s) => s.resetLiveStats);

  const panelRef = useRef<HTMLDivElement>(null);
  const [floatPos, setFloatPos] = useState<{ left: number; top: number } | null>(null);

  if (!ls.open) return null;

  const isRun = ls.filter === 'run';
  const src = isRun ? runStats : ls;
  const bets = src.bets || 0;
  const wins = src.wins || 0;
  const losses = src.losses || 0;
  const wagered = src.wagered || 0;
  const profit = src.profit || 0;
  const peak = src.peakProfit || 0;
  const dd = src.maxDrawdown || 0;
  const maxW = src.maxWinStreak || 0;
  const maxL = src.maxLossStreak || 0;
  const curW = isRun ? runStats.winStreak : ls.curWinStreak;
  const curL = isRun ? runStats.lossStreak : ls.curLossStreak;
  const highBet = src.highestBet || 0;
  const highMult = src.highestMultHit || 0;
  const bigWin = src.biggestWin || 0;
  const bigLoss = src.biggestLoss || 0;
  const vaulted = src.totalVaulted || 0;
  const reloads = src.reloads || 0;
  const roi = wagered > 0 ? (profit / wagered) * 100 : 0;

  const startDrag = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ls.floating) return;
    if ((e.target as HTMLElement).closest('button, select')) return;
    const panel = panelRef.current;
    if (!panel) return;
    const r = panel.getBoundingClientRect();
    const offX = e.clientX - r.left;
    const offY = e.clientY - r.top;

    const onMove = (ev: MouseEvent) => {
      setFloatPos({
        left: Math.min(window.innerWidth - 80, Math.max(0, ev.clientX - offX)),
        top: Math.min(window.innerHeight - 50, Math.max(0, ev.clientY - offY)),
      });
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  };

  return (
    <div
      ref={panelRef}
      className={`live-stats-panel ${ls.floating ? 'floating' : ''}`}
      style={
        ls.floating && floatPos
          ? { left: floatPos.left, top: floatPos.top, right: 'auto', bottom: 'auto' }
          : undefined
      }
    >
      <div className="ls-header" onMouseDown={startDrag}>
        <div className="ls-title">
          <BarChart2 size={15} style={{ color: 'var(--green)' }} />
          <span>Live stats</span>
          {betsPerSec !== null && betsPerSec > 0 && (
            <span className="ls-bps-pill">
              {betsPerSec >= 100
                ? Math.round(betsPerSec).toLocaleString('en-IN')
                : betsPerSec.toFixed(1)}{' '}
              bets/s
            </span>
          )}
        </div>
        <div className="ls-controls">
          <select
            className="ls-select"
            value={ls.filter}
            onChange={(e) => setLiveStatsUI({ filter: e.target.value as 'all' | 'run' })}
          >
            <option value="all">All session</option>
            <option value="run">Current run</option>
          </select>
          <button
            type="button"
            className={`ls-icon-btn ${ls.floating ? 'active' : ''}`}
            title="Float / Dock Window"
            onClick={() => {
              if (ls.floating) setFloatPos(null);
              setLiveStatsUI({ floating: !ls.floating });
            }}
          >
            <Pin size={13} />
          </button>
          <button type="button" className="ls-icon-btn" title="Reset live stats" onClick={resetLiveStats}>
            <RotateCcw size={13} />
          </button>
          <button type="button" className="ls-icon-btn" title="Hide live stats" onClick={() => setLiveStatsUI({ open: false })}>
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="ls-body">
        <div className="ls-metrics">
          <div className="ls-metric-card">
            <span className="ls-metric-label">Profit (ROI)</span>
            <span className={`ls-metric-val ${profit > 0 ? 'pos' : profit < 0 ? 'neg' : ''}`}>
              {profit > 0 ? '+' : ''}
              {formatINR(profit, sym)}
              {wagered > 0 ? ` (${roi > 0 ? '+' : ''}${roi.toFixed(2)}%)` : ''}
            </span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Wagered</span>
            <span className="ls-metric-val">{formatINR(wagered, sym)}</span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Total bets</span>
            <span className="ls-metric-val">{bets.toLocaleString('en-IN')}</span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Wins / Losses</span>
            <span className="ls-metric-val">
              <span className="pos">{wins.toLocaleString('en-IN')}</span> /{' '}
              <span className="neg">{losses.toLocaleString('en-IN')}</span>
            </span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Win rate</span>
            <span className="ls-metric-val">{bets > 0 ? `${((wins / bets) * 100).toFixed(2)}%` : '0.0%'}</span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Current streak</span>
            <span className={`ls-metric-val ${curW > 0 ? 'pos' : curL > 0 ? 'neg' : ''}`}>
              {curW > 0 ? `${curW} Win${curW === 1 ? '' : 's'}` : curL > 0 ? `${curL} Loss${curL === 1 ? '' : 'es'}` : '—'}
            </span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Highest win streak</span>
            <span className="ls-metric-val pos">{maxW} Win{maxW === 1 ? '' : 's'}</span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Highest loss streak</span>
            <span className="ls-metric-val neg">{maxL} Loss{maxL === 1 ? '' : 'es'}</span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Highest bet</span>
            <span className="ls-metric-val">{formatINR(highBet, sym)}</span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Best / Worst Bet</span>
            <span className="ls-metric-val">
              <span className="pos">+{formatINR(bigWin, sym)}</span> /{' '}
              <span className="neg">-{formatINR(bigLoss, sym)}</span>
            </span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">Peak / Drawdown</span>
            <span className="ls-metric-val">
              +{formatINR(peak, sym)} / -{formatINR(dd, sym)}
            </span>
          </div>
          <div className="ls-metric-card">
            <span className="ls-metric-label">High Mult / Vaulted</span>
            <span className="ls-metric-val blue">
              {highMult > 0 ? `${highMult.toFixed(2)}×` : '0×'} · {formatINR(vaulted, sym)}
              {reloads ? ` (${reloads}R)` : ''}
            </span>
          </div>
        </div>

        <div className="ls-chart-wrap">
          <ProfitCurveCanvas points={isRun ? runHistory : liveHistory} />
        </div>
      </div>
    </div>
  );
};
