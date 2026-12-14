import { describe, expect, it } from 'vitest';
import { decodeStrategyHash, parseStrategyInput, strategyJson, strategyLinkHash, strategyToPortable } from '../strategyFormat';
import { CLASSIC_TEMPLATES, getDefaultStrategies } from '../strategies';
import { STRATEGY_EXAMPLES, strategyDocsMarkdown, strategySchema } from '../../content/strategyDocs';

describe('strategy format', () => {
  it('parses every documented example without errors or warnings', () => {
    for (const ex of STRATEGY_EXAMPLES) {
      const r = parseStrategyInput(JSON.stringify(ex.json));
      expect(r.errors, ex.title).toEqual([]);
      expect(r.warnings, ex.title).toEqual([]);
      expect(r.strategies).toHaveLength(1);
    }
  });

  it('round-trips every built-in strategy through export and import', () => {
    const all = [...getDefaultStrategies(), ...Object.entries(CLASSIC_TEMPLATES).map(([id, t]) => ({ ...t, id }))];
    const r = parseStrategyInput(strategyJson(all));
    expect(r.errors).toEqual([]);
    expect(r.strategies.map((s) => strategyToPortable(s))).toEqual(all.map((s) => strategyToPortable(s)));
  });

  it('accepts friendly variants an assistant might write', () => {
    const r = parseStrategyInput(`Here you go:
\`\`\`json
{"name":"x","defaults":{"bet":"0.5","multiplier":"3x","side":"under"},
 "rules":[{"when":"every streak of","count":2,"metric":"loss","action":"increase_bet_pct","value":"50%"},
          {"metric":"profit","op":">=","threshold":10,"action":"stop_autobet"}]}
\`\`\``);
    expect(r.errors).toEqual([]);
    const s = r.strategies[0];
    expect(s.defaults).toEqual({ betAmount: 0.5, multiplier: 3, condition: 'below' });
    expect(s.conditions[0]).toEqual({ type: 'bet', when: 'every_streak', count: 2, metric: 'losses', action: 'increase_bet_pct', value: 50 });
    expect(s.conditions[1]).toEqual({ type: 'profit', metric: 'profit', op: 'gte', threshold: 10, action: 'stop_autobet', value: 0 });
  });

  it('explains mistakes it cannot guess', () => {
    const r = parseStrategyInput({ name: 'bad', defaults: { betAmount: 1, multiplier: 2, condition: 'above' }, conditions: [{ metric: 'losses', action: 'double_bet' }, { metric: 'losses', action: 'set_bet' }, { metric: 'wins', action: 'set_param', value: 3 }] });
    expect(r.strategies).toEqual([]);
    expect(r.errors.join('\n')).toMatch(/rule 1: "action" must be one of .*"increase_bet_pct"/);
    expect(r.errors.join('\n')).toMatch(/rule 2: action "set_bet" needs a numeric "value"/);
    expect(r.errors.join('\n')).toMatch(/rule 3: "set_param" needs "param", one of .*"mines"/);
    expect(parseStrategyInput('{"name": "x",}').errors[0]).toMatch(/Not valid JSON/);
  });

  it('encodes share links and reads both share links and plain URL-encoded JSON', () => {
    const s = parseStrategyInput(STRATEGY_EXAMPLES[2].json).strategies[0];
    const hash = strategyLinkHash(s);
    expect(hash).toMatch(/^#strategy=[\w-]+$/);
    const back = parseStrategyInput(decodeStrategyHash(hash)!).strategies[0];
    expect(strategyToPortable(back)).toEqual(strategyToPortable(s));

    const plain = `#strategy=${encodeURIComponent(JSON.stringify(STRATEGY_EXAMPLES[0].json))}`;
    expect(parseStrategyInput(decodeStrategyHash(plain)!).strategies[0].name).toBe('Martingale 2x');
    expect(decodeStrategyHash('#other=1')).toBeNull();
  });

  it('generates docs and a schema that cover every action', () => {
    const md = strategyDocsMarkdown('https://paperbet.games');
    const schema = JSON.stringify(strategySchema('https://paperbet.games'));
    for (const a of ['increase_bet_pct', 'set_param', 'stop_autobet', 'switch_over_under']) {
      expect(md).toContain(`\`${a}\``);
      expect(schema).toContain(`"${a}"`);
    }
    expect(md).toContain('`mines` (1–24)');
  });
});
