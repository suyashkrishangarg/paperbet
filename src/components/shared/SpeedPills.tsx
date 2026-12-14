import { Rocket, Zap } from 'lucide-react';
import React from 'react';
import { useSimulatorStore } from '../../store/useSimulatorStore';

export const SpeedPills: React.FC = () => {
  const instant = useSimulatorStore((s) => s.settings.instant);
  const ultraFast = useSimulatorStore((s) => s.settings.ultraFast);
  const updateSettings = useSimulatorStore((s) => s.updateSettings);

  return (
    <div className="speed-pills">
      <button
        type="button"
        className={`speed-pill ${!instant && !ultraFast ? 'active' : ''}`}
        onClick={() => updateSettings({ instant: false, ultraFast: false })}
      >
        Normal
      </button>
      <button
        type="button"
        className={`speed-pill ${instant && !ultraFast ? 'active' : ''}`}
        onClick={() => updateSettings({ instant: true, ultraFast: false })}
      >
        <Zap size={12} /> Instant
      </button>
      <button
        type="button"
        className={`speed-pill ${ultraFast ? 'active' : ''}`}
        onClick={() => updateSettings({ instant: false, ultraFast: true })}
      >
        <Rocket size={12} /> 50× Sim
      </button>
    </div>
  );
};
