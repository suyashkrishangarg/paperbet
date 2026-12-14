import React, { useEffect, useState } from 'react';
import { rollStakeDice } from '../../engine/games/dice';
import { rollKenoDraw } from '../../engine/games/keno';
import { rollLimbo } from '../../engine/games/limbo';
import { generateMineBoard } from '../../engine/games/mines';
import { rollPlinko } from '../../engine/games/plinko';
import { rollRoulette } from '../../engine/games/roulette';
import { sha256Hex } from '../../engine/provablyFair';
import type { GameId } from '../../engine/types';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const FairnessModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.fairnessModalOpen);
  const tab = useSimulatorStore((s) => s.fairnessTab);
  const preset = useSimulatorStore((s) => s.verifyPreset);
  const seeds = useSimulatorStore((s) => s.seeds);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const closeFairnessModal = useSimulatorStore((s) => s.closeFairnessModal);
  const openFairnessModal = useSimulatorStore((s) => s.openFairnessModal);
  const rotateSeeds = useSimulatorStore((s) => s.rotateSeeds);
  const setManualNonce = useSimulatorStore((s) => s.setManualNonce);
  const loadCustomSeeds = useSimulatorStore((s) => s.loadCustomSeeds);
  const randomizeNextClientSeed = useSimulatorStore((s) => s.randomizeNextClientSeed);

  const [nonceInput, setNonceInput] = useState(String(seeds.nonce));
  const [nextClientInput, setNextClientInput] = useState(seeds.nextClientSeed);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [vServer, setVServer] = useState('');
  const [vClient, setVClient] = useState('');
  const [vNonce, setVNonce] = useState('1');
  const [vGame, setVGame] = useState<GameId>('dice');
  const [previewNonce, setPreviewNonce] = useState<number | null>(null);

  useEffect(() => {
    setNonceInput(String(seeds.nonce));
    setNextClientInput(seeds.nextClientSeed);
  }, [seeds.nonce, seeds.nextClientSeed]);

  useEffect(() => {
    if (preset) {
      setVServer(preset.serverSeed);
      setVClient(preset.clientSeed);
      setVNonce(String(preset.nonce));
      setVGame(preset.gameId);
      setPreviewNonce(preset.nonce);
    } else if (open && !vServer) {
      setVGame(activeGame);
    }
  }, [preset, open, activeGame, vServer]);

  if (!open) return null;

  const copyText = (id: string, val: string) => {
    if (navigator.clipboard) void navigator.clipboard.writeText(val);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 900);
  };

  const activeServerHash = sha256Hex(seeds.serverSeed);
  const nextServerHash = sha256Hex(seeds.nextServerSeed);

  const startN = Math.max(0, Number.parseInt(vNonce, 10) || 0);
  const canVerify = vServer.trim().length > 0 && previewNonce !== null;
  const firstDice = canVerify ? rollStakeDice({ serverSeed: vServer.trim(), clientSeed: vClient, nonce: startN }) : null;

  const renderGameOutcomePreview = (n: number) => {
    const inp = { serverSeed: vServer.trim(), clientSeed: vClient, nonce: n };
    switch (vGame) {
      case 'limbo':
        return `${rollLimbo(inp).multiplier.toFixed(2)}×`;
      case 'mines':
        return `Mines(3): [${generateMineBoard(inp, 3).join(', ')}]`;
      case 'plinko': {
        const p = rollPlinko(inp, 16, 'medium');
        return `Bucket ${p.bucketIndex} (${p.multiplier}×)`;
      }
      case 'keno':
        return `Draw: [${rollKenoDraw(inp).join(', ')}]`;
      case 'roulette': {
        const r = rollRoulette(inp);
        return `Pocket ${r.pocket} (${r.color})`;
      }
      default:
        return `${rollStakeDice(inp).roll.toFixed(2)}`;
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeFairnessModal();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <h2>Fairness — Seeds &amp; Verify</h2>
          <button type="button" className="close-btn" onClick={closeFairnessModal}>
            &times;
          </button>
        </div>

        <div className="modal-tabs">
          <button
            type="button"
            className={`modal-tab ${tab === 'seeds' ? 'active' : ''}`}
            onClick={() => openFairnessModal('seeds')}
          >
            Seeds
          </button>
          <button
            type="button"
            className={`modal-tab ${tab === 'verify' ? 'active' : ''}`}
            onClick={() => openFairnessModal('verify')}
          >
            Verify / Load Stake Seed
          </button>
        </div>

        {tab === 'seeds' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="field-group">
              <div className="field-header"><span>Active client seed</span></div>
              <div className="input-box readonly">
                <input type="text" className="mono" readOnly value={seeds.clientSeed} />
                <button
                  type="button"
                  className="sec-btn"
                  style={{ borderRadius: 0, height: 35 }}
                  onClick={() => copyText('cs', seeds.clientSeed)}
                >
                  {copiedId === 'cs' ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>Active server seed (hashed)</span></div>
              <div className="input-box readonly">
                <input type="text" className="mono" readOnly value={activeServerHash} />
                <button
                  type="button"
                  className="sec-btn"
                  style={{ borderRadius: 0, height: 35 }}
                  onClick={() => copyText('sh', activeServerHash)}
                >
                  {copiedId === 'sh' ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field-group">
                <div className="field-header"><span>Total bets made with pair</span></div>
                <div className="input-box readonly">
                  <input type="text" className="mono" readOnly value={String(seeds.pairBets)} />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>Next bet nonce</span></div>
                <div className="input-box">
                  <input
                    type="number"
                    className="mono"
                    min="0"
                    step="1"
                    value={nonceInput}
                    onChange={(e) => setNonceInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="sec-btn"
                    style={{ borderRadius: 0, height: 35 }}
                    onClick={() => setManualNonce(Number.parseInt(nonceInput, 10) || 0)}
                  >
                    Set
                  </button>
                </div>
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '4px 0' }} />

            <div className="field-group">
              <div className="field-header"><span>New Client Seed (Rotate Seed Pair)</span></div>
              <div className="input-box">
                <input
                  type="text"
                  className="mono"
                  value={nextClientInput}
                  onChange={(e) => setNextClientInput(e.target.value)}
                />
                <button
                  type="button"
                  className="sec-btn"
                  title="Randomize client seed"
                  style={{ borderRadius: 0, height: 35 }}
                  onClick={randomizeNextClientSeed}
                >
                  🎲
                </button>
                <button
                  type="button"
                  className="sec-btn accent"
                  style={{ borderRadius: 0, height: 35 }}
                  onClick={() => {
                    if (!nextClientInput.trim()) return;
                    rotateSeeds(nextClientInput);
                  }}
                >
                  Change
                </button>
              </div>
            </div>

            <div className="field-group">
              <div className="field-header"><span>Next server seed (hashed)</span></div>
              <div className="input-box readonly">
                <input type="text" className="mono" readOnly value={nextServerHash} />
              </div>
            </div>

            {seeds.revealedServerSeed && (
              <div style={{ background: '#171920', padding: 10, borderRadius: 6, border: '1px solid var(--border)' }}>
                <div className="hint" style={{ marginBottom: 4 }}>
                  <b>Previous Unhashed Server Seed (Revealed):</b>
                </div>
                <div className="mono" style={{ wordBreak: 'break-all', color: 'var(--green)' }}>
                  {seeds.revealedServerSeed}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="hint">
              Paste any unhashed Stake <b>Server seed</b>, <b>Client seed</b>, and starting <b>Nonce</b> to verify
              outcomes across Stake Originals or load them live into the simulator.
            </p>

            <div className="field-group">
              <div className="field-header"><span>Server seed (unhashed)</span></div>
              <div className="input-box">
                <input
                  type="text"
                  className="mono"
                  placeholder="Paste unhashed 64-char Stake server seed"
                  value={vServer}
                  onChange={(e) => setVServer(e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 110px 130px', gap: 10 }}>
              <div className="field-group">
                <div className="field-header"><span>Client seed</span></div>
                <div className="input-box">
                  <input type="text" className="mono" value={vClient} onChange={(e) => setVClient(e.target.value)} />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>Start nonce</span></div>
                <div className="input-box">
                  <input
                    type="number"
                    className="mono"
                    min="0"
                    step="1"
                    value={vNonce}
                    onChange={(e) => setVNonce(e.target.value)}
                  />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header"><span>Game</span></div>
                <div className="input-box">
                  <select value={vGame} onChange={(e) => setVGame(e.target.value as GameId)}>
                    <option value="dice">Dice</option>
                    <option value="limbo">Limbo</option>
                    <option value="mines">Mines</option>
                    <option value="plinko">Plinko</option>
                    <option value="keno">Keno</option>
                    <option value="roulette">Roulette</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="btn-row">
              <button
                type="button"
                className="sec-btn accent"
                onClick={() => setPreviewNonce(Number.parseInt(vNonce, 10) || 0)}
              >
                Preview Next 25
              </button>
              <button
                type="button"
                className="sec-btn"
                style={{ background: '#009944' }}
                onClick={() => {
                  if (!vServer.trim() || !vClient) return;
                  loadCustomSeeds(vServer.trim(), vClient, Number.parseInt(vNonce, 10) || 0);
                  closeFairnessModal();
                }}
              >
                Load Seed &amp; Play Live
              </button>
              <button
                type="button"
                className="sec-btn"
                onClick={() => {
                  setVServer('EddieAlwaysWins');
                  setVClient('StakeIsGreatest');
                  setVNonce('69');
                  setVGame('dice');
                  setPreviewNonce(69);
                }}
              >
                Vector #1 (97.07)
              </button>
              <button
                type="button"
                className="sec-btn"
                onClick={() => {
                  setVServer('691922054928c927be2cf70614e59b9d12fec05a8686396f008c8e0c4978b8ca');
                  setVClient('111');
                  setVNonce('1');
                  setVGame('dice');
                  setPreviewNonce(1);
                }}
              >
                Vector #2 (53.11)
              </button>
            </div>

            {canVerify && firstDice && (
              <>
                <div className="hint mono" style={{ wordBreak: 'break-all' }}>
                  Server Seed SHA-256 Hash: {sha256Hex(vServer.trim())}
                </div>

                <div className="hmac-breakdown">
                  <div><b>Stake HMAC-SHA256 Calculation Breakdown (Nonce #{startN}):</b></div>
                  <div className="mono hmac-bytes">
                    HMAC-SHA256(<code>{vClient}:{startN}:0</code>) ={' '}
                    <span className="hl">{firstDice.fullHex.slice(0, 8)}</span>
                    {firstDice.fullHex.slice(8)}
                  </div>
                  <div className="mono">
                    Float = {firstDice.first4Bytes[0]}/256 + {firstDice.first4Bytes[1]}/256² +{' '}
                    {firstDice.first4Bytes[2]}/256³ + {firstDice.first4Bytes[3]}/256⁴ ={' '}
                    <b>{firstDice.float.toFixed(12)}</b>
                  </div>
                  {vGame === 'dice' && (
                    <div className="mono">
                      Dice Roll = floor({firstDice.float.toFixed(8)} × 10001) ÷ 100 ={' '}
                      <b style={{ color: 'var(--green)' }}>{firstDice.roll.toFixed(2)}</b>
                    </div>
                  )}
                </div>

                <div className="replay-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Nonce</th>
                        <th>HMAC (first 4B)</th>
                        <th>Float</th>
                        <th>Verified Outcome ({vGame.toUpperCase()})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: 25 }, (_, i) => {
                        const n = startN + i;
                        const d = rollStakeDice({ serverSeed: vServer.trim(), clientSeed: vClient, nonce: n });
                        return (
                          <tr key={n}>
                            <td>{n}</td>
                            <td className="mono">{d.first4Hex}</td>
                            <td className="mono">{d.float.toFixed(10)}</td>
                            <td>
                              <b>{renderGameOutcomePreview(n)}</b>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
