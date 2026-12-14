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
            title={ls.floating ? 'Dock live stats' : 'Float live stats'}
            aria-label={ls.floating ? 'Dock live stats' : 'Float live stats'}
            onClick={() => {
              if (ls.floating) setFloatPos(null);
              setLiveStatsUI({ floating: !ls.floating });
            }}
          >
            <Pin size={13} />
          </button>
          <button type="button" className="ls-icon-btn" title="Reset live stats" aria-label="Reset live stats" onClick={resetLiveStats}>
            <RotateCcw size={13} />
          </button>
          <button type="button" className="ls-icon-btn" title="Hide live stats" aria-label="Hide live stats" onClick={() => setLiveStatsUI({ open: false })}>
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="ls-body">
        <div className="ls-summary">
          <div className="ls-head-grid">
            <div className="ls-head">
              <span>Profit</span>
              <b className={profit > 0 ? 'pos' : profit < 0 ? 'neg' : ''}>
                {profit > 0 ? '+' : ''}
                {formatINR(profit, sym)}
              </b>
              <small>{wagered > 0 ? `${roi > 0 ? '+' : ''}${roi.toFixed(2)}% ROI` : 'No bets yet'}</small>
            </div>
            <div className="ls-head">
              <span>Wagered</span>
              <b>{formatINR(wagered, sym)}</b>
              <small>{bets.toLocaleString('en-IN')} bets</small>
            </div>
            <div className="ls-head">
              <span>Win rate</span>
              <b>{bets > 0 ? `${((wins / bets) * 100).toFixed(2)}%` : '0%'}</b>
              <small>
                <span className="pos">{wins.toLocaleString('en-IN')} won</span> · <span className="neg">{losses.toLocaleString('en-IN')} lost</span>
              </small>
            </div>
            <div className="ls-head">
              <span>Streak now</span>
              <b className={curW > 0 ? 'pos' : curL > 0 ? 'neg' : ''}>
                {curW > 0 ? `${curW} win${curW === 1 ? '' : 's'}` : curL > 0 ? `${curL} loss${curL === 1 ? '' : 'es'}` : '—'}
              </b>
              <small>Best {maxW} · worst {maxL}</small>
            </div>
          </div>
          <dl className="ls-list">
            <div><dt>Highest bet</dt><dd>{formatINR(highBet, sym)}</dd></div>
            <div><dt>Highest multiplier</dt><dd>{highMult > 0 ? `${highMult.toFixed(2)}×` : '—'}</dd></div>
            <div><dt>Biggest win</dt><dd className="pos">+{formatINR(bigWin, sym)}</dd></div>
            <div><dt>Biggest loss</dt><dd className="neg">-{formatINR(bigLoss, sym)}</dd></div>
            <div><dt>Peak profit</dt><dd>+{formatINR(peak, sym)}</dd></div>
            <div><dt>Max drawdown</dt><dd>-{formatINR(dd, sym)}</dd></div>
            <div><dt>Vaulted</dt><dd>{formatINR(vaulted, sym)}</dd></div>
            <div><dt>Reloads</dt><dd>{reloads || 0}</dd></div>
          </dl>
        </div>

        <div className="ls-chart-wrap">
          <ProfitCurveCanvas points={isRun ? runHistory : liveHistory} />
        </div>
      </div>
    </div>
  );
};
