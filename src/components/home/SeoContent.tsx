import React from 'react';
import { BRAND } from '../../brand';

/**
 * Crawlable, human-readable copy for search engines and new visitors.
 * Keep the FAQ text in sync with the FAQPage JSON-LD in index.html.
 */
export const FAQ: { q: string; a: string }[] = [
  {
    q: `Is ${BRAND.name} real-money gambling?`,
    a: `No. ${BRAND.name} is a free betting simulator. Every balance is paper money that cannot be bought, won or withdrawn. It is built for learning how betting strategies behave, not for gambling.`,
  },
  {
    q: 'How do I test a betting strategy?',
    a: 'Open Dice, switch to Strategy mode and pick a preset such as Martingale or Paroli, or build your own rules. Then open the Backtest Lab to run it across up to 100 seeds and a million bets and see the bust rate, drawdown and ROI.',
  },
  {
    q: 'Is the maths the same as real crypto casino originals?',
    a: 'Results use the standard provably fair method (HMAC-SHA256 of server seed, client seed and nonce) used by popular crypto casinos such as Stake, so you can paste in revealed seeds and check outcomes yourself.',
  },
  {
    q: 'Can any betting strategy beat the house edge?',
    a: 'No. Every game here has a house edge between 0.5% and 3%, and no bet-sizing system changes the expected value. Simulating a strategy over millions of bets is the fastest way to see where it goes bust.',
  },
  {
    q: 'Which games can I simulate?',
    a: 'Dice, Limbo, Mines, Plinko, Crash, Keno, Wheel, Slide, Hilo, Blackjack, Roulette, Baccarat, Video Poker, Diamonds, Dragon Tower, Flip, Pump and Cases.',
  },
];

export const SeoContent: React.FC = () => (
  <section className="seo-section" aria-labelledby="seo-h2">
    <div className="seo-grid">
      <div>
        <h2 id="seo-h2">A free betting strategy simulator</h2>
        <p>
          {BRAND.name} is a paper-money gambling simulator for people who want to test betting strategies before risking
          anything. Try Martingale, reverse Martingale (Paroli) or your own custom dice strategy built from win/loss rules, then backtest it over thousands of seeds to see its real risk of ruin.
        </p>
        <p>
          Every game uses the same provably fair random number generation as popular crypto casino originals, so you can
          verify seeds, replay bets and practise a strategy for Stake-style dice, limbo, crash and mines with zero
          deposit.
        </p>
      </div>
      <div className="seo-features">
        <div><b>Strategy simulator</b><span>Condition-based auto betting, stop-loss, take-profit and auto-vault.</span></div>
        <div><b>Backtest lab</b><span>Run many seeds in parallel with CSV export; Pro goes up to 100 seeds and 1,000,000 bets.</span></div>
        <div><b>Risk calculator</b><span>Loss-streak odds and how many losses your bankroll survives.</span></div>
        <div><b>Seed verifier</b><span>Check any server seed, client seed and nonce by hand.</span></div>
      </div>
    </div>

    <h2 className="seo-faq-title">Frequently asked questions</h2>
    <div className="seo-faq">
      {FAQ.map((f) => (
        <details key={f.q}>
          <summary>{f.q}</summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>

    <p className="seo-disclaimer">
      {BRAND.name} is an educational simulator. It does not accept or pay out real money and is not affiliated with any
      casino. If gambling is causing you problems, please seek help (in India, Tele-MANAS on 14416).
    </p>
    <p className="seo-disclaimer">
      <a href="/strategies">Betting strategy guides</a> · <a href="/strategies/martingale">Martingale simulator</a> · <a href="/docs/strategy-json">Strategy JSON &amp; AI import</a> · <a href="/about">About</a> · <a href="/pricing">Pricing</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/refunds">Refunds</a> · <a href="/shipping">Delivery</a> · <a href="/contact">Contact</a>
    </p>
  </section>
);
