import React from 'react';
import type { PlayingCard as Card } from '../../engine/games/cards';

export const PlayingCardView: React.FC<{ card: Card | null; delay?: number; dim?: boolean; held?: boolean; onClick?: () => void }> = ({ card, delay = 0, dim, held, onClick }) =>
  card ? (
    <div
      className={`playing-card deal ${card.isRed ? 'red' : 'black'} ${dim ? 'dim' : ''} ${held ? 'held' : ''} ${onClick ? 'clickable' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
      onClick={onClick}
    >
      <div className="card-corner"><span>{card.rank}</span><span>{card.suitSymbol}</span></div>
      <div className="card-center">{card.suitSymbol}</div>
      {held && <div className="card-held">HELD</div>}
    </div>
  ) : (
    <div className="playing-card back" />
  );
