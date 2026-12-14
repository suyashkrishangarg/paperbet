import { ShieldCheck } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { getCurrencyMeta } from '../../engine/currencies';
import { ALL_GAMES } from '../../engine/games';
import { formatINR } from '../../engine/math';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const LiveBetsFeed: React.FC = () => {
  const betLog = useSimulatorStore((s) => s.betLog);
  const curCode = useSimulatorStore((s) => s.settings.currencyCode);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const launchGame = useSimulatorStore((s) => s.launchGame);
  const openFairnessModal = useSimulatorStore((s) => s.openFairnessModal);

  const curMeta = getCurrencyMeta(curCode, sym);
  const [tab, setTab] = useState<'all' | 'wins' | 'highmult'>('all');

  const realRows = useMemo(() => {
    const clean = betLog.filter((b) => !b.isStopEvent && !b.isReloadEvent);
    if (tab === 'wins') return clean.filter((b) => b.won).slice(0, 20);
    if (tab === 'highmult') return clean.filter((b) => b.won && b.multiplier >= 2).slice(0, 20);
    return clean.slice(0, 20);
  }, [betLog, tab]);

  return (
    <section className="home-section">
      <div className="home-section-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 className="home-h2">Your recent bets <span className="home-count">{betLog.length}</span></h2>
          <div className="log-filter-pills">
            {([
              ['all', 'All bets'],
              ['wins', 'Wins only'],
              ['highmult', 'High mult (≥2×)'],
            ] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`log-filter-pill ${tab === k ? 'active' : ''}`}
                onClick={() => setTab(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <button type="button" className="sec-btn sm" onClick={() => openFairnessModal('verify')}>
          <ShieldCheck size={13} /> Verify a bet
        </button>
      </div>

      <div className="log-scroll" style={{ maxHeight: 330 }}>
        <table className="bet-table">
          <thead>
            <tr>
              <th>Game</th>
              <th className="num">Nonce</th>
              <th className="num">Bet ({curMeta.code})</th>
              <th className="num">Multiplier</th>
              <th className="num">Payout</th>
              <th className="num">Profit</th>
              <th className="num">Verify</th>
            </tr>
          </thead>
          <tbody>
            {realRows.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 26, color: 'var(--text-muted)' }}>
                  No real bets in your session yet. Launch any Original above to roll and verify outcomes here.
                </td>
              </tr>
            ) : (
              realRows.map((b) => {
                const g = ALL_GAMES.find((x) => x.id === b.gameId);
                return (
                  <tr key={b.id}>
                    <td>
                      <button
                        type="button"
                        className="feed-game-link"
                        onClick={() => launchGame(b.gameId)}
                      >
                        {g?.name ?? b.gameId}
                      </button>
                    </td>
                    <td className="num mono" style={{ color: 'var(--text-muted)' }}>#{b.nonce}</td>
                    <td className="num mono">{formatINR(b.bet, curMeta.symbol)}</td>
                    <td className="num">
                      <span className={`mult-pill ${b.won ? (b.multiplier >= 10 ? 'mega' : 'win') : 'loss'}`}>
                        {b.multiplier.toFixed(2)}×
                      </span>
                    </td>
                    <td className="num mono">{formatINR(b.payout, curMeta.symbol)}</td>
                    <td className={`num mono ${b.netProfit > 0 ? 'pos' : b.netProfit < 0 ? 'neg' : ''}`}>
                      {b.netProfit > 0 ? '+' : ''}
                      {formatINR(b.netProfit, curMeta.symbol)}
                    </td>
                    <td className="num">
                      {b.serverSeed ? (
                        <button
                          type="button"
                          className="sec-btn sm"
                          onClick={() =>
                            openFairnessModal('verify', {
                              gameId: b.gameId,
                              serverSeed: b.serverSeed!,
                              clientSeed: b.clientSeed ?? '',
                              nonce: b.nonce,
                            })
                          }
                        >
                          Fairness
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
