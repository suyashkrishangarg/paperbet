import React, { useEffect, useState } from 'react';
import { round8, roundHalfUp } from '../../engine/math';
import { GAME_ADAPTERS } from '../../engine/adapters';
import { ALL_GAMES } from '../../engine/games';
import { ACTION_META, actionSupported, CLASSIC_TEMPLATES } from '../../engine/strategies';
import type { DiceConditionSide, StrategyCondition, StrategyDefinition } from '../../engine/types';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { conditionNeedsPro, PRO_ACTIONS } from '../../premium/features';
import { requirePro, useProStatus } from '../../premium/usePremium';

export const StrategyModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.strategyModalOpen);
  const editingId = useSimulatorStore((s) => s.editingStrategyId);
  const strategies = useSimulatorStore((s) => s.strategies);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const closeStrategyModal = useSimulatorStore((s) => s.closeStrategyModal);
  const saveStrategy = useSimulatorStore((s) => s.saveStrategy);
  const restoreDefaultStrategies = useSimulatorStore((s) => s.restoreDefaultStrategies);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const { pro } = useProStatus();
  const proSuffix = (k: StrategyCondition['action']) => (!pro && PRO_ACTIONS.has(k) ? '  · PRO' : '');
  const gameId = GAME_ADAPTERS[activeGame] ? activeGame : 'dice';
  const adapter = GAME_ADAPTERS[gameId];
  const gameName = ALL_GAMES.find((g) => g.id === gameId)?.name ?? 'this game';
  const actionKeys = Object.keys(ACTION_META) as StrategyCondition['action'][];
  const supportedActions = actionKeys.filter((k) => actionSupported(gameId, k));
  const otherActions = actionKeys.filter((k) => !actionSupported(gameId, k));

  const [name, setName] = useState('');
  const [defBet, setDefBet] = useState('0.01');
  const [defCond, setDefCond] = useState<DiceConditionSide>('above');
  const [defMult, setDefMult] = useState('1.8');
  const [conditions, setConditions] = useState<StrategyCondition[]>([]);

  useEffect(() => {
    if (!open) return;
    const target = editingId ? strategies.find((s) => s.id === editingId) : null;
    if (target) {
      setName(target.name);
      setDefBet(String(target.defaults.betAmount));
      setDefCond(target.defaults.condition);
      setDefMult(String(target.defaults.multiplier));
      setConditions(JSON.parse(JSON.stringify(target.conditions)));
    } else {
      setName('');
      setDefBet('0.01');
      setDefCond('above');
      setDefMult('2');
      setConditions([{ type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 100 }]);
    }
  }, [open, editingId, strategies]);

  if (!open) return null;

  const multNum = Math.min(9900, Math.max(1.0102, Number.parseFloat(defMult) || 2));
  const wcPreview = Math.min(98, Math.max(0.01, roundHalfUp(99 / multNum, 2)));
  const tgtPreview = defCond === 'above' ? roundHalfUp(100 - wcPreview, 2) : wcPreview;

  const updateCond = (idx: number, patch: Partial<StrategyCondition>) => {
    const prev = conditions[idx];
    const next = { ...prev, ...patch };
    // Pro rules: ask before switching a free rule into a Pro one.
    if (prev && conditionNeedsPro(next) && !conditionNeedsPro(prev) && !requirePro('That rule is part of Pro: advanced actions and profit conditions.')) return;
    setConditions((list) => list.map((c, i) => (i === idx ? next : c)));
  };

  const handleSave = () => {
    const parsedBet = Number.parseFloat(defBet);
    const strat: StrategyDefinition = {
      id: editingId ?? `custom_${Date.now()}`,
      name: name.trim() || 'Unnamed Strategy',
      defaults: {
        betAmount: round8(Math.max(0, Number.isNaN(parsedBet) ? 0.01 : parsedBet)),
        condition: defCond,
        multiplier: multNum,
      },
      conditions,
    };
    saveStrategy(strat);
    closeStrategyModal();
  };

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeStrategyModal();
      }}
    >
      <div className="modal">
        <div className="modal-header">
          <h2>{editingId ? 'Edit Strategy' : 'Create New Strategy'}</h2>
          <button type="button" className="close-btn" onClick={closeStrategyModal}>
            &times;
          </button>
        </div>

        <div className="field-group">
          <div className="field-header"><span>Strategy Name</span></div>
          <div className="input-box">
            <input type="text" placeholder="e.g. Safe 2x Progression" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </div>

        <div className="cond-grid">
          <div className="field-group">
            <div className="field-header"><span>Default Bet ({sym})</span></div>
            <div className="input-box">
              <span className="input-prefix">{sym}</span>
              <input type="number" min="0" step="any" value={defBet} onChange={(e) => setDefBet(e.target.value)} />
            </div>
          </div>
          <div className="field-group">
            <div className="field-header"><span>Default Side (Dice)</span></div>
            <div className="input-box">
              <select value={defCond} onChange={(e) => setDefCond(e.target.value as DiceConditionSide)}>
                <option value="above">Roll Over</option>
                <option value="below">Roll Under</option>
              </select>
            </div>
          </div>
          <div className="field-group">
            <div className="field-header"><span>Default Multiplier{adapter.chance ? '' : ` (not used in ${gameName})`}</span></div>
            <div className="input-box">
              <input
                type="number"
                min="1.0102"
                max="9900"
                step="any"
                value={defMult}
                onChange={(e) => setDefMult(e.target.value)}
              />
              <span className="input-suffix">×</span>
            </div>
          </div>
          <div className="field-group">
            <div className="field-header"><span>Target / Chance</span></div>
            <div className="input-box readonly">
              <input
                type="text"
                readOnly
                value={`${defCond === 'above' ? 'Over' : 'Under'} ${tgtPreview.toFixed(2)} (${wcPreview.toFixed(2)}%)`}
              />
            </div>
          </div>
        </div>

        <div className="hint" style={{ marginBottom: 6 }}>
          Building for <b>{gameName}</b>. Strategies are shared across games; actions {gameName} can't use are listed separately and skipped when it runs.
        </div>
        <div className="field-header">
          <span>Condition Blocks (Evaluated top-to-bottom after each bet)</span>
          <button
            type="button"
            className="sec-btn sm accent"
            onClick={() =>
              setConditions((prev) => [
                ...prev,
                { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet', value: 0 },
              ])
            }
          >
            + Add Condition
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {conditions.map((c, idx) => {
            const actMeta = ACTION_META[c.action];
            return (
              <div key={idx} className="cond-card">
                <div className="cond-top">
                  <span>Condition #{idx + 1}{!pro && conditionNeedsPro(c) && <span className="pro-tag">PRO</span>}</span>
                  <div className="cond-actions">
                    <button
                      type="button"
                      onClick={() => {
                        if (idx === 0) return;
                        setConditions((prev) => {
                          const next = [...prev];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          return next;
                        });
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (idx >= conditions.length - 1) return;
                        setConditions((prev) => {
                          const next = [...prev];
                          [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                          return next;
                        });
                      }}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      style={{ color: '#ff9aab' }}
                      onClick={() => setConditions((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      ✕
                    </button>
                  </div>
                </div>

                <div className="cond-grid">
                  <div className="field-group">
                    <div className="field-header"><span>Type</span></div>
                    <div className="input-box">
                      <select
                        value={c.type}
                        onChange={(e) => {
                          const t = e.target.value as 'bet' | 'profit';
                          if (t === 'bet') {
                            updateCond(idx, {
                              type: 'bet',
                              when: 'every',
                              count: 1,
                              metric: 'losses',
                            });
                          } else {
                            updateCond(idx, {
                              type: 'profit',
                              metric: 'profit',
                              op: 'gte',
                              threshold: 100,
                              action: 'stop_autobet',
                              value: 0,
                            });
                          }
                        }}
                      >
                        <option value="bet">Bet Condition (On)</option>
                        <option value="profit">Profit Condition (If)</option>
                      </select>
                    </div>
                  </div>

                  {c.type === 'bet' ? (
                    <>
                      <div className="field-group">
                        <div className="field-header"><span>When</span></div>
                        <div className="input-box">
                          <select
                            value={c.when ?? 'every'}
                            onChange={(e) => updateCond(idx, { when: e.target.value as StrategyCondition['when'] })}
                          >
                            <option value="every">Every</option>
                            <option value="every_streak">Every streak of</option>
                            <option value="first_streak">First streak of</option>
                            <option value="streak_gt">Streak greater than</option>
                            <option value="streak_lt">Streak lower than</option>
                          </select>
                        </div>
                      </div>
                      <div className="field-group">
                        <div className="field-header"><span>Count</span></div>
                        <div className="input-box">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={c.count ?? 1}
                            onChange={(e) =>
                              updateCond(idx, { count: Math.max(1, Number.parseInt(e.target.value, 10) || 1) })
                            }
                          />
                        </div>
                      </div>
                      <div className="field-group">
                        <div className="field-header"><span>Result</span></div>
                        <div className="input-box">
                          <select
                            value={c.metric}
                            onChange={(e) => updateCond(idx, { metric: e.target.value as StrategyCondition['metric'] })}
                          >
                            <option value="losses">Losses</option>
                            <option value="wins">Wins</option>
                            <option value="bets">Bets</option>
                          </select>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="field-group">
                        <div className="field-header"><span>Metric</span></div>
                        <div className="input-box">
                          <select
                            value={c.metric}
                            onChange={(e) => updateCond(idx, { metric: e.target.value as StrategyCondition['metric'] })}
                          >
                            <option value="balance">Balance ({sym})</option>
                            <option value="profit">Session Profit ({sym})</option>
                            <option value="loss">Session Loss ({sym})</option>
                          </select>
                        </div>
                      </div>
                      <div className="field-group">
                        <div className="field-header"><span>Comparison</span></div>
                        <div className="input-box">
                          <select
                            value={c.op ?? 'gte'}
                            onChange={(e) => updateCond(idx, { op: e.target.value as StrategyCondition['op'] })}
                          >
                            <option value="gt">Greater than (&gt;)</option>
                            <option value="gte">Greater or equal (≥)</option>
                            <option value="lt">Lower than (&lt;)</option>
                            <option value="lte">Lower or equal (≤)</option>
                          </select>
                        </div>
                      </div>
                      <div className="field-group">
                        <div className="field-header"><span>Threshold ({sym})</span></div>
                        <div className="input-box">
                          <span className="input-prefix">{sym}</span>
                          <input
                            type="number"
                            step="any"
                            value={c.threshold ?? c.value ?? 100}
                            onChange={(e) => updateCond(idx, { threshold: Number.parseFloat(e.target.value) || 0 })}
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="cond-grid">
                  <div className="field-group">
                    <div className="field-header"><span>Action (Do)</span></div>
                    <div className="input-box">
                      <select
                        value={c.action}
                        onChange={(e) => {
                          const action = e.target.value as StrategyCondition['action'];
                          updateCond(idx, action === 'set_param' && !c.param ? { action, param: adapter.numericParams?.[0]?.key } : { action });
                        }}
                      >
                        <optgroup label={`Works in ${gameName}`}>
                          {supportedActions.map((k) => <option key={k} value={k}>{ACTION_META[k].label}{proSuffix(k)}</option>)}
                        </optgroup>
                        {otherActions.length > 0 && (
                          <optgroup label={`Other games only (skipped in ${gameName})`}>
                            {otherActions.map((k) => <option key={k} value={k}>{ACTION_META[k].label}{proSuffix(k)}</option>)}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  </div>
                  {c.action === 'set_param' && (
                    <div className="field-group">
                      <div className="field-header"><span>Setting</span></div>
                      <div className="input-box">
                        <select value={c.param ?? ''} onChange={(e) => updateCond(idx, { param: e.target.value })}>
                          {!adapter.numericParams?.some((p) => p.key === c.param) && <option value={c.param ?? ''}>{c.param || 'Choose…'}</option>}
                          {(adapter.numericParams ?? []).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                        </select>
                      </div>
                    </div>
                  )}
                  {actMeta.needsVal && (
                    <div className="field-group">
                      <div className="field-header"><span>Action Value{actMeta.unit ? ` (${actMeta.unit})` : ''}</span></div>
                      <div className="input-box">
                        {actMeta.unit === '₹' && <span className="input-prefix">{sym}</span>}
                        <input
                          type="number"
                          step="any"
                          value={c.value ?? 0}
                          onChange={(e) => updateCond(idx, { value: Number.parseFloat(e.target.value) || 0 })}
                        />
                        {actMeta.unit === '%' && <span className="input-suffix">%</span>}
                        {actMeta.unit === '×' && <span className="input-suffix">×</span>}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
          <div className="btn-row">
            <button
              type="button"
              className="sec-btn sm"
              onClick={() => {
                restoreDefaultStrategies();
                closeStrategyModal();
              }}
            >
              Load Classic Pack (3)
            </button>
            <select
              className="ls-select"
              style={{ padding: '6px 8px' }}
              value=""
              onChange={(e) => {
                const tpl = CLASSIC_TEMPLATES[e.target.value];
                if (!tpl) return;
                setName(tpl.name);
                setDefBet(String(tpl.defaults.betAmount));
                setDefCond(tpl.defaults.condition);
                setDefMult(String(tpl.defaults.multiplier));
                setConditions(JSON.parse(JSON.stringify(tpl.conditions)));
              }}
            >
              <option value="">+ Load Classic Template...</option>
              <option value="martingale">Classic Martingale (2× on Loss)</option>
              <option value="paroli">Reverse Martingale / Paroli (3W Cap)</option>
              <option value="dalembert">D&apos;Alembert (±0.01 Flat Step)</option>
            </select>
          </div>
          <div className="btn-row">
            <button type="button" className="sec-btn" onClick={closeStrategyModal}>
              Cancel
            </button>
            <button type="button" className="sec-btn accent" onClick={handleSave}>
              Save Strategy
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
