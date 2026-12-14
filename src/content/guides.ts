/**
 * SEO content: one guide per game plus standalone strategy articles.
 * Used by the app (GameGuide under each game) and by scripts/prerender.mjs (static HTML + JSON-LD).
 * Keep it plain data: no imports beyond types, so the prerender script can load it.
 */
import type { GameId } from '../engine/types';

export interface Faq { q: string; a: string }
export interface GameGuide {
  intro: string;
  how: string[];
  odds: string;
  strategies: string[];
  faq: Faq[];
}

export const GAME_GUIDES: Record<GameId, GameGuide> = {
  dice: {
    intro:
      'Dice is the simplest casino original and the best place to learn how a betting strategy really behaves. You pick a target between 0.00 and 100.00, choose Roll Over or Roll Under, and the multiplier follows from your win chance.',
    how: [
      'Set a win chance between 0.01% and 98%; the payout multiplier is 99 ÷ win chance (49.5% pays 2.00×).',
      'Choose Roll Over or Roll Under and place a bet, or switch to Auto to run hundreds of bets with on-win and on-loss rules.',
      'Every roll comes from HMAC-SHA256 of your server seed, client seed and nonce, so it can be checked in the fairness panel.',
    ],
    odds: 'Dice has a 1% house edge at every win chance. Changing the target only trades how often you win against how much each win pays.',
    strategies: [
      'Martingale at 2.00×: double after each loss, reset after a win. Backtest it to see how often a losing streak hits your max bet.',
      'Low-risk grind at 1.10×–1.20×: wins about 85–90% of rolls, but one loss erases many wins.',
      'Paroli: raise the bet after wins and reset after three in a row, limiting losses to one base bet per cycle.',
    ],
    faq: [
      { q: 'What win chance is best for dice?', a: 'None changes the expected loss: every setting returns 99% over time. Lower chances give rarer, bigger wins; higher chances give steadier, smaller ones.' },
      { q: 'Can I backtest a dice strategy over a million bets?', a: 'Yes. Open the Backtest Lab, pick a strategy and run up to 100 seeds with horizons from 1,000 bets to a million or until bust.' },
    ],
  },
  limbo: {
    intro:
      'Limbo asks one question: will the random multiplier reach your target? Set a target from 1.01× up to 1,000,000× and win if the result lands at or above it.',
    how: [
      'Enter a target multiplier; the win chance is shown next to it (2.00× is 49.5%, 10× is 9.9%).',
      'Use Auto or Strategy mode to change the bet or the target after wins and losses.',
      'The result is 0.99 ÷ a provably fair random float, floored to two decimals.',
    ],
    odds: 'Limbo returns 99% at every target. High targets win rarely but pay a lot, so variance is much higher than the average suggests.',
    strategies: [
      'Moon hunting at 100×+ with a flat bet: measure how long a bankroll lasts between hits.',
      'Martingale at 2× works the same as on Dice; try a stop-loss to cap the damage.',
      'Use the strategy creator to raise the target after losses instead of the bet.',
    ],
    faq: [
      { q: 'What is the win chance at a given Limbo target?', a: 'Win chance (%) = 99 ÷ target. A 3× target wins 33% of the time.' },
      { q: 'Is Limbo the same as Crash?', a: 'The odds at a fixed cash-out are similar, but Limbo resolves instantly with no live curve.' },
    ],
  },
  mines: {
    intro:
      'Mines hides gems and mines on a 5×5 grid. Choose how many mines (1–24), reveal tiles one by one, and cash out before you hit a mine.',
    how: [
      'More mines means a bigger multiplier on every safe tile.',
      'The multiplier after k gems is 0.99 × C(25, k) ÷ C(25 − mines, k).',
      'In Auto mode, pick the tiles on the board and every round reveals that same set.',
    ],
    odds: 'Mines returns 99% whether you play one mine or twenty-four; the choice only changes how volatile the game is.',
    strategies: [
      '3 mines and 2–3 tiles is a popular low-variance setup; backtest it with Martingale to see the true bust rate.',
      '1 mine with many tiles behaves like a high-chance dice bet.',
      'Use "Set game setting" in the strategy creator to add mines after a win streak.',
    ],
    faq: [
      { q: 'Which tiles are safest in Mines?', a: 'None. Mine positions come from a provably fair shuffle, so every unrevealed tile has the same chance.' },
      { q: 'How many mines should I use?', a: 'It only changes variance. Fewer mines give smaller, steadier wins; more mines give big multipliers that rarely land.' },
    ],
  },
  plinko: {
    intro:
      'Plinko drops a ball through 8 to 16 rows of pegs. Each peg sends it left or right, and the slot it lands in sets the payout.',
    how: [
      'Choose 8–16 rows and Low, Medium or High risk.',
      'Edge slots pay the most but are the hardest to reach; middle slots usually pay under 1×.',
      'Each row uses one provably fair float: below 0.5 goes left, above goes right.',
    ],
    odds: 'Every row and risk setting is tuned to roughly 99% return. High risk at 16 rows has the widest spread, from 0.2× to 1,000×.',
    strategies: [
      'Flat betting on High risk: see how long a bankroll survives waiting for an edge slot.',
      'Low risk with Martingale: most drops return close to your stake, so losses build slowly.',
      'Compare 8 and 16 rows over a million drops in the Backtest Lab.',
    ],
    faq: [
      { q: 'How often does Plinko hit the 1,000× slot?', a: 'At 16 rows it needs all 16 bounces to go the same way: 2 in 65,536 drops.' },
      { q: 'Does the number of rows change the house edge?', a: 'No. Rows and risk only change how payouts are spread.' },
    ],
  },
  crash: {
    intro:
      'In Crash a multiplier climbs from 1.00× until it crashes. Cash out before the crash to win your stake times the multiplier.',
    how: [
      'Place a bet, watch the curve, and press Cash out, or set an auto cash-out.',
      'Auto and Strategy modes play rounds at your auto cash-out target, so you can test cash-out rules quickly.',
      'Crash points come from an HMAC-SHA256 hash of your seeds and can be verified.',
    ],
    odds: 'A fixed cash-out works like a Limbo target: higher cash-outs win less often. A share of rounds crash immediately at 1.00×.',
    strategies: [
      'Auto cash-out at 2× with Martingale, the classic crash system; backtest it before trusting it.',
      'Use "Add to target multiplier" to chase a higher cash-out after each loss.',
      'Flat bets at 1.5× compared with 10×: same bankroll, very different survival curves.',
    ],
    faq: [
      { q: 'Is there a best time to cash out in Crash?', a: 'No. Each round is independent, and no cash-out point beats the house edge over time.' },
      { q: 'Is this multiplayer Crash?', a: 'Not yet. Rounds come from your own seeds, so they are fully reproducible.' },
    ],
  },
  keno: {
    intro: 'Keno draws 10 numbers from 40. Pick up to 10 numbers yourself and get paid by how many of yours are drawn.',
    how: [
      'Pick 1–10 numbers, or use Auto pick.',
      'Choose a risk level (Classic, Low, Medium, High); the paytable shows the payout for every hit count.',
      'The draw is a provably fair shuffle of the 40 numbers.',
    ],
    odds: 'Each paytable returns about 99%. Picking more numbers and higher risk makes the top prizes bigger and rarer.',
    strategies: [
      'Few picks on Low risk for frequent small returns.',
      '10 picks on High risk to measure how rare the top prize really is.',
      'Use the Backtest Lab to compare risk levels over the same seeds.',
    ],
    faq: [
      { q: 'Are some Keno numbers luckier?', a: 'No. Every number has the same 10-in-40 chance in every draw.' },
      { q: 'How many numbers should I pick?', a: 'It changes the payout shape, not the long-run return.' },
    ],
  },
  wheel: {
    intro: 'Wheel spins a ring of 10 to 50 segments, each with a multiplier. The segment under the pointer is your payout.',
    how: [
      'Choose the number of segments and Low, Medium or High risk.',
      'High risk puts one large multiplier among many zero segments.',
      'The winning segment is floor(float × segments) from your seeds.',
    ],
    odds: 'Every layout is set to roughly 99% return; more segments and higher risk concentrate the value in fewer segments.',
    strategies: ['Low risk with flat bets for a slow, steady test.', 'High risk at 50 segments to study long dry spells.', 'Martingale on Medium to see how often you need several spins to recover.'],
    faq: [{ q: 'Does the wheel remember previous spins?', a: 'No. Every spin is independent and verifiable.' }],
  },
  hilo: {
    intro: 'Hilo shows a card; guess whether the next one is higher or lower. Every correct guess multiplies your payout, and you can cash out at any time.',
    how: [
      'Bet to draw the first card, then choose Higher or Lower; the panel shows each side\'s chance and multiplier.',
      'Skip a card you don\'t like, or cash out to lock in the multiplier.',
      'Auto mode always takes the likelier side and cashes out at your target.',
    ],
    odds: 'Each guess pays 0.99 ÷ its probability, so Hilo returns 99% however you play.',
    strategies: ['Cash out at 1.5×–2× for frequent small wins.', 'Combine a 3× cash-out target with Paroli.', 'Backtest different cash-out targets to compare bust rates.'],
    faq: [{ q: 'Does Hilo use a real deck?', a: 'It uses an unlimited deck, so every card has the same chance on every draw.' }],
  },
  diamonds: {
    intro: 'Diamonds draws five gems from seven colours and pays for matches, like a poker hand: pairs, three of a kind, full house, up to five of a kind at 50×.',
    how: ['Press Bet; there are no settings.', 'Each gem colour comes from floor(float × 7).', 'Auto mode is useful for testing pure bet-sizing systems.'],
    odds: 'The paytable returns about 98%. Most rounds pay a pair or nothing.',
    strategies: ['Flat bets to measure the natural swing.', 'Martingale or D\'Alembert, since the game has no other choices.'],
    faq: [{ q: 'How rare is five of a kind?', a: 'All five gems match about once in 2,401 rounds.' }],
  },
  dragonTower: {
    intro: 'Climb a 9-level tower by picking a safe egg on each row. Each level raises the multiplier; one wrong pick ends the round.',
    how: ['Choose a difficulty from Easy (3 of 4 safe) to Master (1 of 4 safe).', 'Pick one egg per row and cash out whenever you like.', 'In Auto mode, choose an egg on each row and the number of levels to climb.'],
    odds: 'Multipliers are set to about 98% return at every difficulty.',
    strategies: ['Easy for 2–3 levels is a high-chance setup for progression systems.', 'Hard for 1–2 levels for bigger multipliers with fewer wins.'],
    faq: [{ q: 'Is any column safer?', a: 'No. Safe eggs are placed by a provably fair shuffle on every row.' }],
  },
  slide: {
    intro: 'Slide spins a reel of multipliers past a marker. Set a target multiplier; you win if the one under the marker reaches it.',
    how: ['Enter a target; the win chance is 99 ÷ target.', 'Auto and Strategy modes change the bet or target between rounds.', 'Results use the same provably fair float as Limbo.'],
    odds: 'Slide returns 99% at every target.',
    strategies: ['A 2× target with Martingale, then compare the bust rate against Limbo.', 'Raise the target after losses with the strategy creator.'],
    faq: [{ q: 'Is Slide multiplayer?', a: 'Here every round is generated from your own seeds, so it is single-player and reproducible.' }],
  },
  roulette: {
    intro: 'European roulette with a single zero. Spread chips across numbers, colours, dozens, columns and even-money bets.',
    how: ['Pick a chip and place it on the table; shift-click removes chips.', 'The winning pocket is floor(float × 37).', 'In Auto mode, your chip layout is repeated each round as a share of the bet.'],
    odds: 'Every roulette bet has the same 2.7% house edge from the single zero.',
    strategies: ['Martingale on red/black, the most famous system; see where the table limit stops it.', 'D\'Alembert on even-money bets for a gentler progression.', 'Use "Switch side" to alternate red and black after losses.'],
    faq: [{ q: 'Does betting on both red and black help?', a: 'No. You lose on zero and break even otherwise, so the house edge still applies.' }],
  },
  blackjack: {
    intro: 'Beat the dealer\'s hand without going over 21. Blackjack pays 3:2 and the dealer stands on all 17s.',
    how: ['Hit, Stand or Double after the deal.', 'In manual play the panel shows what basic strategy recommends.', 'Auto mode plays every hand with basic strategy, so it measures bet-sizing systems on their own.'],
    odds: 'With basic strategy blackjack has one of the lowest house edges, under 1%.',
    strategies: ['Flat betting with basic strategy as a baseline.', 'Martingale with doubles: note how doubling down raises the stake.', 'Paroli to press winning streaks.'],
    faq: [{ q: 'Can card counting work here?', a: 'No. Cards come from an unlimited deck, so there is nothing to count.' }],
  },
  baccarat: {
    intro: 'Bet on Player, Banker or Tie. The hand closest to 9 wins, with standard third-card rules.',
    how: ['Place chips on Player, Banker or Tie.', 'Cards are drawn from an unlimited deck using your seeds.', 'Use "Switch side" in the strategy creator to swap Player and Banker after losses.'],
    odds: 'Banker has the lowest house edge; Tie pays well but has the highest edge.',
    strategies: ['Always Banker with flat bets as a baseline.', 'Martingale on Player, then compare bust rates.', 'Follow-the-streak rules with Switch side.'],
    faq: [{ q: 'Why does Banker pay less?', a: 'Banker wins slightly more often, so its payout is trimmed to keep the edge.' }],
  },
  videoPoker: {
    intro: 'Jacks or Better video poker: you get five cards, hold the ones you want, and draw replacements. Pairs of Jacks or better pay.',
    how: ['Deal, click cards to hold them, then draw.', '"Suggest holds" shows a simple optimal-style hold.', 'Auto mode plays a fixed hold strategy every hand.'],
    odds: 'With good holds the return is above 99%. Bad holds lower it a lot.',
    strategies: ['Flat bets with the suggested holds as a baseline.', 'Paroli to press winning hands.'],
    faq: [{ q: 'What pays in Jacks or Better?', a: 'Jacks or better pays 1×, two pair 2×, up to a royal flush at 800×.' }],
  },
  flip: {
    intro: 'Call heads or tails. Each correct call doubles the multiplier (0.98 × 2ⁿ), and you can cash out after any flip.',
    how: ['Bet, then call Heads or Tails for each flip.', 'Cash out to lock in the current multiplier.', 'Auto mode calls one side for a set number of flips in a row.'],
    odds: 'Flip returns 98% at any streak length.',
    strategies: ['One flip per round with Martingale, a pure 50/50 test.', 'Use "Set game setting" to raise flips per round after wins.'],
    faq: [{ q: 'Is heads or tails more likely?', a: 'Neither. Each flip is a fair 50/50 from your seeds.' }],
  },
  pump: {
    intro: 'Pump inflates a balloon; each pump raises the multiplier until it pops. Cash out before it bursts.',
    how: ['Pick a difficulty; harder settings pop sooner but pay more per pump.', 'Pump or cash out at each step.', 'Auto mode pumps a fixed number of times per round.'],
    odds: 'Multipliers are set to about 98% return at every difficulty.',
    strategies: ['Easy with 3–5 pumps for frequent wins.', 'Change pumps per round with "Set game setting" after losses.'],
    faq: [{ q: 'Can I predict when the balloon pops?', a: 'No. Pop points come from a provably fair shuffle fixed before the round starts.' }],
  },
  cases: {
    intro: 'Open a case and win one item; each item has a multiplier. Riskier cases hold rarer, bigger prizes.',
    how: ['Choose a difficulty from Easy to Expert.', 'The reel stops on the item picked by your provably fair roll.', 'Use Auto mode to open many cases quickly.'],
    odds: 'Every case is set to about 98% return.',
    strategies: ['Flat bets on Expert to see how long a dry spell lasts.', 'Easy with Martingale for small, frequent returns.'],
    faq: [{ q: 'Are case odds published?', a: 'Yes. Each item\'s chance and multiplier is in the case table.' }],
  },
};

export interface StrategyArticle {
  slug: string;
  name: string;
  title: string;
  description: string;
  sections: { h: string; p: string[] }[];
  tryIn: GameId[];
  faq: Faq[];
}

export const STRATEGY_ARTICLES: StrategyArticle[] = [
  {
    slug: 'martingale',
    name: 'Martingale',
    title: 'Martingale Strategy Simulator – Does Doubling After a Loss Work?',
    description: 'How the Martingale betting strategy works, why it eventually busts, and how to backtest it free over a million bets on dice, crash, roulette and more.',
    sections: [
      { h: 'How Martingale works', p: ['Bet on an outcome that pays about 2×. After a loss, double the bet; after a win, go back to the base bet. Each win recovers every loss in the streak plus one base bet of profit.'] },
      { h: 'Why it fails', p: ['The bet grows exponentially: ten losses in a row needs 1,024 times the base bet. At a 49.5% win chance, ten straight losses happen roughly once every 900 rounds, so over thousands of bets a long streak is almost certain. Table limits and bankroll make the final loss far bigger than all the small wins.', 'The house edge doesn\'t change: expected loss is still 1% of everything you wager, and Martingale makes you wager much more.'] },
      { h: 'How to test it', p: ['Open Dice, choose Strategy mode and load the Martingale preset, then open the Backtest Lab. Run 100 seeds to bust and look at the median number of bets before ruin. Then try it on Crash at 2×, Roulette on red, or Mines with 3 mines and 2 tiles.'] },
    ],
    tryIn: ['dice', 'crash', 'roulette', 'limbo'],
    faq: [
      { q: 'Is Martingale profitable?', a: 'Not in the long run. It produces many small wins and an occasional loss that wipes them out; simulations show the expected value is still negative.' },
      { q: 'What multiplier should I use for Martingale?', a: 'The classic version uses about 2×. Higher multipliers let you increase the bet less after a loss, but streaks of losses get longer.' },
    ],
  },
  {
    slug: 'paroli',
    name: 'Paroli (Reverse Martingale)',
    title: 'Paroli / Reverse Martingale Strategy – Simulate Positive Progression Betting',
    description: 'The Paroli system doubles after wins instead of losses. See how it behaves, what it risks, and backtest it free with paper money.',
    sections: [
      { h: 'How Paroli works', p: ['Start with a base bet. After a win, double it; after three wins in a row (or any loss), return to the base bet. You never risk more than one base bet from your own bankroll per cycle.'] },
      { h: 'What to expect', p: ['Most cycles lose one base bet. Occasionally three wins in a row pay seven base bets. Losses stay small and predictable, but the house edge is unchanged.'] },
      { h: 'How to test it', p: ['Load the Paroli preset in Strategy mode on any game, then compare it with Martingale in the Backtest Lab using the same seeds.'] },
    ],
    tryIn: ['dice', 'baccarat', 'blackjack', 'flip'],
    faq: [{ q: 'Is Paroli safer than Martingale?', a: 'It risks much less per cycle, so it rarely busts quickly, but it still loses the house edge over time.' }],
  },
  {
    slug: 'dalembert',
    name: "D'Alembert",
    title: "D'Alembert Betting Strategy Simulator – Test the Gentle Progression",
    description: "The D'Alembert system adds one unit after a loss and removes one after a win. Learn how it works and backtest it free.",
    sections: [
      { h: "How D'Alembert works", p: ['Pick a unit size. After a loss, increase the bet by one unit; after a win, decrease it by one unit (never below one). The progression is linear, not exponential.'] },
      { h: 'Strengths and weaknesses', p: ['Bets grow slowly, so a bad run hurts far less than with Martingale. But a long losing period still leaves you betting many units while behind, and the house edge stays.'] },
      { h: 'How to test it', p: ["Load the D'Alembert preset and run it on Dice or Roulette even-money bets. Compare drawdown against Martingale in the Backtest Lab."] },
    ],
    tryIn: ['dice', 'roulette', 'baccarat'],
    faq: [{ q: "Does D'Alembert work?", a: 'It reduces the swings compared with Martingale but cannot overcome the house edge.' }],
  },
  {
    slug: 'flat-betting',
    name: 'Flat betting',
    title: 'Flat Betting vs Progressions – Simulate the Baseline Strategy',
    description: 'Flat betting stakes the same amount every round. See why it is the baseline for judging every other betting strategy, with free simulations.',
    sections: [
      { h: 'What flat betting is', p: ['Bet the same amount every round, whatever happened before. It is the simplest strategy and the baseline every system should be compared against.'] },
      { h: 'Why it matters', p: ['Because bet size doesn\'t chase losses, your expected loss is exactly the house edge times your total wager. Progressions only change the shape of results, not the average.'] },
      { h: 'How to test it', p: ['Run Auto mode with On Win and On Loss both set to Reset, then compare the result against any progression on the same seeds.'] },
    ],
    tryIn: ['dice', 'plinko', 'keno', 'blackjack'],
    faq: [{ q: 'Is flat betting the best strategy?', a: 'It is the most predictable. No staking plan improves the expected return.' }],
  },
  {
    slug: 'stop-loss-take-profit',
    name: 'Stop-loss & take-profit',
    title: 'Stop-Loss and Take-Profit Rules for Betting – Simulate When to Stop',
    description: 'How stop-loss and take-profit limits change your betting sessions, and how to test them free with paper money and backtests.',
    sections: [
      { h: 'What the limits do', p: ['A take-profit stops the session once you are up a set amount; a stop-loss stops it once you are down a set amount. They don\'t change the odds of any bet, but they change how sessions end.'] },
      { h: 'What simulations show', p: ['A tight take-profit with a wide stop-loss wins most sessions but loses big in a few. The average over many sessions still matches the house edge times the amount wagered.'] },
      { h: 'How to test it', p: ['Set Stop on profit and Stop on loss in Auto mode, or add profit conditions in the strategy creator, then run many seeds in the Backtest Lab.'] },
    ],
    tryIn: ['dice', 'crash', 'mines'],
    faq: [{ q: 'Should I use a stop-loss?', a: 'It limits how much a single session can lose, which is useful for bankroll control, even though it does not change the long-run return.' }],
  },
];
