/**
 * Public docs for the strategy format, built from the engine's own tables.
 * scripts/prerender.mjs writes them to /docs/strategy-json (HTML), /docs/strategy-json.md,
 * /strategy.schema.json and /llms.txt.
 */
import { ACTION_META } from '../engine/strategies';
import {
  ACTION_HELP, ACTIONS, BET_METRICS, FORMAT_NAME, FORMAT_VERSION, gameCapabilities, LINK_KEY, MULT_MAX, MULT_MIN,
  OPS, PROFIT_METRICS, WHEN_HELP, WHENS,
} from '../engine/strategyFormat';

export const DOCS_PATH = '/docs/strategy-json';

/** Worked examples; the test suite parses every one, so they always import cleanly. */
export const STRATEGY_EXAMPLES: { title: string; note: string; json: Record<string, unknown> }[] = [
  {
    title: 'Martingale on Dice',
    note: 'Double after every loss, back to the base bet after a win, stop at +50 or −200.',
    json: {
      format: FORMAT_NAME, version: FORMAT_VERSION, name: 'Martingale 2x', game: 'dice',
      defaults: { betAmount: 1, multiplier: 2, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 100 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet' },
        { type: 'profit', metric: 'profit', op: 'gte', threshold: 50, action: 'stop_autobet' },
        { type: 'profit', metric: 'loss', op: 'gte', threshold: 200, action: 'stop_autobet' },
      ],
    },
  },
  {
    title: 'Paroli (reverse Martingale) with a 3-win cap',
    note: 'Double after a win, reset after three wins in a row or any loss.',
    json: {
      format: FORMAT_NAME, version: FORMAT_VERSION, name: 'Paroli 3-step',
      defaults: { betAmount: 1, multiplier: 2, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'increase_bet_pct', value: 100 },
        { type: 'bet', when: 'every_streak', count: 3, metric: 'wins', action: 'reset_bet' },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'reset_bet' },
      ],
    },
  },
  {
    title: 'High-multiplier hunt that raises the chance on long losing streaks',
    note: 'Bet at 99×; after 50 losses in a row switch to 10×; go back after a win; flip side every 25 bets.',
    json: {
      format: FORMAT_NAME, version: FORMAT_VERSION, name: '99x hunter', game: 'limbo',
      source: 'https://www.youtube.com/watch?v=EXAMPLE',
      defaults: { betAmount: 0.1, multiplier: 99, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'first_streak', count: 50, metric: 'losses', action: 'set_multiplier', value: 10 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 1 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet' },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_chance' },
        { type: 'bet', when: 'every', count: 25, metric: 'bets', action: 'switch_over_under' },
      ],
    },
  },
  {
    title: 'Mines: add a mine after each win, back to 3 after a loss',
    note: 'set_param changes a game setting; reset_params restores the starting settings.',
    json: {
      format: FORMAT_NAME, version: FORMAT_VERSION, name: 'Mines ladder', game: 'mines',
      defaults: { betAmount: 1, multiplier: 2, condition: 'above' },
      conditions: [
        { type: 'bet', when: 'first_streak', count: 1, metric: 'wins', action: 'set_param', param: 'mines', value: 4 },
        { type: 'bet', when: 'first_streak', count: 2, metric: 'wins', action: 'set_param', param: 'mines', value: 5 },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'reset_params' },
        { type: 'bet', when: 'every', count: 1, metric: 'losses', action: 'increase_bet_pct', value: 50 },
        { type: 'bet', when: 'every', count: 1, metric: 'wins', action: 'reset_bet' },
      ],
    },
  },
];

const table = (head: string[], rows: string[][]) =>
  [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
const code = (s: string) => `\`${s}\``;

/** Full docs as Markdown (served as-is, and converted to HTML for the docs page). */
export function strategyDocsMarkdown(site: string): string {
  const games = gameCapabilities();
  const example = JSON.stringify(STRATEGY_EXAMPLES[0].json);
  const exampleLink = `${site}/dice#${LINK_KEY}=${encodeURIComponent(example)}`;
  return `# PaperBet strategy JSON

PaperBet is a free betting strategy simulator that uses paper money only. Strategies are plain JSON, so you can write them by hand or ask an AI assistant to turn a strategy from a video or post into one, then open it in PaperBet to run it live or backtest it over many seeds.

**Nothing here involves real money.** Balances can't be bought, won or withdrawn.

## Quick start

1. Write the strategy as JSON (format below), or ask an assistant: *"Read ${site}${DOCS_PATH} and turn this strategy into PaperBet JSON: <link or description>"*.
2. Test it:
   - **Link:** open ${code(`${site}/<game>#${LINK_KEY}=<URL-encoded JSON>`)}. PaperBet shows what it found and lets you add it and open the Backtest Lab.
   - **Paste:** in any game, choose Strategy → **Import / share** → paste the JSON.
3. Check the rules PaperBet lists back to you; it explains anything it had to fix or skip.

Example link (Martingale on Dice): [open in PaperBet](${exampleLink})

## Shape

\`\`\`json
{
  "format": "${FORMAT_NAME}",
  "version": ${FORMAT_VERSION},
  "name": "Martingale 2x",
  "description": "optional notes",
  "source": "https://optional-link-to-the-video",
  "game": "dice",
  "defaults": { "betAmount": 1, "multiplier": 2, "condition": "above" },
  "conditions": [
    { "type": "bet", "when": "every", "count": 1, "metric": "losses", "action": "increase_bet_pct", "value": 100 },
    { "type": "bet", "when": "every", "count": 1, "metric": "wins", "action": "reset_bet" }
  ]
}
\`\`\`

- You can paste one strategy, an array of them, or ${code('{"strategies": [ … ]}')}.
- ${code('format')}, ${code('version')}, ${code('description')}, ${code('source')} and ${code('game')} are optional. ${code('rules')} is accepted as another name for ${code('conditions')}.
- JSON Schema: ${site}/strategy.schema.json

### defaults (where every run starts)

${table(['Field', 'Meaning'], [
  [code('betAmount'), 'Starting bet in the player\'s currency. ' + code('reset_bet') + ' returns to it.'],
  [code('multiplier'), `Starting target multiplier, ${MULT_MIN}–${MULT_MAX}. Win chance = 99 / multiplier (2× → 49.5%). Used by games with a chance column below.`],
  [code('condition'), `${code('"above"')} (Roll Over) or ${code('"below"')} (Roll Under). Dice only.`],
])}

## How rules run

After **every bet**, PaperBet checks the rules **from top to bottom** and applies **every** rule that matches, in order. Order matters: put ${code('reset_bet')} before an increase if both can fire on the same bet. Streaks count consecutive results of the same kind; a win ends a loss streak and vice versa.

There are two kinds of rule.

### Bet rules: \`"type": "bet"\`

Fire on what just happened.

${table(['Field', 'Values'], [
  [code('metric'), BET_METRICS.map(code).join(', ') + ' (' + code('bets') + ' counts every bet).'],
  [code('when'), WHENS.map(code).join(', ') + '. Default ' + code('every') + '.'],
  [code('count'), 'Whole number ≥ 1 (≥ 0 for ' + code('streak_gt') + '). Default 1.'],
])}

${table(['when', 'Fires when'], WHENS.map((w) => [code(w), WHEN_HELP[w]]))}

### Profit rules: \`"type": "profit"\`

Fire while a session total meets a threshold (checked after every bet).

${table(['Field', 'Values'], [
  [code('metric'), `${code('profit')} (session profit), ${code('loss')} (session loss as a positive number), ${code('balance')}.`],
  [code('op'), OPS.map(code).join(', ') + ' (greater than, greater or equal, lower than, lower or equal). Default ' + code('gte') + '.'],
  [code('threshold'), 'Number in the player\'s currency.'],
])}

A typical stop-loss is ${code('{"type":"profit","metric":"loss","op":"gte","threshold":200,"action":"stop_autobet"}')}.

## Actions

${table(['action', 'value', 'What it does'], ACTIONS.map((a) => [code(a), ACTION_META[a].needsVal ? (ACTION_META[a].unit === '₹' ? 'amount' : ACTION_META[a].unit === '×' ? 'multiplier' : a === 'set_param' ? 'number (+ ' + code('param') + ')' : a.endsWith('_flat') ? 'percentage points' : 'percent') : '—', ACTION_HELP[a]]))}

Percent actions on the bet compound: three +100% steps turn 1 into 8. Win chance is always kept between 0.01% and 98%.

## Games

Every strategy works in every game; actions a game can't use are skipped there (PaperBet greys them out). Use the game id in ${code('"game"')} and the slug in links.

${table(['Game', 'id', 'Link slug', 'Chance / multiplier actions', 'switch_over_under flips', 'set_param settings'], games.map((g) => [
  g.name, code(g.id), code(`/${g.slug}`), g.chance ? 'yes' : 'no (skipped)', g.side ?? '— (skipped)',
  g.settings.length ? g.settings.map((s) => `${code(s.key)} (${s.min}–${s.max})`).join(', ') : '—',
]))}

## Examples

${STRATEGY_EXAMPLES.map((e) => `### ${e.title}\n\n${e.note}\n\n\`\`\`json\n${JSON.stringify(e.json, null, 2)}\n\`\`\``).join('\n\n')}

## Instructions for AI assistants

When a user asks you to convert a betting strategy (from a video, post or description) into PaperBet:

1. Reply with **one JSON object** in a \`\`\`json code block, following this page exactly. Use only the field names and values listed here.
2. Translate the strategy faithfully. If it uses something PaperBet can't express (for example betting on two outcomes at once), say so plainly and choose the closest rules.
3. Pick sensible ${code('defaults')} from the strategy (starting bet, multiplier or win chance, side) and set ${code('game')}.
4. Add stop rules only if the strategy has them, and put the video or post URL in ${code('source')}.
5. Give a test link: ${code(`${site}/<game slug>#${LINK_KEY}=`)} followed by the JSON passed through ${code('encodeURIComponent')} (compact, no newlines). If you can't encode reliably, tell the user to paste the JSON into Strategy → Import / share instead.
6. You cannot run PaperBet yourself. Tell the user to open the link and use **Backtest** to see the bust rate, drawdown and ROI over many seeds.
7. Remind the user that no betting strategy beats the house edge; PaperBet is for testing with paper money.
`;
}

/** JSON Schema (draft 2020-12) for one strategy. */
export function strategySchema(site: string) {
  const games = gameCapabilities();
  const action = { type: 'string', enum: ACTIONS, description: 'What to do when the rule fires.' };
  const value = { type: 'number', description: 'Amount for the action; see the actions table. Not needed for reset_*, switch_over_under and stop_autobet.' };
  const param = { type: 'string', enum: [...new Set(games.flatMap((g) => g.settings.map((s) => s.key)))], description: 'Game setting for set_param.' };
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `${site}/strategy.schema.json`,
    title: 'PaperBet strategy',
    description: `A betting strategy for the PaperBet simulator. Docs: ${site}${DOCS_PATH}`,
    type: 'object',
    required: ['name', 'defaults', 'conditions'],
    properties: {
      format: { const: FORMAT_NAME },
      version: { const: FORMAT_VERSION },
      name: { type: 'string', maxLength: 80 },
      description: { type: 'string', maxLength: 2000 },
      source: { type: 'string', format: 'uri' },
      game: { type: 'string', enum: games.map((g) => g.id) },
      defaults: {
        type: 'object',
        required: ['betAmount', 'multiplier', 'condition'],
        properties: {
          betAmount: { type: 'number', minimum: 0 },
          multiplier: { type: 'number', minimum: MULT_MIN, maximum: MULT_MAX },
          condition: { type: 'string', enum: ['above', 'below'] },
        },
        additionalProperties: false,
      },
      conditions: {
        type: 'array',
        maxItems: 200,
        items: {
          oneOf: [
            {
              type: 'object', title: 'Bet rule', required: ['type', 'metric', 'action'],
              properties: { type: { const: 'bet' }, when: { type: 'string', enum: WHENS, default: 'every' }, count: { type: 'integer', minimum: 0, default: 1 }, metric: { type: 'string', enum: [...BET_METRICS] }, action, value, param },
              additionalProperties: false,
            },
            {
              type: 'object', title: 'Profit rule', required: ['type', 'metric', 'op', 'threshold', 'action'],
              properties: { type: { const: 'profit' }, metric: { type: 'string', enum: [...PROFIT_METRICS] }, op: { type: 'string', enum: [...OPS] }, threshold: { type: 'number' }, action, value, param },
              additionalProperties: false,
            },
          ],
        },
      },
    },
    additionalProperties: false,
  };
}

export function llmsTxt(site: string): string {
  const games = gameCapabilities();
  return `# PaperBet

> Free betting strategy simulator with paper money: 18 provably fair casino-style games (Dice, Limbo, Crash, Mines, Plinko and more), automated strategies and a backtest lab. Nothing can be bought, won or withdrawn.

Strategies are JSON. To convert a strategy from a video or post, read the format and reply with one JSON object plus a test link.

## Docs

- [Strategy JSON format](${site}${DOCS_PATH}.md): fields, rule semantics, actions, per-game support, examples and instructions for assistants
- [JSON Schema](${site}/strategy.schema.json)
- [Strategy guides](${site}/strategies): Martingale, Paroli, D'Alembert and more, explained

## Test a strategy

Open ${site}/<game slug>#${LINK_KEY}=<URL-encoded strategy JSON>. Game slugs: ${games.map((g) => g.slug).join(', ')}.
`;
}
