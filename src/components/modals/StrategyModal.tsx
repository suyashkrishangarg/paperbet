import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, CopyPlus, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { round8, roundHalfUp } from '../../engine/math';
import { GAME_ADAPTERS } from '../../engine/adapters';
import { ALL_GAMES } from '../../engine/games';
import { ACTION_META, actionSupported, CLASSIC_TEMPLATES, describeCondition } from '../../engine/strategies';
import { ACTION_HELP, MULT_MAX, MULT_MIN, parseStrategyInput, strategyJson, WHEN_HELP, type StrategyAction } from '../../engine/strategyFormat';
import type { DiceConditionSide, StrategyCondition, StrategyDefinition } from '../../engine/types';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { conditionNeedsPro, PRO_ACTIONS } from '../../premium/features';
import { requirePro, useProStatus } from '../../premium/usePremium';
import { useStrategyShare } from '../strategy/shareStore';

/** Short labels; each rule reads as a sentence: "Every 1 loss → Increase bet by 100 %". */
const ACTION_LABEL: Record<StrategyAction, string> = {
  increase_bet_pct: 'Increase bet by', decrease_bet_pct: 'Decrease bet by', add_bet_flat: 'Add to bet', sub_bet_flat: 'Subtract from bet',
  set_bet: 'Set bet to', reset_bet: 'Reset bet',
  increase_chance_pct: 'Increase win chance by', decrease_chance_pct: 'Decrease win chance by', add_chance_flat: 'Add to win chance',
  sub_chance_flat: 'Subtract from win chance', set_chance: 'Set win chance to', reset_chance: 'Reset win chance',
  set_multiplier: 'Set multiplier to', add_multiplier_flat: 'Add to multiplier',
  switch_over_under: 'Switch side', set_param: 'Set game setting', reset_params: 'Reset game settings', stop_autobet: 'Stop',
};
const ACTION_GROUPS: [string, StrategyAction[]][] = [
  ['Bet size', ['increase_bet_pct', 'decrease_bet_pct', 'add_bet_flat', 'sub_bet_flat', 'set_bet', 'reset_bet']],
  ['Win chance / multiplier', ['increase_chance_pct', 'decrease_chance_pct', 'add_chance_flat', 'sub_chance_flat', 'set_chance', 'reset_chance', 'set_multiplier', 'add_multiplier_flat']],
  ['Side & game settings', ['switch_over_under', 'set_param', 'reset_params']],
  ['Stop', ['stop_autobet']],
];

/** One "trigger" menu covers both rule types: the first five are bet rules, the last three profit rules. */
type Trigger = NonNullable<StrategyCondition['when']> | 'profit' | 'loss' | 'balance';
const TRIGGERS: [Trigger, string][] = [
  ['every', 'Every'], ['every_streak', 'Every streak of'], ['first_streak', 'First streak of'], ['streak_gt', 'Streak above'], ['streak_lt', 'Streak below'],
  ['profit', 'Session profit'], ['loss', 'Session loss'], ['balance', 'Balance'],
];
const triggerOf = (c: StrategyCondition): Trigger => (c.type === 'profit' ? (c.metric as Trigger) : c.when ?? 'every');
const OP_SIGNS: [NonNullable<StrategyCondition['op']>, string][] = [['gte', '≥'], ['gt', '>'], ['lte', '≤'], ['lt', '<']];

const NEW_RULE: StrategyCondition = { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 100 };
const STOP_RULE: StrategyCondition = { type: 'profit', metric: 'profit', op: 'gte', threshold: 100, action: 'stop_autobet', value: 0 };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export const StrategyModal: React.FC = () => {
  const open = useSimulatorStore((s) => s.strategyModalOpen);
  const editingId = useSimulatorStore((s) => s.editingStrategyId);
  const strategies = useSimulatorStore((s) => s.strategies);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const closeStrategyModal = useSimulatorStore((s) => s.closeStrategyModal);
  const saveStrategy = useSimulatorStore((s) => s.saveStrategy);
  const deleteStrategy = useSimulatorStore((s) => s.deleteStrategy);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const showShare = useStrategyShare((s) => s.show);
  const { pro } = useProStatus();
  const gameId = GAME_ADAPTERS[activeGame] ? activeGame : 'dice';
  const adapter = GAME_ADAPTERS[gameId];
  const gameName = ALL_GAMES.find((g) => g.id === gameId)?.name ?? 'this game';

  const [tab, setTab] = useState<'build' | 'json'>('build');
  const [name, setName] = useState('');
  const [bet, setBet] = useState('0.01');
  const [side, setSide] = useState<DiceConditionSide>('above');
  const [mult, setMult] = useState('2');
  const [rules, setRules] = useState<StrategyCondition[]>([]);
  const [extra, setExtra] = useState<Pick<StrategyDefinition, 'description' | 'source' | 'game'>>({});
  const [jsonText, setJsonText] = useState('');
  const [jsonErr, setJsonErr] = useState<string[]>([]);

  const load = (s: Omit<StrategyDefinition, 'id'> | null) => {
    setName(s?.name ?? '');
    setBet(String(s?.defaults.betAmount ?? 0.01));
    setSide(s?.defaults.condition ?? 'above');
    setMult(String(s?.defaults.multiplier ?? 2));
    setRules(s ? clone(s.conditions) : [clone(NEW_RULE), { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet', value: 0 }]);
    setExtra(s ? { description: s.description, source: s.source, game: s.game } : {});
  };

  useEffect(() => {
    if (!open) return;
    setTab('build');
    setJsonErr([]);
    load(editingId ? strategies.find((s) => s.id === editingId) ?? null : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingId]);

  const multNum = Math.min(MULT_MAX, Math.max(MULT_MIN, Number.parseFloat(mult) || 2));
  const draft = useMemo<StrategyDefinition>(() => {
    const b = Number.parseFloat(bet);
    return {
      id: editingId ?? 'draft',
      name: name.trim() || 'Unnamed strategy',
      defaults: { betAmount: round8(Math.max(0, Number.isNaN(b) ? 0.01 : b)), multiplier: multNum, condition: side },
      conditions: rules,
      ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)),
    };
  }, [bet, editingId, extra, multNum, name, rules, side]);

  if (!open) return null;

  const chance = Math.min(98, Math.max(0.01, roundHalfUp(99 / multNum, 2)));
  const showSide = gameId === 'dice';

  const setRule = (idx: number, patch: Partial<StrategyCondition>) => {
    const prev = rules[idx];
    const next = { ...prev, ...patch } as StrategyCondition;
    if (conditionNeedsPro(next) && !conditionNeedsPro(prev) && !requirePro('That rule is part of Pro: advanced actions and profit conditions.')) return;
    setRules((list) => list.map((c, i) => (i === idx ? next : c)));
  };
  const setTrigger = (idx: number, t: Trigger) => {
    const c = rules[idx];
    if (t === 'profit' || t === 'loss' || t === 'balance') {
      setRule(idx, c.type === 'profit' ? { metric: t } : { type: 'profit', metric: t, op: 'gte', threshold: 100, when: undefined, count: undefined });
    } else {
      setRule(idx, c.type === 'bet' ? { when: t } : { type: 'bet', when: t, count: 1, metric: 'losses', op: undefined, threshold: undefined });
    }
  };
  const move = (idx: number, d: -1 | 1) => setRules((list) => {
    const j = idx + d;
    if (j < 0 || j >= list.length) return list;
    const next = [...list];
    [next[idx], next[j]] = [next[j], next[idx]];
    return next;
  });

  const openJson = () => {
    setJsonText(strategyJson(draft));
    setJsonErr([]);
    setTab('json');
  };
  /** Applies the JSON tab to the builder; returns false (and shows why) if it can't. */
  const applyJson = (): boolean => {
    const r = parseStrategyInput(jsonText);
    if (r.errors.length || r.strategies.length !== 1) {
      setJsonErr(r.errors.length ? r.errors : ['Paste exactly one strategy here. To add several, use Import / share.']);
      return false;
    }
    load(r.strategies[0]);
    setJsonErr([]);
    return true;
  };

  const handleSave = () => {
    if (tab === 'json' && !applyJson()) return;
    const src = tab === 'json' ? parseStrategyInput(jsonText).strategies[0] : draft;
    // Names must be unique (the list dedupes by name), so "My strat" becomes "My strat (2)".
    const taken = new Set(strategies.filter((s) => s.id !== editingId).map((s) => s.name.trim().toLowerCase()));
    let finalName = src.name;
    for (let n = 2; taken.has(finalName.trim().toLowerCase()); n++) finalName = `${src.name} (${n})`;
    saveStrategy({ ...src, id: editingId ?? `custom_${Date.now()}`, name: finalName });
    closeStrategyModal();
  };

  const handleDelete = () => {
    if (!editingId) return;
    if (!window.confirm(`Delete "${name || 'this strategy'}"? This can't be undone.`)) return;
    deleteStrategy(editingId);
    closeStrategyModal();
  };

  const unsupported = rules.filter((c) => !actionSupported(gameId, c.action)).length;

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) closeStrategyModal(); }}>
      <div className="modal sb-modal" role="dialog" aria-labelledby="sb-title">
        <div className="modal-header">
          <h2 id="sb-title">{editingId ? 'Edit strategy' : 'New strategy'}</h2>
          <button type="button" className="close-btn" aria-label="Close" onClick={closeStrategyModal}>&times;</button>
        </div>

        <div className="sb-top">
          <input className="sb-name" type="text" placeholder="Strategy name, e.g. Safe 2× progression" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          <div className="sb-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'build'} className={tab === 'build' ? 'active' : ''} onClick={() => { if (tab === 'json' && !applyJson()) return; setTab('build'); }}>Builder</button>
            <button type="button" role="tab" aria-selected={tab === 'json'} className={tab === 'json' ? 'active' : ''} onClick={() => tab === 'build' && openJson()}>JSON</button>
          </div>
        </div>

        {tab === 'build' ? (
          <>
            {!editingId && (
              <div className="sb-templates">
                <span className="dim">Start from</span>
                {Object.entries(CLASSIC_TEMPLATES).map(([k, t]) => (
                  <button key={k} type="button" className="sb-chip" onClick={() => load(t)}>{t.name.replace(/\s*\[.*\]$/, '')}</button>
                ))}
                <button type="button" className="sb-chip" onClick={() => { load(null); setRules([]); }}>Blank</button>
                <button type="button" className="sb-chip ai" onClick={() => { closeStrategyModal(); showShare('ai'); }}>From a video (AI)</button>
              </div>
            )}

            <section className="sb-section">
              <div className="sb-label">Every run starts at</div>
              <div className="sb-start">
                <label className="sb-field">
                  <span>Bet</span>
                  <div className="input-box"><span className="input-prefix">{sym}</span><input type="number" min="0" step="any" value={bet} onChange={(e) => setBet(e.target.value)} /></div>
                </label>
                <label className="sb-field">
                  <span>Multiplier {adapter.chance ? <em className="dim">{chance.toFixed(2)}% chance</em> : <em className="dim">not used in {gameName}</em>}</span>
                  <div className="input-box"><input type="number" min={MULT_MIN} max={MULT_MAX} step="any" value={mult} onChange={(e) => setMult(e.target.value)} /><span className="input-suffix">×</span></div>
                </label>
                {showSide && (
                  <div className="sb-field">
                    <span>Side</span>
                    <div className="sb-seg">
                      <button type="button" className={side === 'above' ? 'active' : ''} onClick={() => setSide('above')}>Over {roundHalfUp(100 - chance, 2).toFixed(2)}</button>
                      <button type="button" className={side === 'below' ? 'active' : ''} onClick={() => setSide('below')}>Under {chance.toFixed(2)}</button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            <section className="sb-section">
              <div className="sb-label">
                After every bet, apply these rules top to bottom
                {unsupported > 0 && <span className="sb-skip"><ShieldAlert size={12} /> {unsupported} skipped in {gameName}</span>}
              </div>
              {rules.length === 0 && <div className="sb-empty">No rules: the same bet every time. Add one below.</div>}
              <ol className="sb-rules">
                {rules.map((c, idx) => {
                  const meta = ACTION_META[c.action];
                  const trig = triggerOf(c);
                  const skipped = !actionSupported(gameId, c.action);
                  return (
                    <li key={idx} className={`sb-rule ${skipped ? 'skipped' : ''}`} title={skipped ? `${gameName} can't use this action, so it's skipped here (it still works in other games).` : describeCondition(c, sym)}>
                      <span className="sb-num">{idx + 1}</span>
                      <div className="sb-sentence">
                        <select className="sb-in" value={trig} onChange={(e) => setTrigger(idx, e.target.value as Trigger)} title={c.type === 'bet' ? WHEN_HELP[c.when ?? 'every'] : undefined}>
                          <optgroup label="After a result">{TRIGGERS.slice(0, 5).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
                          <optgroup label="When a total reaches">{TRIGGERS.slice(5).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
                        </select>
                        {c.type === 'bet' ? (
                          <>
                            <input className="sb-in num" type="number" min={c.when === 'streak_gt' ? 0 : 1} step="1" value={c.count ?? 1}
                              onChange={(e) => setRule(idx, { count: Math.max(c.when === 'streak_gt' ? 0 : 1, Number.parseInt(e.target.value, 10) || 0) })} />
                            <select className="sb-in" value={c.metric} onChange={(e) => setRule(idx, { metric: e.target.value as StrategyCondition['metric'] })}>
                              <option value="losses">{(c.count ?? 1) === 1 ? 'loss' : 'losses'}</option>
                              <option value="wins">{(c.count ?? 1) === 1 ? 'win' : 'wins'}</option>
                              <option value="bets">{(c.count ?? 1) === 1 ? 'bet' : 'bets'}</option>
                            </select>
                          </>
                        ) : (
                          <>
                            <select className="sb-in" value={c.op ?? 'gte'} onChange={(e) => setRule(idx, { op: e.target.value as StrategyCondition['op'] })}>
                              {OP_SIGNS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                            </select>
                            <span className="sb-unit">{sym}</span>
                            <input className="sb-in num" type="number" step="any" value={c.threshold ?? c.value ?? 0} onChange={(e) => setRule(idx, { threshold: Number.parseFloat(e.target.value) || 0 })} />
                          </>
                        )}
                        <span className="sb-arrow">→</span>
                        <select
                          className="sb-in act"
                          value={c.action}
                          title={ACTION_HELP[c.action]}
                          onChange={(e) => {
                            const action = e.target.value as StrategyAction;
                            setRule(idx, action === 'set_param' && !c.param ? { action, param: adapter.numericParams?.[0]?.key ?? 'mines' } : { action });
                          }}
                        >
                          {ACTION_GROUPS.map(([g, keys]) => {
                            const ok = keys.filter((k) => actionSupported(gameId, k));
                            return ok.length ? <optgroup key={g} label={g}>{ok.map((k) => <option key={k} value={k}>{ACTION_LABEL[k]}{!pro && PRO_ACTIONS.has(k) ? ' · PRO' : ''}</option>)}</optgroup> : null;
                          })}
                          {ACTION_GROUPS.some(([, keys]) => keys.some((k) => !actionSupported(gameId, k))) && (
                            <optgroup label={`Other games only (skipped in ${gameName})`}>
                              {ACTION_GROUPS.flatMap(([, keys]) => keys).filter((k) => !actionSupported(gameId, k)).map((k) => <option key={k} value={k}>{ACTION_LABEL[k]}{!pro && PRO_ACTIONS.has(k) ? ' · PRO' : ''}</option>)}
                            </optgroup>
                          )}
                        </select>
                        {c.action === 'set_param' && (
                          <select className="sb-in" value={c.param ?? ''} onChange={(e) => setRule(idx, { param: e.target.value })}>
                            {!adapter.numericParams?.some((p) => p.key === c.param) && <option value={c.param ?? ''}>{c.param || 'Choose…'}</option>}
                            {(adapter.numericParams ?? []).map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                          </select>
                        )}
                        {meta.needsVal && (
                          <>
                            {c.action === 'set_param' && <span className="sb-unit">to</span>}
                            {meta.unit === '₹' && <span className="sb-unit">{sym}</span>}
                            <input className="sb-in num" type="number" step="any" value={c.value ?? 0} onChange={(e) => setRule(idx, { value: Number.parseFloat(e.target.value) || 0 })} />
                            {meta.unit === '%' && <span className="sb-unit">{c.action.includes('flat') ? 'pts' : '%'}</span>}
                            {meta.unit === '×' && <span className="sb-unit">×</span>}
                          </>
                        )}
                        {!pro && conditionNeedsPro(c) && <span className="pro-tag">PRO</span>}
                      </div>
                      <div className="sb-tools">
                        <button type="button" aria-label="Move up" disabled={idx === 0} onClick={() => move(idx, -1)}><ArrowUp size={13} /></button>
                        <button type="button" aria-label="Move down" disabled={idx === rules.length - 1} onClick={() => move(idx, 1)}><ArrowDown size={13} /></button>
                        <button type="button" aria-label="Duplicate" onClick={() => setRules((l) => [...l.slice(0, idx + 1), clone(c), ...l.slice(idx + 1)])}><CopyPlus size={13} /></button>
                        <button type="button" aria-label="Delete rule" className="del" onClick={() => setRules((l) => l.filter((_, i) => i !== idx))}><Trash2 size={13} /></button>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <div className="btn-row">
                <button type="button" className="sec-btn sm" onClick={() => setRules((l) => [...l, clone(NEW_RULE)])}><Plus size={13} /> Add rule</button>
                <button type="button" className="sec-btn sm" onClick={() => setRules((l) => [...l, clone(STOP_RULE)])}><Plus size={13} /> Add stop at profit / loss</button>
              </div>
            </section>
          </>
        ) : (
          <section className="sb-section">
            <div className="hint">
              Edit this strategy as JSON, or paste one from ChatGPT. Format: <a href="/docs/strategy-json" target="_blank" rel="noopener">strategy JSON docs</a>.
              To add several at once, use <button type="button" className="link-btn" onClick={() => { closeStrategyModal(); showShare('import'); }}>Import / share</button>.
            </div>
            <textarea className="mono sb-json" value={jsonText} spellCheck={false} onChange={(e) => { setJsonText(e.target.value); setJsonErr([]); }} />
            {jsonErr.map((m) => <div key={m} className="share-err">{m}</div>)}
          </section>
        )}

        <div className="btn-row sb-foot">
          {editingId && <button type="button" className="sec-btn danger" onClick={handleDelete}><Trash2 size={14} /> Delete</button>}
          <span style={{ flex: 1 }} />
          <button type="button" className="sec-btn" onClick={closeStrategyModal}>Cancel</button>
          <button type="button" className="sec-btn accent" onClick={handleSave}>Save strategy</button>
        </div>
      </div>
    </div>
  );
};
