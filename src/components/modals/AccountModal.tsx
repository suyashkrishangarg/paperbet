import { Download, LogOut, Upload, User } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { formatINR } from '../../engine/math';
import { useAuthStore } from '../../store/useAuthStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const AccountModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.accountModalOpen);
  const openAccountModal = useSimulatorStore((s) => s.openAccountModal);
  const balance = useSimulatorStore((s) => s.balance);
  const vaultBalance = useSimulatorStore((s) => s.vaultBalance);
  const liveStats = useSimulatorStore((s) => s.liveStats);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);

  const currentUser = useAuthStore((s) => s.currentUser);
  const accounts = useAuthStore((s) => s.accounts);
  const register = useAuthStore((s) => s.register);
  const login = useAuthStore((s) => s.login);
  const logout = useAuthStore((s) => s.logout);
  const exportAccountJson = useAuthStore((s) => s.exportAccountJson);
  const importAccountJson = useAuthStore((s) => s.importAccountJson);

  const [tab, setTab] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [keepGuest, setKeepGuest] = useState(true);
  const [feedback, setFeedback] = useState<{ text: string; isErr: boolean } | null>(null);

  useEffect(() => {
    if (open) {
      setFeedback(null);
    }
  }, [open]);

  if (!open) return null;

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    const res = register({ username, email, password, keepGuestProgress: keepGuest });
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'Failed to register.', isErr: true });
      return;
    }
    setFeedback({ text: 'Account created & progress saved locally!', isErr: false });
    setPassword('');
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = login({ identifier, password });
    if (!res.ok) {
      setFeedback({ text: res.error ?? 'Login failed.', isErr: true });
      return;
    }
    setFeedback({ text: 'Signed in & restored your saved progress!', isErr: false });
    setPassword('');
  };

  const handleDownloadBackup = () => {
    const json = exportAccountJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stake-sim-backup-${currentUser?.username ?? 'guest'}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) openAccountModal(false);
      }}
    >
      <div className="modal" style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <h2>
            <User size={18} />
            {currentUser ? `Account: ${currentUser.username}` : 'Player account (save progress)'}
          </h2>
          <button type="button" className="close-btn" onClick={() => openAccountModal(false)}>
            &times;
          </button>
        </div>

        {currentUser ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="vault-summary-grid">
              <div className="vault-stat-box">
                <small>Wallet + Vault</small>
                <b style={{ color: 'var(--green)' }}>{formatINR(balance + vaultBalance, sym)}</b>
              </div>
              <div className="vault-stat-box">
                <small>Total wagered</small>
                <b>{formatINR(liveStats.wagered, sym)}</b>
              </div>
              <div className="vault-stat-box">
                <small>Total bets</small>
                <b>{liveStats.bets.toLocaleString('en-IN')}</b>
              </div>
            </div>

            <p className="hint">
              Signed in as <b>{currentUser.username}</b>
              {currentUser.email ? ` (${currentUser.email})` : ''}. Your balance, vault, seeds, strategies, and stats
              auto-save to this browser on every roll. Export a backup JSON anytime to move devices.
            </p>

            <div className="btn-row">
              <button type="button" className="sec-btn accent" onClick={handleDownloadBackup}>
                <Download size={14} /> Export Backup JSON
              </button>
              <label className="sec-btn" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Import Backup
                <input
                  type="file"
                  accept=".json"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const res = importAccountJson(String(reader.result ?? ''));
                      setFeedback({
                        text: res.ok ? 'Backup restored!' : res.error ?? 'Import failed',
                        isErr: !res.ok,
                      });
                    };
                    reader.readAsText(file);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                className="sec-btn danger"
                style={{ marginLeft: 'auto' }}
                onClick={() => {
                  logout();
                  setFeedback({ text: 'Signed out. Progress safely stored for next login.', isErr: false });
                }}
              >
                <LogOut size={14} /> Sign Out
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="modal-tabs">
              <button
                type="button"
                className={`modal-tab ${tab === 'register' ? 'active' : ''}`}
                onClick={() => {
                  setTab('register');
                  setFeedback(null);
                }}
              >
                Create Account
              </button>
              <button
                type="button"
                className={`modal-tab ${tab === 'login' ? 'active' : ''}`}
                onClick={() => {
                  setTab('login');
                  setFeedback(null);
                }}
              >
                Sign In ({accounts.length})
              </button>
            </div>

            {tab === 'register' ? (
              <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field-group">
                  <div className="field-header"><span>Username</span></div>
                  <div className="input-box">
                    <input
                      type="text"
                      required
                      minLength={3}
                      placeholder="e.g. AceRoller"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </div>
                </div>
                <div className="field-group">
                  <div className="field-header"><span>Email (Optional)</span></div>
                  <div className="input-box">
                    <input
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>
                <div className="field-group">
                  <div className="field-header"><span>Password (SHA-256 salted locally)</span></div>
                  <div className="input-box">
                    <input
                      type="password"
                      required
                      minLength={4}
                      placeholder="At least 4 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>
                <label className="av-check-row">
                  <span>Keep current guest wallet &amp; strategies</span>
                  <input type="checkbox" checked={keepGuest} onChange={(e) => setKeepGuest(e.target.checked)} />
                </label>
                <button type="submit" className="primary-btn">
                  Create Account &amp; Save Progress
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="field-group">
                  <div className="field-header"><span>Username or Email</span></div>
                  <div className="input-box">
                    <input
                      type="text"
                      required
                      placeholder="Username or email"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                    />
                  </div>
                </div>
                <div className="field-group">
                  <div className="field-header"><span>Password</span></div>
                  <div className="input-box">
                    <input
                      type="password"
                      required
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                </div>
                <button type="submit" className="primary-btn">
                  Sign In &amp; Load Progress
                </button>
              </form>
            )}
          </>
        )}

        {feedback && (
          <div className={`status-line ${feedback.isErr ? 'warn' : 'ok'}`}>{feedback.text}</div>
        )}
      </div>
    </div>
  );
};
