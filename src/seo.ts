import { BRAND } from './brand';
import { ALL_GAMES, type GameMeta } from './engine/games';
import type { GameId } from './engine/types';

/** URL slug for a game id: dragonTower -> dragon-tower */
export const slugOf = (id: GameId): string => id.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

export const gameFromSlug = (slug: string): GameMeta | undefined =>
  ALL_GAMES.find((g) => slugOf(g.id) === slug.toLowerCase());

export const HOME_TITLE = `${BRAND.name} – Free Betting Strategy Simulator & Backtester (Paper Money)`;
export const HOME_DESCRIPTION = BRAND.description;

export const gameTitle = (g: GameMeta) =>
  `${g.name} Simulator – Test ${g.name} Betting Strategies Free | ${BRAND.name}`;

export const gameDescription = (g: GameMeta) =>
  `Play ${g.name} with paper money and test ${g.name.toLowerCase()} betting strategies risk-free. ` +
  `${g.tagline}. Provably fair, ${g.rtpLabel}, no deposit, no real money.`;

/** True for a normal left click (no new-tab modifiers), so links can open in-app but still work as links. */
export const plainClick = (e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
