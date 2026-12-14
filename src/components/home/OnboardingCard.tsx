import { Check, X } from 'lucide-react';
import React, { useState } from 'react';
import { useSimulatorStore } from '../../store/useSimulatorStore';

const KEY = 'paperbet-onboarding-v1';

const read = (): { dismissed?: boolean; backtested?: boolean } => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};
const write = (v: { dismissed?: boolean; backtested?: boolean }) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(), ...v }));
  } catch {
    /* private mode: the card just shows again next visit */
  }
};

/** Three-step guide for a first visit. Hides itself once every step is done or it is dismissed. */
export const OnboardingCard: React.FC = () => {
  const bets = useSimulatorStore((s) => s.liveStats.bets);
  const strategies = useSimulatorStore((s) => s.strategies.length);
  const launchGame = useSimulatorStore((s) => s.launchGame);
  const openStrategyModal = useSimulatorStore((s) => s.openStrategyModal);
  const openBacktestModal = useSimulatorStore((s) => s.openBacktestModal);
  const [state, setState] = useState(read);

  const steps = [
    {
      title: 'Play a few bets',
      body: 'Start with Dice: pick a win chance and press Bet. It is all paper money.',
      done: bets > 0,
      action: 'Open Dice',
      run: () => launchGame('dice'),
    },
    {
      title: 'Build a strategy',
      body: 'Start from Martingale or Paroli, or let an AI write one from a video using our docs.',
      done: strategies > 0,
      action: 'Open builder',
      run: () => openStrategyModal(null),
    },
    {
      title: 'Backtest it',
      body: 'Run it over thousands of seeds to see how often it survives.',
      done: !!state.backtested,
      action: 'Open backtest lab',
      run: () => {
        write({ backtested: true });
        setState(read());
        openBacktestModal(true);
      },
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  if (state.dismissed || doneCount === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <section className="onboard" aria-labelledby="onboard-title">
      <div className="onboard-head">
        <div>
          <h2 id="onboard-title">Get started in three steps</h2>
          <p>{doneCount} of 3 done</p>
        </div>
        <button
          type="button"
          className="onboard-x"
          aria-label="Hide the getting started guide"
          title="Hide"
          onClick={() => {
            write({ dismissed: true });
            setState(read());
          }}
        >
          <X size={16} />
        </button>
      </div>
      <ol className="onboard-steps">
        {steps.map((s, i) => (
          <li key={s.title} className={`onboard-step ${s.done ? 'done' : ''} ${i === next ? 'next' : ''}`}>
            <span className="onboard-num" aria-hidden="true">{s.done ? <Check size={14} /> : i + 1}</span>
            <div className="onboard-text">
              <b>{s.title}</b>
              <span>{s.body}</span>
            </div>
            {!s.done && (
              <button type="button" className={`sec-btn sm ${i === next ? 'accent' : ''}`} onClick={s.run}>
                {s.action}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
};
