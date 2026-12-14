/**
 * The public strategy format: what people (and AI assistants) paste or link into PaperBet.
 *
 * - parseStrategyInput() accepts JSON text or objects, is lenient about small slips (singular words,
 *   ">=" instead of "gte", "rules" instead of "conditions") and strict about anything it cannot
 *   guess, returning messages written so a person or a model can fix the input.
 * - Docs, the JSON Schema and llms.txt are generated from the same tables (scripts/prerender.mjs),
 *   so they cannot drift from what the engine actually does.
 */
import { GAME_ADAPTERS } from './adapters';
import { ALL_GAMES } from './games';
import { ACTION_META } from './strategies';
import type { GameId, StrategyCondition, StrategyDefinition } from './types';

export type StrategyAction = StrategyCondition['action'];
export type StrategyWhen = NonNullable<StrategyCondition['when']>;

export const FORMAT_NAME = 'paperbet-strategy';
export const FORMAT_VERSION = 1;

export const ACTIONS = Object.keys(ACTION_META) as StrategyAction[];
export const WHENS: StrategyWhen[] = ['every', 'every_streak', 'first_streak', 'streak_gt', 'streak_lt'];
export const BET_METRICS = ['wins', 'losses', 'bets'] as const;
export const PROFIT_METRICS = ['profit', 'loss', 'balance'] as const;
export const OPS = ['gt', 'gte', 'lt', 'lte'] as const;

export const MULT_MIN = 1.0102;
export const MULT_MAX = 9900;

/** Exact meaning of each action, as the engine runs it. Used by the docs and the builder's tooltips. */
export const ACTION_HELP: Record<StrategyAction, string> = {
  increase_bet_pct: 'Multiply the current bet by (1 + value/100). 100 doubles it.',
  decrease_bet_pct: 'Multiply the current bet by (1 − value/100). 50 halves it.',
  add_bet_flat: 'Add value (currency units) to the current bet.',
  sub_bet_flat: 'Subtract value from the current bet (never below 0).',
  set_bet: 'Set the current bet to value.',
  reset_bet: 'Set the current bet back to the starting bet (defaults.betAmount).',
  increase_chance_pct: 'Multiply the win chance by (1 + value/100). Relative, not percentage points.',
  decrease_chance_pct: 'Multiply the win chance by (1 − value/100).',
  add_chance_flat: 'Add value percentage points to the win chance (49.5 + 1 = 50.5).',
  sub_chance_flat: 'Subtract value percentage points from the win chance.',
  set_chance: 'Set the win chance to value % (clamped to 0.01–98).',
  reset_chance: 'Set the win chance back to the starting one.',
  set_multiplier: 'Set the target multiplier to value × (win chance becomes 99 / value).',
  add_multiplier_flat: 'Add value to the target multiplier (2 + 0.5 = 2.5×).',
  switch_over_under: 'Flip the side: Over/Under in Dice, Heads/Tails in Flip, Player/Banker in Baccarat, Red/Black in Roulette.',
  set_param: 'Set a numeric game setting (param) to value, e.g. Mines "mines" or Pump "pumps". Clamped to the setting\'s range.',
  reset_params: 'Put every game setting (and Dice side/chance) back to how the run started.',
  stop_autobet: 'Stop the run.',
};

export const WHEN_HELP: Record<StrategyWhen, string> = {
  every: 'Fires when the total count of `metric` is a multiple of `count` (count 1 = every win / every loss / every bet).',
  every_streak: 'Fires on the current streak of `metric` reaching count, 2×count, 3×count… (count 3 = 3rd, 6th, 9th loss in a row).',
  first_streak: 'Fires once per streak, when the current streak of `metric` is exactly `count`.',
  streak_gt: 'Fires on every bet of the result while its current streak is greater than `count`.',
  streak_lt: 'Fires on every bet of the result while its current streak is lower than `count`.',
};

export interface GameCapabilities {
  id: GameId;
  name: string;
  slug: string;
  /** Win-chance and multiplier actions (and defaults.multiplier) apply. */
  chance: boolean;
  /** What switch_over_under flips, or null if it does nothing in this game. */
  side: string | null;
  /** Numeric settings for set_param. */
  settings: { key: string; label: string; min: number; max: number }[];
}

const slug = (id: GameId) => id.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

export function gameCapabilities(): GameCapabilities[] {
  return ALL_GAMES.map((g) => {
    const a = GAME_ADAPTERS[g.id];
    return {
      id: g.id,
      name: g.name,
      slug: slug(g.id),
      chance: Boolean(a.chance),
      side: a.switchSide ? a.switchSide.label.replace(/^Switch\s*/i, '') : null,
      settings: (a.numericParams ?? []).map((p) => ({ key: p.key, label: p.label, min: p.min, max: p.max })),
    };
  });
}

export interface ParseResult {
  strategies: StrategyDefinition[];
  errors: string[];
  warnings: string[];
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.replace(/[%×x₹$,\s]/gi, '')))) return Number(v.replace(/[%×x₹$,\s]/gi, ''));
  return null;
};
const lc = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[\s-]+/g, '_') : '');
const list = (xs: readonly string[]) => xs.map((x) => `"${x}"`).join(', ');

const OP_ALIASES: Record<string, (typeof OPS)[number]> = { '>': 'gt', '>=': 'gte', '≥': 'gte', '<': 'lt', '<=': 'lte', '≤': 'lte', gt: 'gt', gte: 'gte', lt: 'lt', lte: 'lte' };
const BET_METRIC_ALIASES: Record<string, (typeof BET_METRICS)[number]> = { win: 'wins', wins: 'wins', loss: 'losses', lose: 'losses', losses: 'losses', bet: 'bets', bets: 'bets' };
const PROFIT_METRIC_ALIASES: Record<string, (typeof PROFIT_METRICS)[number]> = { profit: 'profit', session_profit: 'profit', loss: 'loss', session_loss: 'loss', balance: 'balance' };
const WHEN_ALIASES: Record<string, StrategyWhen> = {
  every: 'every', every_streak: 'every_streak', every_streak_of: 'every_streak', first_streak: 'first_streak', first_streak_of: 'first_streak',
  streak_gt: 'streak_gt', streak_greater_than: 'streak_gt', streak_above: 'streak_gt', streak_lt: 'streak_lt', streak_lower_than: 'streak_lt', streak_below: 'streak_lt',
};
const SIDE_ALIASES: Record<string, 'above' | 'below'> = { above: 'above', over: 'above', roll_over: 'above', below: 'below', under: 'below', roll_under: 'below' };

const KNOWN_STRATEGY_KEYS = new Set(['$schema', 'format', 'version', 'id', 'name', 'description', 'source', 'game', 'defaults', 'conditions', 'rules']);
const KNOWN_RULE_KEYS = new Set(['type', 'when', 'count', 'metric', 'op', 'threshold', 'action', 'value', 'param', 'note']);

function normalizeRule(raw: unknown, where: string, errors: string[], warnings: string[]): StrategyCondition | null {
  if (!isObj(raw)) { errors.push(`${where}: must be an object like {"when":"every","count":1,"metric":"losses","action":"increase_bet_pct","value":100}.`); return null; }
  const extra = Object.keys(raw).filter((k) => !KNOWN_RULE_KEYS.has(k));
  if (extra.length) warnings.push(`${where}: ignored unknown field(s) ${list(extra)}.`);

  const action = lc(raw.action) as StrategyAction;
  if (!ACTIONS.includes(action)) { errors.push(`${where}: "action" must be one of ${list(ACTIONS)} (got ${JSON.stringify(raw.action)}).`); return null; }

  const metricKey = lc(raw.metric);
  const typeKey = lc(raw.type);
  const looksProfit = typeKey === 'profit' || (typeKey !== 'bet' && (raw.op !== undefined || raw.threshold !== undefined || metricKey in PROFIT_METRIC_ALIASES && !(metricKey in BET_METRIC_ALIASES) || metricKey === 'session_loss'));

  const meta = ACTION_META[action];
  let value = num(raw.value);
  if (meta.needsVal && value === null) { errors.push(`${where}: action "${action}" needs a numeric "value".`); return null; }
  if (value === null) value = 0;

  const out: StrategyCondition = looksProfit
    ? (() => {
        const metric = PROFIT_METRIC_ALIASES[metricKey];
        const op = OP_ALIASES[typeof raw.op === 'string' ? raw.op.trim().toLowerCase() : 'gte'];
        const threshold = num(raw.threshold ?? (meta.needsVal ? undefined : raw.value));
        if (!metric) { errors.push(`${where}: a profit rule's "metric" must be one of ${list(PROFIT_METRICS)} (got ${JSON.stringify(raw.metric)}).`); return null as never; }
        if (!op) { errors.push(`${where}: "op" must be one of ${list(OPS)} (got ${JSON.stringify(raw.op)}).`); return null as never; }
        if (threshold === null) { errors.push(`${where}: a profit rule needs a numeric "threshold".`); return null as never; }
        return { type: 'profit', metric, op, threshold, action, value } as StrategyCondition;
      })()
    : (() => {
        const metric = BET_METRIC_ALIASES[metricKey];
        if (!metric) { errors.push(`${where}: a bet rule's "metric" must be one of ${list(BET_METRICS)} (got ${JSON.stringify(raw.metric)}).`); return null as never; }
        const when = raw.when === undefined ? 'every' : WHEN_ALIASES[lc(raw.when)];
        if (!when) { errors.push(`${where}: "when" must be one of ${list(WHENS)} (got ${JSON.stringify(raw.when)}).`); return null as never; }
        const countRaw = raw.count === undefined ? 1 : num(raw.count);
        if (countRaw === null) { errors.push(`${where}: "count" must be a whole number.`); return null as never; }
        const min = when === 'streak_gt' ? 0 : 1;
        const count = Math.max(min, Math.floor(countRaw));
        if (count !== countRaw) warnings.push(`${where}: "count" ${countRaw} was changed to ${count}.`);
        return { type: 'bet', when, count, metric, action, value } as StrategyCondition;
      })();
  if (!out) return null;

  if (action === 'set_param') {
    const param = typeof raw.param === 'string' ? raw.param.trim() : '';
    const known = gameCapabilities().flatMap((g) => g.settings.map((s) => s.key));
    if (!param) { errors.push(`${where}: "set_param" needs "param", one of ${list([...new Set(known)])}.`); return null; }
    if (!known.includes(param)) warnings.push(`${where}: no game has a setting called "${param}"; the rule will do nothing. Known: ${list([...new Set(known)])}.`);
    out.param = param;
  }
  if (action.endsWith('_pct') && value < 0) warnings.push(`${where}: a negative percentage is unusual; did you mean the opposite action?`);
  return out;
}

function normalizeStrategy(raw: unknown, where: string, errors: string[], warnings: string[]): StrategyDefinition | null {
  if (!isObj(raw)) { errors.push(`${where}: must be an object with "name", "defaults" and "conditions".`); return null; }
  const before = errors.length;
  const extra = Object.keys(raw).filter((k) => !KNOWN_STRATEGY_KEYS.has(k));
  if (extra.length) warnings.push(`${where}: ignored unknown field(s) ${list(extra)}.`);

  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : '';
  if (!name) warnings.push(`${where}: no "name", so it was called "Imported strategy".`);

  const d = isObj(raw.defaults) ? raw.defaults : {};
  if (!isObj(raw.defaults)) warnings.push(`${where}: no "defaults", so it starts at bet 0.01, 2× multiplier, Over.`);
  const bet = num(d.betAmount ?? d.bet);
  const mult = num(d.multiplier);
  const side = SIDE_ALIASES[lc(d.condition ?? d.side ?? 'above')];
  if (bet !== null && bet < 0) errors.push(`${where}: "defaults.betAmount" cannot be negative.`);
  if (mult !== null && (mult < MULT_MIN || mult > MULT_MAX)) warnings.push(`${where}: "defaults.multiplier" ${mult} was clamped to ${MULT_MIN}–${MULT_MAX}.`);
  if (!side) errors.push(`${where}: "defaults.condition" must be "above" (Roll Over) or "below" (Roll Under).`);

  const rulesRaw = raw.conditions ?? raw.rules;
  if (rulesRaw !== undefined && !Array.isArray(rulesRaw)) errors.push(`${where}: "conditions" must be an array of rules.`);
  const rules = Array.isArray(rulesRaw) ? rulesRaw.map((r, i) => normalizeRule(r, `${where}, rule ${i + 1}`, errors, warnings)) : [];
  if (Array.isArray(rulesRaw) && rulesRaw.length === 0) warnings.push(`${where}: has no rules, so it bets the same amount every time.`);
  if (rules.length > 200) errors.push(`${where}: at most 200 rules.`);

  let game: GameId | undefined;
  if (raw.game !== undefined) {
    const g = ALL_GAMES.find((x) => x.id === raw.game || slug(x.id) === lc(raw.game).replace(/_/g, '-'));
    if (g) game = g.id;
    else warnings.push(`${where}: unknown "game" ${JSON.stringify(raw.game)}; use one of ${list(ALL_GAMES.map((x) => x.id))}.`);
  }

  if (errors.length > before) return null;
  const id = typeof raw.id === 'string' && /^[\w-]{1,64}$/.test(raw.id) ? raw.id : `imp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const out: StrategyDefinition = {
    id,
    name: name || 'Imported strategy',
    defaults: {
      betAmount: bet === null ? 0.01 : Math.round(bet * 1e8) / 1e8,
      multiplier: mult === null ? 2 : Math.min(MULT_MAX, Math.max(MULT_MIN, mult)),
      condition: side ?? 'above',
    },
    conditions: rules as StrategyCondition[],
  };
  if (typeof raw.description === 'string' && raw.description.trim()) out.description = raw.description.trim().slice(0, 2000);
  if (typeof raw.source === 'string' && /^https?:\/\//i.test(raw.source.trim())) out.source = raw.source.trim().slice(0, 500);
  if (game) out.game = game;
  return out;
}

/** Strips ``` fences and leading prose an assistant may wrap around the JSON. */
function extractJson(text: string): string {
  const t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  const start = t.search(/[[{]/);
  return start > 0 ? t.slice(start) : t;
}

/** Parses one strategy, an array, or {"strategies":[…]}, from JSON text or an already-parsed value. */
export function parseStrategyInput(input: unknown): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let data = input;
  if (typeof input === 'string') {
    if (!input.trim()) return { strategies: [], errors: ['Nothing to import: paste a strategy JSON.'], warnings };
    try {
      data = JSON.parse(extractJson(input));
    } catch (e) {
      return { strategies: [], errors: [`Not valid JSON: ${(e as Error).message}. Use double quotes and no trailing commas.`], warnings };
    }
  }
  const items = Array.isArray(data) ? data : isObj(data) && Array.isArray(data.strategies) ? data.strategies : [data];
  if (items.length > 100) return { strategies: [], errors: ['At most 100 strategies at once.'], warnings };
  const strategies: StrategyDefinition[] = [];
  items.forEach((item, i) => {
    const s = normalizeStrategy(item, items.length > 1 ? `Strategy ${i + 1}` : 'Strategy', errors, warnings);
    if (s) strategies.push(s);
  });
  return { strategies, errors, warnings };
}

/** The clean, documented shape for export and sharing (no internal id). */
export function strategyToPortable(s: StrategyDefinition) {
  return {
    format: FORMAT_NAME,
    version: FORMAT_VERSION,
    name: s.name,
    ...(s.description ? { description: s.description } : {}),
    ...(s.source ? { source: s.source } : {}),
    ...(s.game ? { game: s.game } : {}),
    defaults: { ...s.defaults },
    conditions: s.conditions.map((c) =>
      c.type === 'profit'
        ? { type: 'profit', metric: c.metric, op: c.op ?? 'gte', threshold: Number(c.threshold ?? c.value) || 0, action: c.action, ...(ACTION_META[c.action].needsVal ? { value: c.value } : {}), ...(c.param ? { param: c.param } : {}) }
        : { type: 'bet', when: c.when ?? 'every', count: c.count ?? 1, metric: c.metric, action: c.action, ...(ACTION_META[c.action].needsVal ? { value: c.value } : {}), ...(c.param ? { param: c.param } : {}) },
    ),
  };
}

export const strategyJson = (s: StrategyDefinition | StrategyDefinition[]) =>
  JSON.stringify(Array.isArray(s) ? s.map(strategyToPortable) : strategyToPortable(s), null, 2);

const b64urlEncode = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlDecode = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export const LINK_KEY = 'strategy';

/** "#strategy=…" fragment for a share link. Fragments never reach the server. */
export const strategyLinkHash = (s: StrategyDefinition) => `#${LINK_KEY}=${b64urlEncode(JSON.stringify(strategyToPortable(s)))}`;

/** Reads a "#strategy=" fragment: base64url (from Share) or URL-encoded / raw JSON (from an AI or a person). */
export function decodeStrategyHash(hash: string): string | null {
  const m = hash.match(new RegExp(`^#?${LINK_KEY}=([\\s\\S]+)$`));
  if (!m) return null;
  const v = m[1];
  try {
    const text = decodeURIComponent(v);
    if (/^\s*[[{]/.test(text)) return text;
  } catch { /* not URI-encoded */ }
  try { return b64urlDecode(v); } catch { return null; }
}
