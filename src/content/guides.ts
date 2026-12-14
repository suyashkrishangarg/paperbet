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
  {
    slug: 'fibonacci',
    name: 'Fibonacci',
    title: 'Fibonacci Betting Strategy – How It Works and Why It Still Loses',
    description: 'The Fibonacci betting system steps up the number sequence after a loss and back two steps after a win. See the maths, the worst case and how to test it free.',
    sections: [
      { h: 'How the Fibonacci system works', p: ['Bet units follow the sequence 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, where each number is the sum of the two before it. Start at the first 1 on an even-money bet (about 2×). After a loss, move one step forward. After a win, move two steps back. The sequence ends, and a new one starts, when you are back at the beginning.', 'Because two steps back undo the last two losses, one win covers roughly the two bets before it. The aim is to end each sequence slightly ahead.'] },
      { h: 'The worst case in numbers', p: ['Ten losses in a row cost 1 + 1 + 2 + 3 + 5 + 8 + 13 + 21 + 34 + 55 = 143 units, and the next bet is 89 units. That is slower growth than Martingale, which would need 1,024 units on the eleventh bet, but it is still growth you cannot stop once you are deep in the sequence.', 'At a 49.5% win chance a run of ten losses happens about once every 930 sequences of ten bets. Over 1,000 bets the chance of seeing at least one such run is about 41%; over 10,000 bets it is above 99%.'] },
      { h: 'What the simulator shows', p: ['Most sessions finish a little ahead. A few sessions run deep into the sequence while behind, and those few hold most of the loss. Average them all and you land on the house edge: about 1% of everything wagered on dice, crash and limbo.'] },
      { h: 'How to test it', p: ['The rules engine has no Fibonacci step yet, but you can test a close cousin. Each Fibonacci number is about 1.6 times the one before, so in Strategy mode add "every loss: increase bet by 62%" and "every win: reset bet". It is a little harsher than real Fibonacci, which only steps back two after a win. Backtest it next to Martingale and D\'Alembert on the same seeds: the three bracket Fibonacci from both sides.'] },
    ],
    tryIn: ['dice', 'roulette', 'crash', 'baccarat'],
    faq: [
      { q: 'Is the Fibonacci strategy better than Martingale?', a: 'It is gentler: bets grow more slowly, so busts are rarer and smaller. It does not change the expected loss per unit wagered, which is set by the game.' },
      { q: 'What bet should I use with Fibonacci?', a: 'It is designed for bets that pay about 2×, such as dice at 49.5% or red in roulette. At higher multipliers each win covers more than two steps.' },
    ],
  },
  {
    slug: 'labouchere',
    name: 'Labouchère',
    title: 'Labouchère (Cancellation) Betting System – Simulate It With Paper Money',
    description: 'The Labouchère cancellation system bets the first plus the last number of a line. Learn how the line grows, why sessions go long, and test it free.',
    sections: [
      { h: 'How Labouchère works', p: ['Write a line of numbers that adds up to the profit you want, for example 1, 2, 3, 4 for a 10-unit target. Each bet is the first number plus the last number. If you win, cross both out. If you lose, write the amount you lost on the end of the line. When every number is crossed out, the target is reached.', 'A win removes two numbers and a loss adds one, so in theory you only need to win a little over a third of your bets to finish the line.'] },
      { h: 'Where it goes wrong', p: ['Losing runs make the line longer and the bets larger, because the numbers you add are the sizes of earlier losing bets. A line that started at 1, 2, 3, 4 can reach bets of 20 or 30 units after a bad stretch, while you are already well behind.', 'The system also has no natural stop. Many players start a new line or raise the numbers to win back faster, and that is how small, slow losses turn into one large one.'] },
      { h: 'What the simulator shows', p: ['Lines usually finish, so the win rate per line looks high. The rare lines that run away lose far more than the target they were chasing. Over many lines the average loss per unit wagered matches the house edge, as with every staking plan.'] },
      { h: 'How to test it', p: ['The rules engine does not keep a written line, so Labouchère cannot be run exactly. Its bets grow faster than D\'Alembert and slower than Martingale, so backtest both presets on Dice at 2× with the same seeds and a stop on loss equal to the bankroll you would risk. Look at the worst seed, not the average: that is where Labouchère lands too.'] },
    ],
    tryIn: ['dice', 'roulette', 'baccarat'],
    faq: [
      { q: 'Does Labouchère work?', a: 'It wins most lines, but the lines it loses cost more than many wins. The overall expected value stays negative.' },
      { q: 'What line should I start with?', a: 'Short lines with small numbers keep the bets smaller. A longer or bigger line reaches the target faster when it works, and grows faster when it does not.' },
    ],
  },
  {
    slug: 'oscars-grind',
    name: "Oscar's Grind",
    title: "Oscar's Grind Betting Strategy – A Slow Positive Progression, Simulated",
    description: "Oscar's Grind aims to win one unit per series by raising the bet only after a win. Learn the rules, its weak spot and how to backtest it free.",
    sections: [
      { h: "How Oscar's Grind works", p: ['Each series aims to win exactly one unit. Start with a one-unit bet on an even-money outcome. After a loss, bet the same amount again. After a win, raise the bet by one unit, unless that bet would take you past +1 for the series; then bet only what you need to reach +1. When the series is up one unit, start again at one unit.'] },
      { h: 'Why players like it', p: ['Bets only rise after wins, so you are betting with money the series has just won. Bet sizes stay small for a long time, and most series end with their one-unit profit.'] },
      { h: 'Its weak spot', p: ['A series that falls far behind can take hundreds of bets to recover, and during that time the bet size keeps creeping up after each win. One long, choppy series can cost more than dozens of completed ones earned.', 'The house edge applies to every bet in the series, so the longer a series runs the more it costs on average.'] },
      { h: 'How to test it', p: ["The rules engine has no series target yet, so build the core of it: in Strategy mode add \"every win: add 1 unit to the bet\" and leave losses unchanged, with a stop on profit. Backtest it on Dice or Baccarat and look at the deepest drawdown across seeds, then compare with the Paroli preset, which also raises after wins but resets after three."] },
    ],
    tryIn: ['dice', 'baccarat', 'roulette', 'flip'],
    faq: [
      { q: "Is Oscar's Grind safe?", a: 'It is one of the gentler systems, but no system is safe in the sense of beating the house edge. Long series still lose money on average.' },
      { q: "How is Oscar's Grind different from Paroli?", a: "Paroli doubles after a win and resets after three wins. Oscar's Grind adds one unit after a win and keeps going until the series is up one unit." },
    ],
  },
  {
    slug: '1-3-2-6',
    name: '1-3-2-6 system',
    title: '1-3-2-6 Betting System – Odds, Outcomes and a Free Simulator',
    description: 'The 1-3-2-6 system bets 1, 3, 2 and 6 units across four wins. See every possible outcome, the exact odds at 49.5%, and test it with paper money.',
    sections: [
      { h: 'How 1-3-2-6 works', p: ['Bet 1 unit on an even-money outcome. After a win, bet 3 units. After a second win, bet 2. After a third, bet 6. After four wins, or any loss, start again at 1 unit.'] },
      { h: 'Every outcome of a cycle', p: ['Lose the first bet: −1 unit. Win then lose: −2. Win twice then lose: +2. Win three times then lose: 0. Win all four: +12.', 'At a 49.5% win chance, four wins in a row happen about 6% of the time. Weighted by those odds, the average cycle wagers about 3.7 units and loses about 0.037 units: exactly 1% of the amount wagered, the house edge of the game.'] },
      { h: 'What it is good for', p: ['The most you can lose in a cycle is 2 units, so it is easy to budget for. It rewards short winning runs, which happen often, but it cannot turn a negative expected value into a positive one.'] },
      { h: 'How to test it', p: ['Build it in Strategy mode with four streak rules: first streak of 1 win, set the bet to 3 units; first streak of 2 wins, set it to 2 units; first streak of 3 wins, set it to 6 units; first streak of 4 wins, reset the bet. Add "every loss: reset bet". Then backtest it against flat betting at the same base bet and compare the total wagered and the final balance.'] },
    ],
    tryIn: ['dice', 'baccarat', 'roulette', 'flip'],
    faq: [
      { q: 'What is the best case with 1-3-2-6?', a: 'Four wins in a row pay 12 units for a 1-unit risk, which happens about 6% of cycles at a 49.5% win chance.' },
      { q: 'Can 1-3-2-6 beat the house edge?', a: 'No. Our calculation and the simulator both show an average loss of 1% of the amount wagered on a 1% edge game.' },
    ],
  },
  {
    slug: 'house-edge',
    name: 'House edge explained',
    title: 'House Edge Explained – Why Every Betting Strategy Loses on Average',
    description: 'What house edge and return to player (RTP) mean, how they are built into payouts, and why no staking plan changes them. With worked examples.',
    sections: [
      { h: 'What house edge means', p: ['House edge is the share of every bet the game keeps on average. A game with a 1% edge returns 99% of what is wagered over the long run; that 99% is its return to player, or RTP. The edge is not a fee taken on each bet. It is built into the payouts.'] },
      { h: 'How it is built into payouts', p: ['On a fair coin, a winning bet would pay 2×. Dice at a 49.5% win chance pays 2× instead, so the expected return is 0.495 × 2 = 0.99 per unit: a 1% edge. Crash works the same way: the chance of reaching any multiplier x is 0.99 ÷ x.', 'European roulette pays 2× on red, but 18 of its 37 pockets are red. The expected return is 18/37 × 2 ≈ 0.973, a 2.7% edge.'] },
      { h: 'Why staking plans cannot change it', p: ['Every bet carries the same edge, whatever its size and whatever happened before it. A strategy only decides how much to bet and when, so the expected loss is always the edge times the total amount wagered. Progressions like Martingale usually make that total larger.'] },
      { h: 'Edge versus luck over time', p: ['Over a short run, luck dominates. Betting 1 unit 10,000 times on a 2× dice bet, the expected loss is 100 units but the typical swing is also about 100 units, so roughly 1 player in 6 is still ahead. Over 1,000,000 bets the expected loss is 10,000 units and the swing only about 1,000, so practically nobody is ahead.', 'This is why short winning sessions prove nothing, and why the simulator lets you run a strategy over a million bets.'] },
    ],
    tryIn: ['dice', 'roulette', 'crash', 'blackjack'],
    faq: [
      { q: 'What is RTP?', a: 'Return to player: the share of wagers a game pays back over the long run. RTP and house edge add up to 100%.' },
      { q: 'Which game here has the lowest house edge?', a: 'Blackjack played with basic strategy is around half a percent. Most originals, such as dice, limbo and crash, have 1%.' },
    ],
  },
  {
    slug: 'gamblers-fallacy',
    name: "Gambler's fallacy",
    title: "The Gambler's Fallacy – Why a Win Is Never \"Due\"",
    description: "The gambler's fallacy is the belief that past results change the next one. See why streaks don't make a win due, with real numbers and a free simulator.",
    sections: [
      { h: 'What the fallacy is', p: ['The belief that after a run of losses a win becomes more likely, or after a run of reds a black is "due". Each round of a fair game is independent: the dice, the wheel and the seed have no memory.'] },
      { h: 'The numbers', p: ['At a 49.5% win chance, five losses in a row happen about 3.3% of the time. That sounds rare, so the sixth bet feels like a sure thing. It is not: the chance of winning the sixth bet is still exactly 49.5%.', 'Streaks are also far more common than intuition says. Over 1,000 bets at that win chance, the chance of seeing at least one run of ten losses is about 41%.'] },
      { h: 'Why it matters for strategies', p: ['Martingale, Fibonacci, Labouchère and most other progressions raise the bet after losses. That only makes sense if a win is due, so they all lean on the fallacy. They feel safe because streaks long enough to break them are rare per bet, but they are common over a long session.'] },
      { h: 'See it for yourself', p: ['Play a few hundred rounds of Dice in auto mode and look at the bet log: long runs of losses and wins appear all the time. Then verify any round in the Fairness tab to see that each result comes only from its seeds and nonce.'] },
    ],
    tryIn: ['dice', 'roulette', 'flip', 'baccarat'],
    faq: [
      { q: 'Does a long losing streak make a win more likely?', a: 'No. In a provably fair game each round is decided by its own seed and nonce and is independent of every earlier round.' },
      { q: 'What is the hot-hand fallacy?', a: 'The mirror image: believing a winning streak will continue. It is just as wrong for independent rounds.' },
    ],
  },
  {
    slug: 'bankroll-risk-of-ruin',
    name: 'Bankroll and risk of ruin',
    title: 'Bankroll Management and Risk of Ruin – Simulate How Long Money Lasts',
    description: 'How bankroll size, bet size and house edge decide the chance of going broke. Worked numbers on risk of ruin, with a free paper-money simulator.',
    sections: [
      { h: 'What risk of ruin means', p: ['Risk of ruin is the chance of losing the whole bankroll before reaching a goal. It depends on three things: the house edge, the size of each bet compared with the bankroll, and how far you want to go.'] },
      { h: 'A worked example', p: ['Flat-bet 1 unit on a 2× dice bet at a 49.5% win chance, trying to double a bankroll. With 50 units, the chance of doubling before going broke is about 27%. With 100 units it falls to about 12%, and with 500 units to almost zero.', 'More money does not help you win here: the longer you play a negative-edge game, the more surely the edge shows up. What a bigger bankroll buys is time.'] },
      { h: 'Progressions and ruin', p: ['Martingale needs 1,023 units to survive ten losses in a row (1 + 2 + 4 + … + 512). At a 49.5% win chance that streak happens about once in 930 tries, and each completed cycle wins only 1 unit. The bankroll survives most days and then loses about a thousand units in one streak.'] },
      { h: 'Practical bankroll rules', p: ['Decide the most you can afford to lose before you start, keep each bet small relative to it, and set a stop-loss and a time limit. For a simulator these are exercises; with real money they are the only controls that work.', 'Run your plan in the Backtest lab with "run to bust" switched on to see how many bets it typically survives.'] },
    ],
    tryIn: ['dice', 'crash', 'limbo', 'mines'],
    faq: [
      { q: 'How big should my bankroll be?', a: 'For a negative-edge game no bankroll guarantees a profit. A bigger one only lowers the chance of going broke quickly. Bet sizes of 1–2% of the bankroll keep swings manageable.' },
      { q: 'Does a stop-loss reduce risk of ruin?', a: 'It caps how much one session can lose, which protects the rest of the bankroll. It does not change the expected loss per bet.' },
    ],
  },
  {
    slug: 'kelly-criterion',
    name: 'Kelly criterion',
    title: 'Kelly Criterion for Betting – Optimal Bet Size and Why It Says Zero Here',
    description: 'The Kelly criterion sets the bet size that grows a bankroll fastest when you have an edge. See the formula, worked examples and what it says about casino games.',
    sections: [
      { h: 'The formula', p: ['For a bet that pays b to 1 with win probability p and loss probability q = 1 − p, the Kelly fraction of the bankroll to bet is f = (b·p − q) ÷ b. It maximises the long-run growth rate of the bankroll when the edge is real and known.'] },
      { h: 'Worked examples', p: ['If you had a 55% chance on an even-money bet (b = 1), Kelly says bet (0.55 − 0.45) ÷ 1 = 10% of the bankroll each round. Many professionals bet half of that ("half Kelly") to cut the swings.', 'For a 2× dice bet at 49.5%, Kelly gives (0.495 − 0.505) ÷ 1 = −1%. A negative answer means the best bet size is zero: no amount of betting grows the bankroll in the long run.'] },
      { h: 'What this tells you', p: ['Kelly is the clearest way to see that bet sizing cannot create an edge. It only makes the most of one that already exists. Every casino game here has a negative edge, so its Kelly answer is always "don\'t bet".'] },
      { h: 'Try it with paper money', p: ['Run two flat-bet backtests on Dice at 2×: one at 1% of the starting balance and one at 10%. The 10% run swings and busts far more often, and neither one grows, which is exactly what a negative Kelly fraction predicts.'] },
    ],
    tryIn: ['dice', 'limbo', 'crash'],
    faq: [
      { q: 'Can the Kelly criterion beat the house?', a: 'No. Kelly needs a positive edge to recommend any bet. With a house edge it recommends betting nothing.' },
      { q: 'Why do people use fractional Kelly?', a: 'Full Kelly has very large swings, and an overestimated edge makes it bet too much. Half or quarter Kelly gives up a little growth for much smaller drawdowns.' },
    ],
  },
  {
    slug: 'provably-fair',
    name: 'Provably fair explained',
    title: 'Provably Fair Explained – How to Verify Every Round Yourself',
    description: 'How provably fair games use a server seed, client seed and nonce so anyone can check results were not changed. Step by step, with a free verifier.',
    sections: [
      { h: 'The idea', p: ['A provably fair game commits to its randomness before you bet. The server picks a secret server seed and shows you its SHA-256 hash in advance. You set a client seed. Each bet adds a counter called the nonce. Because the hash was published first, the server cannot change the seed later without the hash no longer matching.'] },
      { h: 'How a result is made', p: ['For each round the game computes HMAC-SHA256 with the server seed as the key and "client seed:nonce" as the message. The output bytes are turned into numbers between 0 and 1, and the game maps those numbers to a result: a dice roll, a crash point, the tiles of a mines board or the order of a deck.', 'The same three inputs always give the same result, on any computer.'] },
      { h: 'How to verify a bet', p: ['Rotate your seed pair to reveal the old server seed. Check that its SHA-256 hash matches the hash you were shown before. Then enter the server seed, client seed and nonce into a verifier and confirm the result matches your bet log.', 'In PaperBet, open the Fairness tab to see the seed hash, change your client seed, rotate seeds and recompute any past round.'] },
      { h: 'What it does not prove', p: ['Provably fair shows that results were not changed after you bet. It says nothing about the payouts: a game can be perfectly fair in this sense and still have a house edge, which is set by the payout table.'] },
    ],
    tryIn: ['dice', 'crash', 'mines', 'plinko'],
    faq: [
      { q: 'Why does the client seed matter?', a: 'It is your input to the result. Since the server committed to its seed before knowing yours, it cannot pick a server seed that produces bad results for your choice.' },
      { q: 'Can I check results in PaperBet?', a: 'Yes. The Fairness tab shows the current seed hash, lets you change the client seed and rotate seeds, and recomputes any past round.' },
    ],
  },
];
