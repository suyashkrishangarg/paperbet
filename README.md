# PaperBet

**Free betting strategy simulator with paper money.** Play 18 provably fair casino-style games, automate strategies like Martingale and Paroli, and backtest them over millions of bets, with no real money involved.

### ▶ [Try the simulator at paperbet.games](https://paperbet.games)

Free, no sign-up and no download: it runs in your browser and you start with a paper balance.

> **Paper money only.** PaperBet does not take wagers. Balances cannot be bought, won or withdrawn, and the site is not affiliated with any casino. No betting strategy beats the house edge; this tool exists to show why. 18+.

[![PaperBet](public/og.png)](https://paperbet.games)

## Try it

| Want to… | Open |
|---|---|
| Browse all 18 games | [paperbet.games](https://paperbet.games) |
| Run a dice strategy (switch to the **Strategy** tab) | [paperbet.games/dice](https://paperbet.games/dice) |
| Test a crash auto-cashout | [paperbet.games/crash](https://paperbet.games/crash) |
| Try Mines or Plinko | [/mines](https://paperbet.games/mines) · [/plinko](https://paperbet.games/plinko) |
| See whether Martingale actually works | [paperbet.games/strategies/martingale](https://paperbet.games/strategies/martingale) |
| Read every strategy guide | [paperbet.games/strategies](https://paperbet.games/strategies) |

**Quick test:**
1. Open [Dice](https://paperbet.games/dice) and pick the **Strategy** tab.
2. Pick **Classic Martingale** from the strategy list and press start to watch it run live.
3. Open the **Backtest Lab** from the top bar to run the same strategy across many seeds and see how often it busts.

## What it does

- **18 games:** Dice, Limbo, Mines, Plinko, Crash, Keno, Wheel, Slide, Hilo, Blackjack, Roulette, Baccarat, Video Poker, Diamonds, Dragon Tower, Flip, Pump and Cases.
- **Three ways to play each game:**
  - **Manual** play.
  - **Auto**: on-win/on-loss bet changes, stop on profit or loss.
  - **Strategy**: a rule builder with streak conditions, bet sizing, win-chance and multiplier changes, side switching and game-setting changes.
- **Backtest lab:** runs a strategy over up to 100 seed pairs in parallel Web Workers, from 1,000 bets up to 1,000,000 or until bust. It reports survival, profit, drawdown and streaks, with CSV export.
- **Provably fair:**
  - Every outcome comes from HMAC-SHA256 of a server seed, client seed and nonce, the scheme used by popular crypto casino originals.
  - The seed verifier lets you check any result by hand.
  - Tests compare the engine against an independent reference implementation built on Node's crypto.
- **Strategy JSON + AI import:** strategies are plain JSON with [public docs](https://paperbet.games/docs/strategy-json), a [JSON Schema](https://paperbet.games/strategy.schema.json) and [llms.txt](https://paperbet.games/llms.txt). Ask ChatGPT or Claude to convert a strategy from a video, then open `paperbet.games/<game>#strategy=<URL-encoded JSON>` to import and backtest it.
- **Static site:** the whole simulator runs in the browser; the only server code is the optional payment API.

## Tech

React 19, TypeScript, Vite, Zustand, Vitest. Hosted on Cloudflare Pages; the optional payment API runs as Cloudflare Pages Functions.

## Run it locally

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit, paytable RTP and provably-fair reference tests
npm run build      # type-check, build, and pre-render one HTML page per route into dist/
npm run preview    # serve the production build
```

Node 22 or newer (see `.node-version`).

## Project layout

```
src/
  engine/            pure game logic, no UI
    provablyFair.ts  SHA-256, HMAC-SHA256, byte generator, Fisher–Yates selection
    games/           one module per game (results, paytables)
    adapters.ts      common interface so every game runs in the same auto/strategy runner
    strategies.ts    strategy rule engine and presets
    runners/         simulation runner and Web Workers (auto play, backtests)
  components/        React UI (games, shared panel/board, modals, layout)
  content/guides.ts  SEO content: game guides and strategy articles
  ads/               ad slots (AdSense or any HTML ad network, via env vars)
  premium/           Pro features: rewarded ads and pass verification
server/pass.ts       payment API logic (Razorpay), tested in server/pass.test.ts
functions/           Cloudflare Pages Functions entry points
scripts/prerender.mjs  writes per-route HTML, sitemap, ads.txt and static guide pages
docs/LAUNCH.md       deploy, ads, SEO and marketing guide
```

## Configuration

All settings are environment variables; see [`.env.example`](.env.example). With none set, the site runs with no ads and no payments. The main ones:

| Variable | Purpose |
|---|---|
| `SITE_URL` | Live domain; enables canonical tags, absolute share images and `sitemap.xml` |
| `VITE_AD_PROVIDER` (`aads`, `adsense`, `html`, or several like `adsense,aads`), `VITE_AADS_UNIT`, `VITE_ADSENSE_CLIENT`, `VITE_AD_SLOT_*` | Display ads |
| `VITE_GAM_REWARDED_UNIT` | Rewarded ads (Google Ad Manager) |
| `VITE_PASS_PUBLIC_KEY` + server secrets | Paid Pro pass (Razorpay) |

## Deploying

See [docs/LAUNCH.md](docs/LAUNCH.md). In short, connect the repo to Cloudflare Pages with build command `npm run build`, output directory `dist`, and `SITE_URL` set.

## Responsible gambling

If gambling is causing problems for you or someone you know, please seek help. In India you can contact the Tele-MANAS helpline on **14416**.
