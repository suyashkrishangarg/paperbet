import React, { useEffect, useState } from 'react';
import { formatINR, round8 } from '../../engine/math';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const RiskCalcModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.riskCalcModalOpen);
  const balance = useSimulatorStore((s) => s.balance);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const openRiskCalcModal = useSimulatorStore((s) => s.openRiskCalcModal);

  const [baseBet, setBaseBet] = useState('0.01');
  const [bankroll, setBankroll] = useState(String(balance));
  const [winChance, setWinChance] = useState('49.50');
  const [lossInc, setLossInc] = useState('100');

  useEffect(() => {
    if (open) {
      setBankroll(String(balance));
    }
  }, [open, balance]);

  if (!open) return null;

  const bBet = Math.max(0.00000001, Number.parseFloat(baseBet) || 0.01);
  const bRoll = Math.max(0, Number.parseFloat(bankroll) || 0);
  const wc = Math.min(98, Math.max(0.01, Number.parseFloat(winChance) || 49.5));
  const incPct = Math.max(0, Number.parseFloat(lossInc) || 0);
  const lossProb = 1 - wc / 100;

  let curBet = bBet;
  let cumLoss = 0;
  let maxSurv = 0;
  let bustBet = bBet;
  let foundBust = false;

  const rows: { s: number; curBet: number; cumLoss: number; pStreak: number; oneIn: number; survives: boolean }[] = [];
  for (let s = 1; s <= 25; s++) {
    cumLoss = round8(cumLoss + curBet);
    const survives = cumLoss <= bRoll + 1e-9;
    if (survives) maxSurv = s;
    else if (!foundBust) {
      foundBust = true;
      bustBet = curBet;
    }
    const pStreak = Math.pow(lossProb, s);
    rows.push({
      s,
      curBet,
      cumLoss,
      pStreak,
      oneIn: pStreak > 0 ? Math.round(1 / pStreak) : Infinity,
      survives,
    });
    curBet = round8(curBet * (1 + incPct / 100));
  }

  const nextBustLen = maxSurv + 1;
  const probBustIn1k = (1 - Math.pow(1 - Math.pow(lossProb, nextBustLen), Math.max(1, 1000 - nextBustLen + 1))) * 100;

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) openRiskCalcModal(false);
      }}
    >
      <div className="modal" style={{ maxWidth: 640 }}>
        <div className="modal-header">
          <h2>Risk &amp; Loss-Streak Calculator</h2>
          <button type="button" className="close-btn" onClick={() => openRiskCalcModal(false)}>
            &times;
          </button>
        </div>

        <div className="vault-summary-grid">
          <div className="vault-stat-box">
            <small>Max Survivable Losses</small>
            <b style={{ color: 'var(--green)' }}>{maxSurv} losses</b>
          </div>
          <div className="vault-stat-box">
            <small>Next Busting Bet</small>
            <b style={{ color: 'var(--amber)' }}>{foundBust ? formatINR(bustBet, sym) : '25+ safe'}</b>
          </div>
          <div className="vault-stat-box">
            <small>Bust Chance in 1,000 Bets</small>
            <b>{maxSurv >= 25 ? '<0.01%' : `${Math.min(100, probBustIn1k).toFixed(2)}%`}</b>
          </div>
        </div>

        <div className="cond-grid">
          <div className="field-group">
            <div className="field-header"><span>Base Bet ({sym})</span></div>
            <div className="input-box">
              <span className="input-prefix">{sym}</span>
              <input type="number" step="any" min="0" value={baseBet} onChange={(e) => setBaseBet(e.target.value)} />
            </div>
          </div>
          <div className="field-group">
            <div className="field-header"><span>Bankroll ({sym})</span></div>
            <div className="input-box">
              <span className="input-prefix">{sym}</span>
              <input type="number" step="any" min="0" value={bankroll} onChange={(e) => setBankroll(e.target.value)} />
            </div>
          </div>
          <div className="field-group">
            <div className="field-header"><span>Win Chance (%)</span></div>
            <div className="input-box">
              <input type="number" step="any" min="0.01" max="98" value={winChance} onChange={(e) => setWinChance(e.target.value)} />
              <span className="input-suffix">%</span>
            </div>
          </div>
          <div className="field-group">
            <div className="field-header"><span>On-Loss Increase (%)</span></div>
            <div className="input-box">
              <input type="number" step="any" min="0" value={lossInc} onChange={(e) => setLossInc(e.target.value)} />
              <span className="input-suffix">%</span>
            </div>
          </div>
        </div>

        <div className="replay-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Loss Streak</th>
                <th>Next Bet ({sym})</th>
                <th>Cumulative Loss ({sym})</th>
                <th>Streak Prob (1 in N)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.s}>
                  <td><b>{r.s}</b></td>
                  <td>{formatINR(r.curBet, sym)}</td>
                  <td>{formatINR(r.cumLoss, sym)}</td>
                  <td>{(r.pStreak * 100).toFixed(4)}% (1 in {r.oneIn.toLocaleString('en-IN')})</td>
                  <td className={r.survives ? 'win-txt' : 'loss-txt'}>{r.survives ? 'Survives' : 'Busts'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
