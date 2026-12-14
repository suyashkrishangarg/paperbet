import React, { useMemo, useState } from 'react';
import { formatINR } from '../../engine/math';
import { ALL_GAMES } from '../../engine/games';

const gameName = (id: string) => ALL_GAMES.find((g) => g.id === id)?.name ?? id;
import { useSimulatorStore } from '../../store/useSimulatorStore';

type LogFilter = 'all' | 'wins' | 'losses' | 'events';

export const BetLogTable: React.FC = () => {
  const betLog = useSimulatorStore((s) => s.betLog);
  const settings = useSimulatorStore((s) => s.settings);
  const seeds = useSimulatorStore((s) => s.seeds);
  const updateSettings = useSimulatorStore((s) => s.updateSettings);
  const clearBetLog = useSimulatorStore((s) => s.clearBetLog);
  const openFairnessModal = useSimulatorStore((s) => s.openFairnessModal);

  const [filter, setFilter] = useState<LogFilter>('all');
  const sym = settings.currencySymbol;

  const filtered = useMemo(() => {
    if (filter === 'all') return betLog;
    if (filter === 'wins') return betLog.filter((e) => !e.isStopEvent && !e.isReloadEvent && e.won);
    if (filter === 'losses') return betLog.filter((e) => !e.isStopEvent && !e.isReloadEvent && !e.won);
    return betLog.filter((e) => e.isStopEvent || e.isReloadEvent || (e.vaultedAmt ?? 0) > 0);
  }, [betLog, filter]);

  const visibleRows = filtered.slice(0, 180);

  const exportCsv = () => {
    const header = 'Game,Nonce,Outcome,Target,Bet,Multiplier,Result,Payout,NetProfit,Note\n';
    const rows = betLog
      .slice()
      .reverse()
      .map((r) => {
        const resCell = r.isStopEvent ? 'STOPPED' : r.isReloadEvent ? 'RELOAD' : r.won ? 'WIN' : 'LOSS';
        return `${r.gameId},${r.nonce},"${r.outcome.replace(/"/g, '""')}","${r.targetLabel.replace(/"/g, '""')}",${r.bet},${r.multiplier.toFixed(4)},${resCell},${r.payout},${r.netProfit},"${(r.note || '').replace(/"/g, '""')}"`;
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stake-sim-log-nonce-${seeds.nonce}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="log-card">
      <div className="log-header">
        <div className="log-header-left">
          <h3>
            Bet log ({filtered.length}
            {filtered.length !== betLog.length ? `/${betLog.length}` : ''})
          </h3>
          <div className="log-filter-pills">
            {(['all', 'wins', 'losses', 'events'] as LogFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                className={`log-filter-pill ${filter === f ? 'active' : ''}`}
                onClick={() => setFilter(f)}
              >
                {f === 'all' ? 'All' : f === 'wins' ? 'Wins' : f === 'losses' ? 'Losses' : 'Vault & stops'}
              </button>
            ))}
          </div>
        </div>

        <div className="log-header-controls">
          <label className="log-toggle-label">
            <input
              type="checkbox"
              checked={settings.logStopEvents}
              onChange={(e) => updateSettings({ logStopEvents: e.target.checked })}
            />
            <span>Show stops &amp; reloads</span>
          </label>
          <button type="button" className="sec-btn sm" onClick={exportCsv}>
            Export CSV
          </button>
          <button type="button" className="sec-btn sm" onClick={clearBetLog}>
            Clear
          </button>
        </div>
      </div>

      <div className="log-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Game</th>
              <th>Nonce</th>
              <th>Outcome</th>
              <th>Target</th>
              <th>Bet ({sym})</th>
              <th>Mult</th>
              <th>Result</th>
              <th>Payout ({sym})</th>
              <th>Net profit ({sym})</th>
              <th>Rule</th>
              <th>Fairness</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={11} className="hint" style={{ textAlign: 'center', padding: 14 }}>
                  No bets logged yet. Place a bet in any game above.
                </td>
              </tr>
            ) : (
              visibleRows.map((entry) => {
                if (entry.isStopEvent) {
                  return (
                    <tr key={entry.id} className="stop-row">
                      <td>{gameName(entry.gameId)}</td>
                      <td>{entry.nonce} (Next)</td>
                      <td>—</td>
                      <td>{entry.targetLabel}</td>
                      <td>{entry.bet > 0 ? formatINR(entry.bet, sym) : '—'}</td>
                      <td>{entry.multiplier.toFixed(4)}×</td>
                      <td className="stop-txt">Stopped</td>
                      <td>—</td>
                      <td>—</td>
                      <td className="stop-txt">{entry.note}</td>
                      <td>—</td>
                    </tr>
                  );
                }
                if (entry.isReloadEvent) {
                  return (
                    <tr key={entry.id} className="reload-row">
                      <td>{gameName(entry.gameId)}</td>
                      <td>{entry.nonce} (Reload)</td>
                      <td>—</td>
                      <td>{entry.targetLabel}</td>
                      <td>{formatINR(entry.bet, sym)}</td>
                      <td>{entry.multiplier.toFixed(4)}×</td>
                      <td className="reload-txt">Reload</td>
                      <td>+{formatINR(entry.payout, sym)}</td>
                      <td>—</td>
                      <td className="reload-txt">{entry.note}</td>
                      <td>—</td>
                    </tr>
                  );
                }
                const hasVault = (entry.vaultedAmt ?? 0) > 0;
                return (
                  <tr key={entry.id} className={hasVault ? 'vault-row' : undefined}>
                    <td>{gameName(entry.gameId)}</td>
                    <td>{entry.nonce}</td>
                    <td>
                      <b>{entry.outcome}</b>
                    </td>
                    <td>{entry.targetLabel}</td>
                    <td>{formatINR(entry.bet, sym)}</td>
                    <td>{entry.multiplier.toFixed(4)}×</td>
                    <td className={entry.won ? 'win-txt' : 'loss-txt'}>{entry.won ? 'Win' : 'Loss'}</td>
                    <td>{formatINR(entry.payout, sym)}</td>
                    <td className={entry.netProfit >= 0 ? 'win-txt' : 'loss-txt'}>
                      {entry.netProfit > 0 ? '+' : ''}
                      {formatINR(entry.netProfit, sym)}
                    </td>
                    <td className={hasVault ? 'vault-txt' : undefined} style={hasVault ? undefined : { color: 'var(--text-muted)' }}>
                      {entry.note || '—'}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="verify-row-btn"
                        onClick={() =>
                          openFairnessModal('verify', {
                            gameId: entry.gameId,
                            serverSeed: entry.serverSeed ?? seeds.serverSeed,
                            clientSeed: entry.clientSeed ?? seeds.clientSeed,
                            nonce: entry.nonce,
                          })
                        }
                      >
                        Verify
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
