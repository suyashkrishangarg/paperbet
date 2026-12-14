import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatINR, round8 } from '../../engine/math';
import { randomHex } from '../../engine/provablyFair';
import {
  createEmptyLiveStats,
  createEmptyRunStats,
  parseSeedBatchText,
  runSeedHorizons,
  stepDiceSimulation,
  type BatchSeedResult,
  type BatchSeedTask,
  type HorizonSnapshot,
} from '../../engine/runners/diceRunner';
import type { GameId, ProfitPoint } from '../../engine/types';
import { GAME_ADAPTERS } from '../../engine/adapters';
import { ALL_GAMES } from '../../engine/games';
import { applyStrategyDefaults, buildRunContext } from '../../engine/runners/gameRun';
import { FREE_LIMITS, strategyNeedsPro } from '../../premium/features';
import { isPro, requirePro, useProStatus } from '../../premium/usePremium';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { ProfitCurveCanvas } from '../shared/ProfitCurveCanvas';

function medianOf(nums: number[]): number {
  if (!nums.length) return 0;
  const s = nums.slice().sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 !== 0 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export const BacktestModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.backtestModalOpen);
  const balance = useSimulatorStore((s) => s.balance);
  const vaultBalance = useSimulatorStore((s) => s.vaultBalance);
  const seeds = useSimulatorStore((s) => s.seeds);
  const autoVault = useSimulatorStore((s) => s.autoVault);
  const autoReload = useSimulatorStore((s) => s.autoReload);
  const maxBetCap = useSimulatorStore((s) => s.settings.maxBetCap);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const strategies = useSimulatorStore((s) => s.strategies);
  const activeStrategyId = useSimulatorStore((s) => s.activeStrategyId);
  const setActiveStrategyId = useSimulatorStore((s) => s.setActiveStrategyId);
  const openBacktestModal = useSimulatorStore((s) => s.openBacktestModal);
  const loadCustomSeeds = useSimulatorStore((s) => s.loadCustomSeeds);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const gameParams = useSimulatorStore((s) => s.gameParams);
  const [btGame, setBtGame] = useState<GameId>('dice');
  useEffect(() => {
    if (open) setBtGame(GAME_ADAPTERS[activeGame] ? activeGame : 'dice');
  }, [open, activeGame]);

  const [tab, setTab] = useState<'batch' | 'single'>('batch');

  // Batch state
  const [seedsText, setSeedsText] = useState('');
  const [selectedHorizons, setSelectedHorizons] = useState<number[]>(() =>
    isPro() ? [1000, 5000, 10000, 100000, 1000000] : [1000, 5000, 10000, 100000],
  );
  const [includeBust, setIncludeBust] = useState(() => isPro());
  const { pro } = useProStatus();
  const [ignoreStops, setIgnoreStops] = useState(false);
  const [batchStartBal, setBatchStartBal] = useState(String(balance));
  const [batchStartVault, setBatchStartVault] = useState(String(vaultBalance));
  const [bustCap, setBustCap] = useState(5_000_000);
  const defaultThreads = typeof navigator !== 'undefined' ? Math.max(2, Math.min(16, navigator.hardwareConcurrency || 4)) : 4;
  const [workerCount, setWorkerCount] = useState(defaultThreads);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; text: string; speed: string } | null>(null);
  const [report, setReport] = useState<{
    horizons: number[];
    includeBust: boolean;
    seedResults: BatchSeedResult[];
  } | null>(null);
  const [viewHorizon, setViewHorizon] = useState('bust');
  const [viewStatus, setViewStatus] = useState<'all' | 'survived' | 'busted'>('all');
  const poolRef = useRef<Worker[]>([]);
  const cancelRef = useRef(false);

  // Single quick dry-run state
  const [singleBets, setSingleBets] = useState(10000);
  const [singleBal, setSingleBal] = useState(String(balance));
  const [singleVault, setSingleVault] = useState(String(vaultBalance));
  const [singleSeedMode, setSingleSeedMode] = useState<'random' | 'active'>('random');

  useEffect(() => {
    if (open) {
      setBatchStartBal(String(balance));
      setBatchStartVault(String(vaultBalance));
      setSingleBal(String(balance));
      setSingleVault(String(vaultBalance));
    }
  }, [open, balance, vaultBalance]);
  const [singleRes, setSingleRes] = useState<{
    finalNet: number;
    profit: number;
    wagered: number;
    betsDone: string;
    splitBal: string;
    peakDd: string;
    streaks: string;
    maxBetRel: string;
    status: string;
    pts: ProfitPoint[];
  } | null>(null);

  const parsedSeeds = useMemo(() => parseSeedBatchText(seedsText), [seedsText]);

  if (!open) return null;

  const activeStrat = strategies.find((s) => s.id === activeStrategyId) ??
    strategies[0] ?? {
      id: '',
      name: 'Flat 2× Baseline (No Custom Strategy)',
      defaults: { betAmount: 1, multiplier: 2, condition: 'above' as const },
      conditions: [],
    };
  const baseBet = activeStrat.defaults.betAmount;
  // Dice keeps the strategy's own side/multiplier; other games use the game's saved settings
  // (with the strategy's multiplier applied where the game has a target).
  const btParams = btGame === 'dice'
    ? (() => {
        const wc = Math.min(98, Math.max(0.01, Math.round((99 / activeStrat.defaults.multiplier) * 100) / 100));
        return { condition: activeStrat.defaults.condition, target: activeStrat.defaults.condition === 'above' ? Math.round((100 - wc) * 100) / 100 : wc };
      })()
    : applyStrategyDefaults(btGame, gameParams[btGame] ?? GAME_ADAPTERS[btGame].defaultParams, activeStrat);
  const ctxTemplate = buildRunContext(btGame, btParams, baseBet);
  const btGameName = ALL_GAMES.find((g) => g.id === btGame)?.name ?? btGame;
  const btSetup = GAME_ADAPTERS[btGame].describe(btParams);

  const terminatePool = () => {
    for (const w of poolRef.current) {
      try {
        w.terminate();
      } catch {
        // ignore
      }
    }
    poolRef.current = [];
  };

  const runBatch = () => {
    if (running) return;
    if (!parsedSeeds.length) {
      window.alert('Paste or upload at least 1 valid seed pair (or click Generate Sample Seeds).');
      return;
    }
    if (!isPro()) {
      if (parsedSeeds.length > FREE_LIMITS.seeds && !requirePro(`Free backtests use up to ${FREE_LIMITS.seeds} seeds; you loaded ${parsedSeeds.length}.`)) return;
      if ((includeBust || selectedHorizons.some((h) => h > FREE_LIMITS.horizon)) && !requirePro('1,000,000-bet and "to bust" backtests are part of Pro.')) return;
      if (strategyNeedsPro(activeStrat) && !requirePro(`"${activeStrat.name}" uses Pro rules.`)) return;
    }
    const sortedHz = [...selectedHorizons].sort((a, b) => a - b);
    if (!sortedHz.length && !includeBust) {
      window.alert('Select at least one bet horizon or To Bust.');
      return;
    }

    const startBalNum = round8(Math.max(0, Number.parseFloat(batchStartBal) || 0));
    const startVaultNum = round8(Math.max(0, Number.parseFloat(batchStartVault) || 0));

    const sharedTemplate: Omit<BatchSeedTask, 'seedIdx' | 'serverSeed' | 'clientSeed' | 'startNonce'> = {
      horizons: sortedHz,
      includeBust,
      bustCap,
      ignoreStops,
      runType: 'strategy',
      startBal: startBalNum,
      startVault: startVaultNum,
      autoVault,
      autoReload,
      maxBetCap,
      ctxTemplate,
      autoCfg: { onWinMode: 'reset', onWinPct: 0, onLossMode: 'increase', onLossPct: 100, stopOnProfit: 0, stopOnLoss: 0 },
      strategy: JSON.parse(JSON.stringify(activeStrat)),
    };

    setViewHorizon(includeBust ? 'bust' : String(sortedHz[sortedHz.length - 1]));
    setRunning(true);
    cancelRef.current = false;
    setProgress({ pct: 0, text: `Running 0 / ${parsedSeeds.length} seeds...`, speed: 'Starting workers...' });

    const t0 = performance.now();
    const results: BatchSeedResult[] = new Array(parsedSeeds.length);
    let nextIdx = 0;
    let completed = 0;
    let totalRolls = 0;

    const finish = (cancelled: boolean) => {
      setRunning(false);
      terminatePool();
      const elapsed = Math.max(0.001, (performance.now() - t0) / 1000);
      const valid = results.filter(Boolean);
      if (valid.length) {
        setReport({ horizons: sortedHz, includeBust, seedResults: valid });
      }
      const rps = Math.round(totalRolls / elapsed).toLocaleString('en-IN');
      setProgress({
        pct: cancelled ? Math.round((completed / parsedSeeds.length) * 100) : 100,
        text: cancelled
          ? `Cancelled at ${completed} / ${parsedSeeds.length} seeds (${totalRolls.toLocaleString('en-IN')} bets)`
          : `Completed ${parsedSeeds.length} seeds · ${totalRolls.toLocaleString('en-IN')} bets in ${elapsed.toFixed(2)}s`,
        speed: `${rps} rolls/sec`,
      });
    };

    const onSeedDone = (res: BatchSeedResult) => {
      results[res.seedIdx] = res;
      completed += 1;
      totalRolls += res.totalBetsExecuted;
      const pct = Math.round((completed / parsedSeeds.length) * 100);
      const elapsed = Math.max(0.05, (performance.now() - t0) / 1000);
      const rps = Math.round(totalRolls / elapsed);
      const eta = completed < parsedSeeds.length ? `${((elapsed / completed) * (parsedSeeds.length - completed)).toFixed(1)}s` : '0.0s';
      setProgress({
        pct,
        text: `Completed ${completed} / ${parsedSeeds.length} seeds (${totalRolls.toLocaleString('en-IN')} bets) · ETA ${eta}`,
        speed: `${(rps / 1e6).toFixed(2)}M rolls/sec`,
      });
    };

    try {
      const nWorkers = Math.min(parsedSeeds.length, Math.max(1, workerCount));
      for (let i = 0; i < nWorkers; i++) {
        const w = new Worker(new URL('../../engine/runners/batchWorker.ts', import.meta.url), {
          type: 'module',
        });
        w.onmessage = (ev: MessageEvent<{ type: string; result: BatchSeedResult }>) => {
          if (cancelRef.current) return;
          if (ev.data?.type === 'seedDone') {
            onSeedDone(ev.data.result);
            if (completed >= parsedSeeds.length) {
              finish(false);
            } else if (nextIdx < parsedSeeds.length) {
              const sIdx = nextIdx++;
              w.postMessage({ type: 'runSeed', task: { ...sharedTemplate, seedIdx: sIdx, ...parsedSeeds[sIdx] } });
            }
          }
        };
        w.onerror = () => finish(true);
        poolRef.current.push(w);
      }

      for (const w of poolRef.current) {
        if (nextIdx < parsedSeeds.length) {
          const sIdx = nextIdx++;
          w.postMessage({ type: 'runSeed', task: { ...sharedTemplate, seedIdx: sIdx, ...parsedSeeds[sIdx] } });
        }
      }
    } catch {
      terminatePool();
      const stepNext = () => {
        if (cancelRef.current) {
          finish(true);
          return;
        }
        if (nextIdx >= parsedSeeds.length) {
          finish(false);
          return;
        }
        const sIdx = nextIdx++;
        const res = runSeedHorizons({ ...sharedTemplate, seedIdx: sIdx, ...parsedSeeds[sIdx] });
        onSeedDone(res);
        setTimeout(stepNext, 0);
      };
      stepNext();
    }
  };

  const runSingleDryRun = () => {
    if (strategyNeedsPro(activeStrat) && !requirePro(`"${activeStrat.name}" uses Pro rules.`)) return;
    const t0 = performance.now();
    const sBal = round8(Math.max(0, Number.parseFloat(singleBal) || 0));
    const sVault = round8(Math.max(0, Number.parseFloat(singleVault) || 0));
    const st = {
      runType: 'strategy' as const,
      balance: sBal,
      vaultBalance: sVault,
      initialBalance: sBal,
      vaultTrackProfit: 0,
      autoVault,
      autoReload,
      serverSeed: singleSeedMode === 'active' ? seeds.serverSeed : randomHex(32),
      clientSeed: singleSeedMode === 'active' ? seeds.clientSeed : randomHex(8),
      nonce: singleSeedMode === 'active' ? seeds.nonce : 1,
      pairBets: 0,
      betsLeft: singleBets,
      ctx: { ...ctxTemplate, params: ctxTemplate.params ? { ...ctxTemplate.params } : undefined },
      autoCfg: { onWinMode: 'reset' as const, onWinPct: 0, onLossMode: 'increase' as const, onLossPct: 100, stopOnProfit: 0, stopOnLoss: 0 },
      strategy: JSON.parse(JSON.stringify(activeStrat)),
      runStats: createEmptyRunStats(),
      liveStats: createEmptyLiveStats(),
      settings: { maxBetCap, logStopEvents: false, instant: true, ultraFast: true },
    };
    const pts: ProfitPoint[] = [{ betNum: 0, roll: null, profit: 0 }];
    let stopReason = 'Completed';
    while (
      stepDiceSimulation(st, {
        onHist: (pt) => pts.push({ betNum: pt.betNumRun, roll: pt.roll, profit: pt.profitRun }),
        onStop: (info) => {
          stopReason = info.statusText;
        },
      })
    ) {
      // run loop
    }
    const ms = Math.round(performance.now() - t0);
    const rs = st.runStats;
    const finalNet = round8(st.balance + st.vaultBalance);
    setSingleRes({
      finalNet,
      profit: round8(finalNet - (sBal + sVault)),
      wagered: rs.wagered,
      betsDone: `${rs.bets.toLocaleString('en-IN')} / ${singleBets.toLocaleString('en-IN')}`,
      splitBal: `${formatINR(st.balance, sym)} / ${formatINR(st.vaultBalance, sym)}`,
      peakDd: `+${formatINR(rs.peakProfit, sym)} / -${formatINR(rs.maxDrawdown, sym)}`,
      streaks: `${rs.maxWinStreak}W / ${rs.maxLossStreak}L`,
      maxBetRel: `${formatINR(rs.highestBet, sym)} · ${rs.reloads}`,
      status: `${stopReason} (${ms} ms)`,
      pts,
    });
  };

  const exportCsv = () => {
    if (!report) return;
    const keys = [...report.horizons.map(String), ...(report.includeBust ? ['bust'] : [])];
    const header =
      'SeedIndex,ServerSeed,ClientSeed,StartNonce,Horizon,Status,StopReason,Bets,NetProfit,FinalWallet,FinalVault,FinalNet,Wagered,MaxDrawdown,MaxWinStreak,MaxLossStreak,HighestBet,HighMultHit,TotalVaulted,Reloads\n';
    const lines: string[] = [];
    for (const r of report.seedResults) {
      for (const k of keys) {
        const s = r.snapshots[k];
        if (!s) continue;
        lines.push(
          [
            r.seedIdx + 1,
            `"${r.serverSeed.replace(/"/g, '""')}"`,
            `"${r.clientSeed.replace(/"/g, '""')}"`,
            r.startNonce,
            k === 'bust' ? 'ToBust' : k,
            s.status,
            `"${(s.stopReason || '').replace(/"/g, '""')}"`,
            s.bets,
            s.netProfit,
            s.finalWallet,
            s.finalVault,
            s.finalNet,
            s.wagered,
            s.maxDrawdown,
            s.maxWinStreak,
            s.maxLossStreak,
            s.highestBet,
            s.highestMultHit,
            s.totalVaulted,
            s.reloads,
          ].join(',')
        );
      }
    }
    const blob = new Blob([header + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stake-batch-backtest-${report.seedResults.length}-seeds.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const horizonKeys = report ? [...report.horizons.map(String), ...(report.includeBust ? ['bust'] : [])] : [];
  const detailRows: { r: BatchSeedResult; snap: HorizonSnapshot }[] = [];
  if (report) {
    for (const r of report.seedResults) {
      const snap = r.snapshots[viewHorizon];
      if (!snap) continue;
      if (viewStatus === 'survived' && snap.status !== 'survived' && snap.status !== 'cap_reached') continue;
      if (viewStatus === 'busted' && snap.status !== 'busted' && snap.status !== 'stopped') continue;
      detailRows.push({ r, snap });
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !running) openBacktestModal(false);
      }}
    >
      <div className="modal" style={{ maxWidth: 1060 }}>
        <div className="modal-header">
          <h2>Strategy Backtest Lab (Dry-Run)</h2>
          <button
            type="button"
            className="close-btn"
            onClick={() => {
              if (running) {
                cancelRef.current = true;
                terminatePool();
                setRunning(false);
              }
              openBacktestModal(false);
            }}
          >
            &times;
          </button>
        </div>

        <div className="modal-tabs">
          <button type="button" className={`modal-tab ${tab === 'batch' ? 'active' : ''}`} onClick={() => setTab('batch')}>
            Parallel Multi-Seed Batch (1k → 1M + Bust)
          </button>
          <button type="button" className={`modal-tab ${tab === 'single' ? 'active' : ''}`} onClick={() => setTab('single')}>
            Single-Seed Quick Dry-Run
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            background: 'var(--bg-card)',
            border: '1px solid var(--border)',
            borderRadius: 8,
            padding: '8px 12px',
          }}
        >
          <p className="hint" style={{ margin: 0 }}>
            Testing <b>{activeStrat.name}</b> on <b>{btGameName}</b> ({btSetup}) using Stake’s HMAC-SHA256 RNG, without touching your wallet.
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700 }}>Game:</span>
            <select
              value={btGame}
              disabled={running}
              onChange={(e) => setBtGame(e.target.value as GameId)}
              style={{ background: 'var(--bg-input)', color: '#fff', border: '1px solid var(--border)', borderRadius: 6, padding: '5px 8px', fontSize: 12.5, fontWeight: 600 }}
            >
              {ALL_GAMES.filter((g) => GAME_ADAPTERS[g.id]).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700 }}>Strategy:</span>
            <select
              value={activeStrat.id}
              disabled={running || strategies.length === 0}
              onChange={(e) => setActiveStrategyId(e.target.value)}
              style={{
                background: 'var(--bg-input)',
                color: '#fff',
                border: '1px solid var(--border)',
                borderRadius: 6,
                padding: '5px 8px',
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {strategies.length === 0 ? (
                <option value="">Flat 2× Baseline (No custom strategy)</option>
              ) : (
                strategies.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {tab === 'batch' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-group">
              <div className="field-header">
                <span>Stake Previous Seed Pairs (JSON array or lines: <code>serverSeed, clientSeed, nonce</code>)</span>
                <span className={`bt-seed-badge ${parsedSeeds.length === 0 ? 'empty' : ''}`}>
                  {parsedSeeds.length} seed pair{parsedSeeds.length === 1 ? '' : 's'} parsed
                </span>
              </div>
              <textarea
                className="mono"
                style={{
                  width: '100%',
                  height: 110,
                  background: 'var(--bg-input)',
                  color: '#fff',
                  border: '2px solid var(--border)',
                  borderRadius: 6,
                  padding: 9,
                  resize: 'vertical',
                }}
                value={seedsText}
                onChange={(e) => setSeedsText(e.target.value)}
                placeholder={'Paste 100 Stake seeds here, e.g.:\nserverSeed1,clientSeed1,1\nserverSeed2,clientSeed2,1'}
              />
              <div className="btn-row" style={{ marginTop: 4 }}>
                <label className="sec-btn sm" style={{ cursor: 'pointer' }}>
                  Upload JSON / CSV / TXT
                  <input
                    type="file"
                    accept=".json,.csv,.txt"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setSeedsText(String(reader.result ?? ''));
                      reader.readAsText(file);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="sec-btn sm"
                  onClick={() => {
                    const lines: string[] = [];
                    for (let i = 0; i < (pro ? 100 : FREE_LIMITS.seeds); i++) lines.push(`${randomHex(32)},${randomHex(8)},1`);
                    setSeedsText(lines.join('\n'));
                  }}
                >
                  Generate {pro ? 100 : FREE_LIMITS.seeds} Sample Seeds
                </button>
                <button type="button" className="sec-btn sm" onClick={() => setSeedsText('')}>
                  Clear
                </button>
              </div>
            </div>

            <div className="bt-horizon-bar">
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>Horizons:</span>
              {[1000, 5000, 10000, 100000, 1000000].map((hz) => (
                <label key={hz} className="bt-hz-chip">
                  <input
                    type="checkbox"
                    checked={selectedHorizons.includes(hz)}
                    onChange={(e) => {
                      if (e.target.checked && hz > FREE_LIMITS.horizon && !requirePro('1,000,000-bet backtests are part of Pro.')) return;
                      setSelectedHorizons((prev) =>
                        e.target.checked ? [...prev, hz] : prev.filter((x) => x !== hz)
                      );
                    }}
                  />{' '}
                  {hz.toLocaleString('en-IN')}
                  {!pro && hz > FREE_LIMITS.horizon && <span className="pro-tag">PRO</span>}
                </label>
              ))}
              <label className="bt-hz-chip" style={{ borderColor: '#773647' }}>
                <input type="checkbox" checked={includeBust} onChange={(e) => {
                  if (e.target.checked && !requirePro('"To bust" backtests are part of Pro.')) return;
                  setIncludeBust(e.target.checked);
                }} /> To Bust{!pro && <span className="pro-tag">PRO</span>}
              </label>
              <label className="bt-hz-chip" style={{ marginLeft: 'auto' }}>
                <input type="checkbox" checked={ignoreStops} onChange={(e) => setIgnoreStops(e.target.checked)} /> Ignore Stop Rules
              </label>
            </div>

            <div className="cond-grid">
              <div className="field-group">
                <div className="field-header"><span>Starting Wallet / Seed ({sym})</span></div>
                <div className="input-box">
                  <span className="input-prefix">{sym}</span>
                  <input type="number" step="any" min="0" value={batchStartBal} onChange={(e) => setBatchStartBal(e.target.value)} />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>Starting Vault / Seed ({sym})</span></div>
                <div className="input-box">
                  <span className="input-prefix">{sym}</span>
                  <input type="number" step="any" min="0" value={batchStartVault} onChange={(e) => setBatchStartVault(e.target.value)} />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>To-Bust Safety Cap</span></div>
                <div className="input-box">
                  <select value={bustCap} onChange={(e) => setBustCap(Number(e.target.value))}>
                    <option value={2000000}>2,000,000 Bets</option>
                    <option value={5000000}>5,000,000 Bets</option>
                    <option value={10000000}>10,000,000 Bets</option>
                  </select>
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>Parallel Workers</span></div>
                <div className="input-box">
                  <select value={workerCount} onChange={(e) => setWorkerCount(Number(e.target.value))}>
                    <option value={defaultThreads}>Auto ({defaultThreads} Threads)</option>
                    <option value={2}>2 Threads</option>
                    <option value={4}>4 Threads</option>
                    <option value={8}>8 Threads</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="btn-row" style={{ justifyContent: 'space-between' }}>
              <div className="btn-row">
                <button type="button" className="sec-btn accent" disabled={running} onClick={runBatch}>
                  Run Parallel Backtest
                </button>
                {running && (
                  <button
                    type="button"
                    className="sec-btn danger"
                    onClick={() => {
                      cancelRef.current = true;
                      terminatePool();
                      setRunning(false);
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
              <div className="btn-row">
                <button type="button" className="sec-btn sm" disabled={!report} onClick={exportCsv}>
                  Export All CSV
                </button>
              </div>
            </div>

            {progress && (
              <div className="bt-progress-wrap">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
                  <span>{progress.text}</span>
                  <span style={{ color: 'var(--green)' }}>{progress.speed}</span>
                </div>
                <div className="bt-progress-track">
                  <div className="bt-progress-fill" style={{ width: `${progress.pct}%` }} />
                </div>
              </div>
            )}

            <div className="field-group">
              <div className="field-header"><span>Aggregated Results Across All Seeds (By Horizon)</span></div>
              <div className="bt-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Horizon</th>
                      <th>Survival</th>
                      <th>Profitable</th>
                      <th>Avg Profit</th>
                      <th>Median Profit</th>
                      <th>Best / Worst</th>
                      <th>Avg Vault</th>
                      <th>Avg Wagered</th>
                      <th>Avg Bets</th>
                      <th>Worst DD</th>
                      <th>Max W/L</th>
                      <th>Reloads</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!report ? (
                      <tr>
                        <td colSpan={12} className="hint" style={{ textAlign: 'center', padding: 14 }}>
                          Paste seeds and click Run Parallel Backtest to compare 1k, 5k, 10k, 100k, 1M &amp; To-Bust results.
                        </td>
                      </tr>
                    ) : (
                      horizonKeys.map((k) => {
                        const snaps = report.seedResults.map((r) => r.snapshots[k]).filter(Boolean);
                        const n = snaps.length;
                        if (!n) return null;
                        const survived = snaps.filter((s) => s.status === 'survived' || s.status === 'cap_reached').length;
                        const prof = snaps.filter((s) => s.netProfit > 0).length;
                        const profits = snaps.map((s) => s.netProfit);
                        const avgP = profits.reduce((a, b) => a + b, 0) / n;
                        const medP = medianOf(profits);
                        const bestP = Math.max(...profits);
                        const worstP = Math.min(...profits);
                        const avgVault = snaps.reduce((a, s) => a + s.finalVault, 0) / n;
                        const avgWag = snaps.reduce((a, s) => a + s.wagered, 0) / n;
                        const avgBets = snaps.reduce((a, s) => a + s.bets, 0) / n;
                        const worstDd = Math.max(...snaps.map((s) => s.maxDrawdown));
                        const maxW = Math.max(...snaps.map((s) => s.maxWinStreak));
                        const maxL = Math.max(...snaps.map((s) => s.maxLossStreak));
                        const reloads = snaps.reduce((a, s) => a + s.reloads, 0);
                        return (
                          <tr key={k}>
                            <td><b>{k === 'bust' ? 'To Bust' : `${Number(k).toLocaleString('en-IN')} Bets`}</b></td>
                            <td className={survived === n ? 'win-txt' : survived === 0 ? 'loss-txt' : ''}>
                              {survived}/{n} ({((survived / n) * 100).toFixed(1)}%)
                            </td>
                            <td>{prof}/{n} ({((prof / n) * 100).toFixed(1)}%)</td>
                            <td className={avgP >= 0 ? 'win-txt' : 'loss-txt'}>
                              {avgP > 0 ? '+' : ''}{formatINR(avgP, sym)}
                            </td>
                            <td className={medP >= 0 ? 'win-txt' : 'loss-txt'}>
                              {medP > 0 ? '+' : ''}{formatINR(medP, sym)}
                            </td>
                            <td>
                              <span className="win-txt">+{formatINR(bestP, sym)}</span> /{' '}
                              <span className="loss-txt">{formatINR(worstP, sym)}</span>
                            </td>
                            <td className="vault-txt">{formatINR(avgVault, sym)}</td>
                            <td>{formatINR(avgWag, sym)}</td>
                            <td>{Math.round(avgBets).toLocaleString('en-IN')}</td>
                            <td className="loss-txt">-{formatINR(worstDd, sym)}</td>
                            <td><span className="win-txt">{maxW}W</span> / <span className="loss-txt">{maxL}L</span></td>
                            <td>{reloads.toLocaleString('en-IN')}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {report && (
              <div className="field-group">
                <div className="field-header">
                  <span>Per-Seed Breakdown ({detailRows.length}/{report.seedResults.length})</span>
                  <div className="btn-row">
                    <select className="ls-select" value={viewHorizon} onChange={(e) => setViewHorizon(e.target.value)}>
                      {horizonKeys.slice().reverse().map((k) => (
                        <option key={k} value={k}>
                          View: {k === 'bust' ? 'To Bust' : `${Number(k).toLocaleString('en-IN')} Bets`}
                        </option>
                      ))}
                    </select>
                    <select
                      className="ls-select"
                      value={viewStatus}
                      onChange={(e) => setViewStatus(e.target.value as 'all' | 'survived' | 'busted')}
                    >
                      <option value="all">Status: All</option>
                      <option value="survived">Survived Only</option>
                      <option value="busted">Busted Only</option>
                    </select>
                  </div>
                </div>
                <div className="bt-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Server Seed</th>
                        <th>Client</th>
                        <th>Nonce</th>
                        <th>Outcome</th>
                        <th>Bets</th>
                        <th>Net Profit</th>
                        <th>Final Net</th>
                        <th>Vault</th>
                        <th>Wagered</th>
                        <th>Max DD</th>
                        <th>Max W/L</th>
                        <th>High Bet</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailRows.map(({ r, snap }) => {
                        const isOk = snap.status === 'survived' || snap.status === 'cap_reached';
                        return (
                          <tr key={r.seedIdx}>
                            <td>{r.seedIdx + 1}</td>
                            <td className="mono" title={r.serverSeed}>{r.serverSeed.slice(0, 12)}…</td>
                            <td className="mono">{r.clientSeed}</td>
                            <td>{r.startNonce}</td>
                            <td className={isOk ? 'win-txt' : snap.status === 'stopped' ? 'stop-txt' : 'loss-txt'}>
                              {snap.status === 'survived' ? 'Survived' : snap.stopReason || snap.status}
                            </td>
                            <td>{snap.bets.toLocaleString('en-IN')}</td>
                            <td className={snap.netProfit >= 0 ? 'win-txt' : 'loss-txt'}>
                              {snap.netProfit > 0 ? '+' : ''}{formatINR(snap.netProfit, sym)}
                            </td>
                            <td>{formatINR(snap.finalNet, sym)}</td>
                            <td className="vault-txt">{formatINR(snap.finalVault, sym)}</td>
                            <td>{formatINR(snap.wagered, sym)}</td>
                            <td className="loss-txt">-{formatINR(snap.maxDrawdown, sym)}</td>
                            <td><span className="win-txt">{snap.maxWinStreak}W</span> / <span className="loss-txt">{snap.maxLossStreak}L</span></td>
                            <td>{formatINR(snap.highestBet, sym)}</td>
                            <td>
                              <button
                                type="button"
                                className="verify-row-btn"
                                onClick={() => {
                                  loadCustomSeeds(r.serverSeed, r.clientSeed, r.startNonce);
                                  openBacktestModal(false);
                                }}
                              >
                                Load
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="cond-grid">
              <div className="field-group">
                <div className="field-header"><span>Simulated Bets</span></div>
                <div className="input-box">
                  <select value={singleBets} onChange={(e) => setSingleBets(Number(e.target.value))}>
                    <option value={1000}>1,000 Bets</option>
                    <option value={5000}>5,000 Bets</option>
                    <option value={10000}>10,000 Bets</option>
                    <option value={50000}>50,000 Bets</option>
                    <option value={100000}>100,000 Bets</option>
                  </select>
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>Starting Wallet ({sym})</span></div>
                <div className="input-box">
                  <span className="input-prefix">{sym}</span>
                  <input type="number" step="any" min="0" value={singleBal} onChange={(e) => setSingleBal(e.target.value)} />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>Starting Vault ({sym})</span></div>
                <div className="input-box">
                  <span className="input-prefix">{sym}</span>
                  <input type="number" step="any" min="0" value={singleVault} onChange={(e) => setSingleVault(e.target.value)} />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>RNG Seed Source</span></div>
                <div className="input-box">
                  <select value={singleSeedMode} onChange={(e) => setSingleSeedMode(e.target.value as 'random' | 'active')}>
                    <option value="random">Fresh Random Seed</option>
                    <option value="active">Active Stake Seed &amp; Nonce</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="btn-row">
              <button type="button" className="sec-btn accent" onClick={runSingleDryRun}>
                Run Simulation
              </button>
              <span className="hint">{singleRes ? singleRes.status : 'Configure parameters and click Run Simulation.'}</span>
            </div>

            <div className="bt-summary-grid">
              <div className="vault-stat-box"><small>Final Net Worth</small><b>{singleRes ? formatINR(singleRes.finalNet, sym) : '—'}</b></div>
              <div className="vault-stat-box">
                <small>Total Profit</small>
                <b style={{ color: singleRes ? (singleRes.profit >= 0 ? 'var(--green)' : 'var(--red)') : undefined }}>
                  {singleRes ? `${singleRes.profit > 0 ? '+' : ''}${formatINR(singleRes.profit, sym)}` : '—'}
                </b>
              </div>
              <div className="vault-stat-box"><small>Total Wagered</small><b>{singleRes ? formatINR(singleRes.wagered, sym) : '—'}</b></div>
              <div className="vault-stat-box"><small>Bets Completed</small><b>{singleRes ? singleRes.betsDone : '—'}</b></div>
              <div className="vault-stat-box"><small>Final Wallet / Vault</small><b>{singleRes ? singleRes.splitBal : '—'}</b></div>
              <div className="vault-stat-box"><small>Peak / Max Drawdown</small><b>{singleRes ? singleRes.peakDd : '—'}</b></div>
              <div className="vault-stat-box"><small>Max Streak (W / L)</small><b>{singleRes ? singleRes.streaks : '—'}</b></div>
              <div className="vault-stat-box"><small>Max Bet / Reloads</small><b>{singleRes ? singleRes.maxBetRel : '—'}</b></div>
            </div>

            <div className="bt-chart-wrap">
              <ProfitCurveCanvas points={singleRes ? singleRes.pts : [{ betNum: 0, roll: null, profit: 0 }]} interactiveTooltip={false} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
