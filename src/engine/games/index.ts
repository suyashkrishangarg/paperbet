import type { GameId } from '../types';

export interface GameMeta {
  id: GameId;
  name: string;
  category: 'originals' | 'cards' | 'arcade';
  rtpLabel: string;
  tagline: string;
}

export const ALL_GAMES: GameMeta[] = [
  { id: 'dice', name: 'Dice', category: 'originals', rtpLabel: '99% RTP', tagline: 'Roll Over / Under 0.00–100.00 with Strategy & Batch Lab' },
  { id: 'limbo', name: 'Limbo', category: 'originals', rtpLabel: '99% RTP', tagline: 'Target multipliers up to 1,000,000×' },
  { id: 'mines', name: 'Mines', category: 'originals', rtpLabel: '99% RTP', tagline: '5×5 hidden gem grid with custom mines' },
  { id: 'plinko', name: 'Plinko', category: 'originals', rtpLabel: '99% RTP', tagline: '8–16 row pegboard with Low/Med/High risk' },
  { id: 'crash', name: 'Crash', category: 'originals', rtpLabel: '99% RTP', tagline: 'Hash-chain rocket curve with live Cashout' },
  { id: 'keno', name: 'Keno', category: 'originals', rtpLabel: '99% RTP', tagline: '40-tile board, up to 10 picks & 4 risk levels' },
  { id: 'wheel', name: 'Wheel', category: 'originals', rtpLabel: '99% RTP', tagline: '10–50 segment prize wheel' },
  { id: 'hilo', name: 'Hilo', category: 'cards', rtpLabel: '99% RTP', tagline: 'Predict Higher, Lower, Same, or Skip' },
  { id: 'diamonds', name: 'Diamonds', category: 'arcade', rtpLabel: '99% RTP', tagline: '5-gem hand multiplier up to 50×' },
  { id: 'dragonTower', name: 'Dragon Tower', category: 'arcade', rtpLabel: '98% RTP', tagline: 'Climb 9 tower levels across 5 difficulties' },
  { id: 'slide', name: 'Slide', category: 'originals', rtpLabel: '99% RTP', tagline: 'Horizontal sliding multiplier reel' },
  { id: 'roulette', name: 'Roulette', category: 'cards', rtpLabel: '97.3% RTP', tagline: 'European 37-pocket felt & multi-chip bets' },
  { id: 'blackjack', name: 'Blackjack', category: 'cards', rtpLabel: '99.5% RTP', tagline: '3:2 Blackjack with Hit, Stand, Double, Split' },
  { id: 'baccarat', name: 'Baccarat', category: 'cards', rtpLabel: '98.9% RTP', tagline: 'Player, Banker & Tie with 3rd-card rules' },
  { id: 'videoPoker', name: 'Video Poker', category: 'cards', rtpLabel: '99.5% RTP', tagline: 'Jacks or Better with Hold & Redraw' },
  { id: 'flip', name: 'Flip', category: 'arcade', rtpLabel: '98% RTP', tagline: 'Multi-streak Heads/Tails multiplier ladder' },
  { id: 'pump', name: 'Pump', category: 'arcade', rtpLabel: '98% RTP', tagline: 'Inflate & cash out before the balloon pops' },
  { id: 'cases', name: 'Cases', category: 'arcade', rtpLabel: '98% RTP', tagline: 'Mystery case spinner across 4 risk tiers' },
];
