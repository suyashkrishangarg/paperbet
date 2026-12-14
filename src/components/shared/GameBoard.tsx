import React from 'react';
import { formatINR } from '../../engine/math';
import type { GameRunner } from '../../hooks/useGameRunner';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { GameFooter } from './GameFooter';

/** History pills (click to verify), stop banner, board content and footer: the same frame on every game. */
export const GameBoard: React.FC<{ runner: GameRunner; children: React.ReactNode; className?: string }> = ({ runner, children, className }) => {
  const recent = useSimulatorStore((s) => s.recentRolls);
  const seeds = useSimulatorStore((s) => s.seeds);
  const openFairnessModal = useSimulatorStore((s) => s.openFairnessModal);
  const mine = recent.filter((r) => r.gameId === runner.gameId);
  const banner = runner.stopBanner;

  return (
    <div className={`board ${className ?? ''}`}>
      <div className="history-strip">
        <div className="history-track">
          {mine.map((r) => (
            <button
              type="button"
              key={r.id}
              className={`hist-pill ${r.won ? 'win' : 'loss'}`}
              title={`Nonce #${r.nonce} · click to verify`}
              onClick={() =>
                openFairnessModal('verify', {
                  gameId: runner.gameId,
                  serverSeed: r.serverSeed ?? seeds.serverSeed,
                  clientSeed: r.clientSeed ?? seeds.clientSeed,
                  nonce: r.nonce,
                })
              }
            >
              {r.outcome}
            </button>
          ))}
        </div>
      </div>

      {banner && (
        <div className={`stop-banner ${banner.tone === 'danger' ? 'danger' : banner.tone === 'success' ? 'success' : ''}`}>
          <div>
            <div className="stop-banner-title">{banner.title}</div>
            <div className="stop-banner-detail" dangerouslySetInnerHTML={{ __html: banner.detailHtml }} />
          </div>
          <button type="button" className="stop-banner-close" onClick={() => runner.setStopBanner(null)} aria-label="Dismiss">
            &times;
          </button>
        </div>
      )}

      <div className="board-stage">{children}</div>
      <GameFooter />
    </div>
  );
};

/**
 * Big result number + win/loss line, shared by every game (the Dice-style readout).
 * Pass `idle` text to show before the first round.
 */
export const ResultReadout: React.FC<{
  runner: GameRunner;
  format?: (value: number) => string;
  idle: { value: string; sub: string };
  compact?: boolean;
}> = ({ runner, format, idle, compact }) => {
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const animations = useSimulatorStore((s) => s.settings.animations && !s.settings.instant && !s.settings.ultraFast);
  const lr = runner.lastRound;
  if (!lr) {
    return (
      <div className={`dice-readout ${compact ? 'compact' : ''}`}>
        <div className="dice-readout-roll idle">{idle.value}</div>
        <div className="dice-readout-delta">{idle.sub}</div>
      </div>
    );
  }
  const r = lr.result;
  const text = format ? format(r.value) : `${r.payoutMult.toFixed(2)}×`;
  const tone = r.payoutMult > 1 ? 'win' : r.payoutMult === 1 ? '' : 'loss';
  return (
    <div className={`dice-readout ${compact ? 'compact' : ''}`} aria-live="polite">
      <div key={lr.seq} className={`dice-readout-roll ${tone} ${animations ? 'pop' : ''}`}>{text}</div>
      <div className={`dice-readout-delta ${tone}`}>
        {r.outcome && r.outcome !== text ? r.outcome : r.payoutMult > 1 ? 'Win' : r.payoutMult === 1 ? 'Push' : 'Loss'}
        {' · '}
        {lr.netProfit >= 0 ? '+' : '−'}
        {formatINR(Math.abs(lr.netProfit), sym)}
      </div>
    </div>
  );
};

/** Small labelled select used for game settings. */
export function SettingSelect<T extends string | number>({
  label, value, options, onChange, hint,
}: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; hint?: string }) {
  return (
    <div className="field-group">
      <div className="field-header"><span>{label}</span>{hint && <span className="dim">{hint}</span>}</div>
      <div className="input-box">
        <select value={String(value)} onChange={(e) => {
          const found = options.find((o) => String(o.value) === e.target.value);
          if (found) onChange(found.value);
        }}>
          {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
        </select>
      </div>
    </div>
  );
}

/** Small labelled number input used for game settings. */
export const SettingNumber: React.FC<{
  label: string; value: number; min: number; max: number; step?: number; suffix?: string; hint?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, suffix, hint, onChange }) => (
  <div className="field-group">
    <div className="field-header"><span>{label}</span>{hint && <span className="dim">{hint}</span>}</div>
    <div className="input-box">
      <input
        type="number" min={min} max={max} step={step} value={value}
        onChange={(e) => {
          const v = Number.parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)));
        }}
      />
      {suffix && <span className="input-suffix">{suffix}</span>}
    </div>
  </div>
);

/** Segmented control for 2-5 options. */
export function Segmented<T extends string | number>({
  label, value, options, onChange,
}: { label?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="field-group">
      {label && <div className="field-header"><span>{label}</span></div>}
      <div className="segmented" role="radiogroup">
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value}
            className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
