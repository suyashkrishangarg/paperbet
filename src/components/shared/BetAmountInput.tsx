import React from 'react';
import { formatINR, formatInputNum, round8 } from '../../engine/math';
import { useSimulatorStore } from '../../store/useSimulatorStore';

interface BetAmountInputProps {
  value: string;
  onChange: (val: string) => void;
  disabled?: boolean;
  label?: string;
}

export const BetAmountInput: React.FC<BetAmountInputProps> = ({
  value,
  onChange,
  disabled = false,
  label = 'Bet Amount',
}) => {
  const balance = useSimulatorStore((s) => s.balance);
  const showMaxBet = useSimulatorStore((s) => s.settings.showMaxBet);
  const maxBetCap = useSimulatorStore((s) => s.settings.maxBetCap);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const numericVal = Math.max(0, Number.parseFloat(value) || 0);

  return (
    <div className="field-group">
      <div className="field-header">
        <span>{label} ({sym})</span>
        <span>{formatINR(numericVal, sym)}</span>
      </div>
      <div className="input-box">
        <span className="input-prefix">{sym}</span>
        <input
          type="number"
          min="0"
          step="any"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
        <div className="bet-actions">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange(formatInputNum(round8(Math.max(0, numericVal / 2))))}
          >
            ½
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const doubled = round8(numericVal * 2);
              onChange(formatInputNum(balance > 0 ? Math.min(balance, doubled) : doubled));
            }}
          >
            2×
          </button>
          {showMaxBet && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                const cap = maxBetCap > 0 ? Math.min(balance, maxBetCap) : balance;
                onChange(formatInputNum(cap));
              }}
            >
              Max
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
