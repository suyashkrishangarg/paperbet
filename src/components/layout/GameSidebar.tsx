import { plainClick, slugOf } from '../../seo';
import {
  Activity,
  Bomb,
  BookOpen,
  Box,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Coins,
  Crown,
  Dices,
  FileCode,
  Flame,
  Gem,
  Grid,
  Heart,
  Home,
  Layers,
  PanelLeftClose,
  Play,
  Rocket,
  Shield,
  SlidersHorizontal,
  Spade,
  TrendingUp,
  User,
  Wind,
} from 'lucide-react';
import React, { useState } from 'react';
import { LogoMark, Wordmark } from '../brand/Logo';
import { ALL_GAMES } from '../../engine/games';
import type { GameId } from '../../engine/types';
import { useAuthStore } from '../../store/useAuthStore';
import { useSimulatorStore } from '../../store/useSimulatorStore';

const GAME_ICONS: Record<GameId, React.ReactNode> = {
  dice: <Dices size={16} />,
  limbo: <Rocket size={16} />,
  mines: <Bomb size={16} />,
  plinko: <CircleDot size={16} />,
  crash: <TrendingUp size={16} />,
  keno: <Grid size={16} />,
  wheel: <SlidersHorizontal size={16} />,
  hilo: <Layers size={16} />,
  diamonds: <Gem size={16} />,
  dragonTower: <Flame size={16} />,
  slide: <Play size={16} />,
  roulette: <CircleDot size={16} />,
  blackjack: <Spade size={16} />,
  baccarat: <Crown size={16} />,
  videoPoker: <Heart size={16} />,
  flip: <Coins size={16} />,
  pump: <Wind size={16} />,
  cases: <Box size={16} />,
};

interface GameSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const GameSidebar: React.FC<GameSidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const activeView = useSimulatorStore((s) => s.activeView);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const goHome = useSimulatorStore((s) => s.goHome);
  const launchGame = useSimulatorStore((s) => s.launchGame);
  const openBacktestModal = useSimulatorStore((s) => s.openBacktestModal);
  const openAccountModal = useSimulatorStore((s) => s.openAccountModal);
  const openRiskCalcModal = useSimulatorStore((s) => s.openRiskCalcModal);
  const currentUser = useAuthStore((s) => s.currentUser);

  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');

  const filtered = ALL_GAMES.filter((g) =>
    g.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const groups: { key: 'originals' | 'cards' | 'arcade'; label: string }[] = [
    { key: 'originals', label: 'Originals' },
    { key: 'cards', label: 'Cards & table' },
    { key: 'arcade', label: 'Arcade & instant' },
  ];

  return (
    <aside className={`nav-rail ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="nav-rail-head">
        <a
          href="/"
          className="nav-brand"
          aria-label="PaperBet home"
          style={{ background: 'none', border: 'none', cursor: 'pointer' }}
          onClick={(e) => {
            if (!plainClick(e)) return;
            e.preventDefault();
            goHome();
            onCloseMobile();
          }}
        >
          <LogoMark size={26} />
          <span><Wordmark /></span>
        </a>
        <button
          type="button"
          className="ls-icon-btn"
          onClick={() => (mobileOpen ? onCloseMobile() : setCollapsed((c) => !c))}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {mobileOpen ? <PanelLeftClose size={14} /> : collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      <div className="nav-search-wrap">
        <input
          type="text"
          className="nav-search"
          placeholder="Search 18 games"
          aria-label="Search games"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="nav-scroll">
        <button
          type="button"
          className={`nav-item ${activeView === 'home' ? 'active' : ''}`}
          onClick={() => {
            goHome();
            onCloseMobile();
          }}
        >
          <span className="nav-item-left">
            <Home size={16} />
            <span className="nav-item-label">Lobby</span>
          </span>
        </button>

        <button
          type="button"
          className="nav-item"
          onClick={() => {
            openBacktestModal(true);
            onCloseMobile();
          }}
        >
          <span className="nav-item-left">
            <Activity size={16} />
            <span className="nav-item-label">Backtest lab</span>
          </span>
        </button>
        <button
          type="button"
          className="nav-item"
          onClick={() => {
            openRiskCalcModal(true);
            onCloseMobile();
          }}
        >
          <span className="nav-item-left">
            <Shield size={16} />
            <span className="nav-item-label">Risk calculator</span>
          </span>
        </button>

        <button
          type="button"
          className="nav-item"
          onClick={() => {
            openAccountModal(true);
            onCloseMobile();
          }}
        >
          <span className="nav-item-left">
            <User size={16} style={{ color: currentUser ? 'var(--green)' : undefined }} />
            <span className="nav-item-label">{currentUser ? currentUser.username : 'Sign in'}</span>
          </span>
        </button>

        {groups.map((grp) => {
          const items = filtered.filter((g) => g.category === grp.key);
          if (!items.length) return null;
          return (
            <React.Fragment key={grp.key}>
              <div className="nav-group-label">{grp.label}</div>
              {items.map((g) => (
                <a
                  key={g.id}
                  href={`/${slugOf(g.id)}`}
                  className={`nav-item ${activeView === 'game' && activeGame === g.id ? 'active' : ''}`}
                  title={`${g.name} simulator`}
                  aria-current={activeView === 'game' && activeGame === g.id ? 'page' : undefined}
                  onClick={(e) => {
                    if (!plainClick(e)) return;
                    e.preventDefault();
                    launchGame(g.id);
                    onCloseMobile();
                  }}
                >
                  <span className="nav-item-left">
                    {GAME_ICONS[g.id]}
                    <span className="nav-item-label">{g.name}</span>
                  </span>
                  <span className="nav-rtp">{g.rtpLabel.replace(' RTP', '')}</span>
                </a>
              ))}
            </React.Fragment>
          );
        })}

        <div className="nav-group-label">Learn</div>
        <a className="nav-item" href="/strategies" title="Betting strategy guides">
          <span className="nav-item-left">
            <BookOpen size={16} />
            <span className="nav-item-label">Strategy guides</span>
          </span>
        </a>
        <a className="nav-item" href="/docs/strategy-json" title="Strategy JSON format and AI import docs">
          <span className="nav-item-left">
            <FileCode size={16} />
            <span className="nav-item-label">Strategy JSON &amp; AI docs</span>
          </span>
        </a>

        <nav className="nav-legal" aria-label="Site">
          <a href="/about">About</a>
          <a href="/pricing">Pricing</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href="/refunds">Refunds</a>
          <a href="/shipping">Delivery</a>
          <a href="/contact">Contact</a>
        </nav>
      </div>
    </aside>
  );
};
