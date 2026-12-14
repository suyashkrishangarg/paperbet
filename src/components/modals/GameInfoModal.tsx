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
          <h2>{meta.name}: rules and hotkeys</h2>
          <button type="button" className="close-btn" aria-label="Close" onClick={() => openGameInfoModal(false)}>
            &times;
          </button>
        </div>

        <div className="hint">
          <p>
            <b>{meta.name} ({meta.rtpLabel}):</b> {meta.tagline}.
          </p>
          <br />
          <p>
            <b>Provably fair:</b> All 18 games use Stake’s deterministic{' '}
            <code>HMAC-SHA256(serverSeed, clientSeed:nonce:cursor)</code> byte generator (and Crash uses the backward
            SHA-256 hash chain + 2⁵² curve). Paper money only — built for strategy research and simulation.
          </p>
          <br />
          <p><b>Dice hotkeys (turn on in settings):</b></p>
        </div>

        <table className="hotkey-table">
          <tbody>
            <tr><td><span className="kbd">Space</span></td><td>Place a bet, or start and stop auto</td></tr>
            <tr><td><span className="kbd">S</span></td><td>Double bet (2×)</td></tr>
            <tr><td><span className="kbd">A</span></td><td>Halve bet (½)</td></tr>
            <tr><td><span className="kbd">D</span></td><td>Zero bet (0.00)</td></tr>
            <tr><td><span className="kbd">Q</span></td><td>Switch roll over and roll under</td></tr>
            <tr><td><span className="kbd">W</span></td><td>Raise win chance (+1%)</td></tr>
            <tr><td><span className="kbd">E</span></td><td>Lower win chance (-1%)</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};
