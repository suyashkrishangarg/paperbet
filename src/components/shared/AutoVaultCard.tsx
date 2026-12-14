import { ChevronDown, Lock } from 'lucide-react';
import React, { useState } from 'react';
import { formatINR } from '../../engine/math';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const AutoVaultCard: React.FC = () => {
  const autoVault = useSimulatorStore((s) => s.autoVault);
  const autoReload = useSimulatorStore((s) => s.autoReload);
  const setAutoVault = useSimulatorStore((s) => s.setAutoVault);
  const setAutoReload = useSimulatorStore((s) => s.setAutoReload);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const [collapsed, setCollapsed] = useState(false);

  let statusText = 'Off';
  let statusColor = 'var(--text-muted)';
  if (autoVault.mode === 'profit') {
    statusText = `Profit ≥ ${formatINR(autoVault.threshold, sym)}`;
    statusColor = '#7ff2c8';
  } else if (autoVault.mode === 'balance') {
    statusText = `Balance ≥ ${formatINR(autoVault.threshold, sym)}`;
    statusColor = '#b8abff';
  } else if (autoReload.enabled) {
    statusText = 'Reload ON';
    statusColor = '#7ff2c8';
  }

  return (
    <div className="autovault-card">
      <div
        className="autovault-head"
        onClick={() => setCollapsed((c) => !c)}
        title="Click to expand/collapse Auto-Vault"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Lock size={14} />
          <span>Auto-Vault &amp; Reload</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, color: statusColor }}>{statusText}</span>
          <ChevronDown
            size={14}
            style={{
              color: 'var(--text-muted)',
              transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
              transition: 'transform 0.15s ease',
            }}
          />
        </div>
      </div>

      {!collapsed && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="field-group">
            <div className="field-header"><span>Auto-Deposit (Wallet → Vault)</span></div>
            <div className="input-box">
              <select
                value={autoVault.mode}
                onChange={(e) => setAutoVault({ mode: e.target.value as 'off' | 'profit' | 'balance' })}
              >
                <option value="off">Off</option>
                <option value="profit">Auto-Vault on Profit ({sym})</option>
                <option value="balance">Auto-Vault on Balance ({sym})</option>
              </select>
            </div>
          </div>

          {autoVault.mode !== 'off' && (
            <div className="autovault-grid">
              <div className="field-group">
                <div className="field-header">
                  <span>{autoVault.mode === 'profit' ? 'When Profit ≥' : 'When Balance ≥'}</span>
                </div>
                <div className="input-box">
                  <span className="input-prefix">{sym}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={autoVault.threshold}
                    onChange={(e) => setAutoVault({ threshold: Math.max(0, Number.parseFloat(e.target.value) || 0) })}
                  />
                </div>
              </div>
              <div className="field-group">
                <div className="field-header">
                  <span>{autoVault.mode === 'profit' ? 'Vault (0=Profit)' : 'Vault (0=Excess)'}</span>
                </div>
                <div className="input-box">
                  <span className="input-prefix">{sym}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={autoVault.amount}
                    onChange={(e) => setAutoVault({ amount: Math.max(0, Number.parseFloat(e.target.value) || 0) })}
                  />
                </div>
              </div>
            </div>
          )}

          <hr style={{ border: 'none', borderTop: '1px solid #2f323e', margin: '2px 0' }} />

          <label className="av-check-row">
            <span>Auto-Withdraw &amp; Restart on Bust</span>
            <input
              type="checkbox"
              checked={autoReload.enabled}
              onChange={(e) => setAutoReload({ enabled: e.target.checked })}
            />
          </label>

          {autoReload.enabled && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="field-group">
                <div className="field-header"><span>Reload Balance ({sym}, 0 = Start Bal)</span></div>
                <div className="input-box">
                  <span className="input-prefix">{sym}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={autoReload.target}
                    onChange={(e) => setAutoReload({ target: Math.max(0, Number.parseFloat(e.target.value) || 0) })}
                  />
                </div>
              </div>
              <div className="av-subhint">
                On bust/stop: refills wallet to{' '}
                <b>{autoReload.target > 0 ? formatINR(autoReload.target, sym) : 'starting balance'}</b> from
                Vault, resets strat &amp; continues.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
