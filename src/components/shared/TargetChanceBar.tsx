import React, { useEffect, useState } from 'react';
import type { GameRunner } from '../../hooks/useGameRunner';

/** Target multiplier ⇄ win chance inputs (Limbo, Crash, Slide, Hilo auto-cashout). Edits apply on blur / Enter. */
export const TargetChanceBar: React.FC<{ runner: GameRunner; paramKey: string; label: string; disabled?: boolean }> = ({
  runner, paramKey, label, disabled,
}) => {
  const target = Number(runner.params[paramKey]) || 2;
  const [mText, setMText] = useState(target.toFixed(2));
  const [cText, setCText] = useState((99 / target).toFixed(4));
  useEffect(() => {
    setMText(target.toFixed(2));
    setCText((99 / target).toFixed(4));
  }, [target]);

  const commitMult = (raw: string) => {
    const v = Math.min(1_000_000, Math.max(1.01, Number.parseFloat(raw) || 2));
    runner.setParams({ [paramKey]: Math.round(v * 100) / 100 });
  };
  const commitChance = (raw: string) => {
    const c = Math.min(98, Math.max(0.0001, Number.parseFloat(raw) || 49.5));
    commitMult(String(99 / c));
  };

  return (
    <div className="params-bar" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <div className="field-group">
        <div className="field-header"><span>{label}</span></div>
        <div className="input-box">
          <input type="number" min={1.01} step="any" disabled={disabled} value={mText}
            onChange={(e) => setMText(e.target.value)} onBlur={(e) => commitMult(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && commitMult((e.target as HTMLInputElement).value)} />
          <span className="input-suffix">×</span>
        </div>
      </div>
      <div className="field-group">
        <div className="field-header"><span>Win chance</span></div>
        <div className="input-box">
          <input type="number" min={0.0001} max={98} step="any" disabled={disabled} value={cText}
            onChange={(e) => setCText(e.target.value)} onBlur={(e) => commitChance(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && commitChance((e.target as HTMLInputElement).value)} />
          <span className="input-suffix">%</span>
        </div>
      </div>
    </div>
  );
};
