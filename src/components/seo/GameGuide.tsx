import React from 'react';
import { AdSlot } from '../../ads/AdSlot';
import { GAME_GUIDES, STRATEGY_ARTICLES } from '../../content/guides';
import { ALL_GAMES } from '../../engine/games';
import type { GameId } from '../../engine/types';

/** Crawlable guide under each game: how to play, odds, strategies to test, FAQ. */
export const GameGuide: React.FC<{ gameId: GameId }> = ({ gameId }) => {
  const g = GAME_GUIDES[gameId];
  const meta = ALL_GAMES.find((m) => m.id === gameId);
  if (!g || !meta) return null;
  const related = STRATEGY_ARTICLES.filter((a) => a.tryIn.includes(gameId));
  return (
    <section className="game-guide" aria-labelledby="guide-h">
      <div className="gg-with-ad">
      <div>
      <h2 id="guide-h">{meta.name} simulator: how it works and which strategies to test</h2>
      <p className="gg-lead">{g.intro}</p>
      <div className="gg-grid">
        <div>
          <h3>How to play {meta.name}</h3>
          <ul>{g.how.map((x) => <li key={x}>{x}</li>)}</ul>
          <h3>Odds and house edge</h3>
          <p>{g.odds}</p>
        </div>
        <div>
          <h3>{meta.name} strategies to test</h3>
          <ul>{g.strategies.map((x) => <li key={x}>{x}</li>)}</ul>
          {related.length > 0 && (
            <p className="gg-links">
              Strategy guides:{' '}
              {related.map((a, i) => (
                <React.Fragment key={a.slug}>{i > 0 && ' · '}<a href={`/strategies/${a.slug}`}>{a.name}</a></React.Fragment>
              ))}
            </p>
          )}
        </div>
      </div>
      </div>
      <AdSlot key={`side-${gameId}`} placement="guide-side" />
      </div>
      <h3>{meta.name} FAQ</h3>
      <div className="gg-faq">
        {g.faq.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
      <AdSlot key={`bottom-${gameId}`} placement="guide-bottom" />
      <p className="gg-note">PaperBet uses paper money only. Nothing can be bought, won or withdrawn, and no strategy beats the house edge.</p>
    </section>
  );
};
