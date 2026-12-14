import React from 'react';
import { ALL_GAMES } from '../../engine/games';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const GameInfoModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.gameInfoModalOpen);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const openGameInfoModal = useSimulatorStore((s) => s.openGameInfoModal);

  if (!open) return null;
  const meta = ALL_GAMES.find((g) => g.id === activeGame) ?? ALL_GAMES[0];

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) openGameInfoModal(false);
      }}
    >
      <div className="modal" style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <h2>{meta.name} — Rules, Fairness &amp; Hotkeys</h2>
          <button type="button" className="close-btn" onClick={() => openGameInfoModal(false)}>
            &times;
          </button>
        </div>

        <div className="hint">
          <p>
            <b>{meta.name} ({meta.rtpLabel}):</b> {meta.tagline}.
          </p>
          <br />
          <p>
            <b>Provably Fair Engine:</b> All 18 games use Stake’s deterministic{' '}
            <code>HMAC-SHA256(serverSeed, clientSeed:nonce:cursor)</code> byte generator (and Crash uses the backward
            SHA-256 hash chain + 2⁵² curve). Paper money only — built for strategy research and simulation.
          </p>
          <br />
          <p><b>Dice Hotkeys (enable in ⚙️ Settings):</b></p>
        </div>

        <table className="hotkey-table">
          <tbody>
            <tr><td><span className="kbd">Space</span></td><td>Place Bet / Start or Stop Auto &amp; Strategy</td></tr>
            <tr><td><span className="kbd">S</span></td><td>Double Bet (2×)</td></tr>
            <tr><td><span className="kbd">A</span></td><td>Halve Bet (½)</td></tr>
            <tr><td><span className="kbd">D</span></td><td>Zero Bet (0.00)</td></tr>
            <tr><td><span className="kbd">Q</span></td><td>Switch Roll Over / Roll Under</td></tr>
            <tr><td><span className="kbd">W</span></td><td>Raise Win Chance (+1%)</td></tr>
            <tr><td><span className="kbd">E</span></td><td>Lower Win Chance (-1%)</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
