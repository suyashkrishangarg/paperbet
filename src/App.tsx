import { lazy, Suspense, useEffect, useState } from 'react';
const BaccaratGame = lazy(() => import('./components/games/BaccaratGame').then((m) => ({ default: m.BaccaratGame })));
const BlackjackGame = lazy(() => import('./components/games/BlackjackGame').then((m) => ({ default: m.BlackjackGame })));
const CasesGame = lazy(() => import('./components/games/CasesGame').then((m) => ({ default: m.CasesGame })));
const CrashGame = lazy(() => import('./components/games/CrashGame').then((m) => ({ default: m.CrashGame })));
const DiamondsGame = lazy(() => import('./components/games/DiamondsGame').then((m) => ({ default: m.DiamondsGame })));
import { DiceGame } from './components/games/DiceGame';
const DragonTowerGame = lazy(() => import('./components/games/DragonTowerGame').then((m) => ({ default: m.DragonTowerGame })));
const FlipGame = lazy(() => import('./components/games/FlipGame').then((m) => ({ default: m.FlipGame })));
const HiloGame = lazy(() => import('./components/games/HiloGame').then((m) => ({ default: m.HiloGame })));
const KenoGame = lazy(() => import('./components/games/KenoGame').then((m) => ({ default: m.KenoGame })));
const LimboGame = lazy(() => import('./components/games/LimboGame').then((m) => ({ default: m.LimboGame })));
const MinesGame = lazy(() => import('./components/games/MinesGame').then((m) => ({ default: m.MinesGame })));
const PlinkoGame = lazy(() => import('./components/games/PlinkoGame').then((m) => ({ default: m.PlinkoGame })));
const PumpGame = lazy(() => import('./components/games/PumpGame').then((m) => ({ default: m.PumpGame })));
const RouletteGame = lazy(() => import('./components/games/RouletteGame').then((m) => ({ default: m.RouletteGame })));
const SlideGame = lazy(() => import('./components/games/SlideGame').then((m) => ({ default: m.SlideGame })));
const VideoPokerGame = lazy(() => import('./components/games/VideoPokerGame').then((m) => ({ default: m.VideoPokerGame })));
const WheelGame = lazy(() => import('./components/games/WheelGame').then((m) => ({ default: m.WheelGame })));
import { BetLogTable } from './components/layout/BetLogTable';
import { GameSidebar } from './components/layout/GameSidebar';
import { LiveStatsPanel } from './components/layout/LiveStatsPanel';
import { Topbar } from './components/layout/Topbar';
import { HomeLobby } from './components/home/HomeLobby';
import { GameGuide } from './components/seo/GameGuide';
import { AdSlot, MobileAnchorAd } from './ads/AdSlot';
import { PaywallModal } from './components/premium/PaywallModal';
import { AccountModal } from './components/modals/AccountModal';
import { BacktestModal } from './components/modals/BacktestModal';
import { FairnessModal } from './components/modals/FairnessModal';
import { GameInfoModal } from './components/modals/GameInfoModal';
import { RiskCalcModal } from './components/modals/RiskCalcModal';
import { StrategyModal } from './components/modals/StrategyModal';
import { StrategyShareModal } from './components/strategy/StrategyShareModal';
import { useStrategyShare } from './components/strategy/shareStore';
import { usePremium } from './premium/usePremium';
import { WalletModal } from './components/modals/WalletModal';
import { useSimulatorStore } from './store/useSimulatorStore';

export default function App() {
  const activeView = useSimulatorStore((s) => s.activeView);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const theatreMode = useSimulatorStore((s) => s.settings.theatreMode);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [betsPerSec, setBetsPerSec] = useState<number | null>(null);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const st = useSimulatorStore.getState();
        if (st.walletModalOpen) st.openWalletModal(false);
        if (st.fairnessModalOpen) st.closeFairnessModal();
        if (st.strategyModalOpen) st.closeStrategyModal();
        if (st.backtestModalOpen) st.openBacktestModal(false);
        if (st.riskCalcModalOpen) st.openRiskCalcModal(false);
        if (st.gameInfoModalOpen) st.openGameInfoModal(false);
        if (st.accountModalOpen) st.openAccountModal(false);
        useStrategyShare.getState().close();
        usePremium.getState().closePaywall();
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, []);

  // Back from a full-page Cashfree checkout (in-app browsers): finish the purchase.
  useEffect(() => {
    if (!window.location.search.includes('cf_order=')) return;
    import('./premium/checkout').then(async ({ finishCashfreeReturn }) => {
      const token = await finishCashfreeReturn();
      if (token && (await usePremium.getState().setPass(token))) usePremium.getState().openPaywall('Payment received. Pro is active.');
    });
  }, []);

  const renderGame = () => {
    switch (activeGame) {
      case 'dice':
        return <DiceGame onBpsChange={setBetsPerSec} />;
      case 'limbo':
        return <LimboGame />;
      case 'mines':
        return <MinesGame />;
      case 'plinko':
        return <PlinkoGame />;
      case 'crash':
        return <CrashGame />;
      case 'keno':
        return <KenoGame />;
      case 'wheel':
        return <WheelGame />;
      case 'hilo':
        return <HiloGame />;
      case 'diamonds':
        return <DiamondsGame />;
      case 'dragonTower':
        return <DragonTowerGame />;
      case 'slide':
        return <SlideGame />;
      case 'roulette':
        return <RouletteGame />;
      case 'blackjack':
        return <BlackjackGame />;
      case 'baccarat':
        return <BaccaratGame />;
      case 'videoPoker':
        return <VideoPokerGame />;
      case 'flip':
        return <FlipGame />;
      case 'pump':
        return <PumpGame />;
      case 'cases':
        return <CasesGame />;
    }
  };

  return (
    <div className="app-layout">
      <GameSidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />

      <main className="main-area">
        <div className={`container ${theatreMode ? 'theatre' : ''}`}>
          <Topbar onOpenMobileMenu={() => setMobileMenuOpen((o) => !o)} />
          {activeView === 'home' ? (
            <HomeLobby />
          ) : (
            <>
              <Suspense fallback={<div className="game-loading">Loading game…</div>}>{renderGame()}</Suspense>
              <AdSlot key={`below-${activeGame}`} placement="game-below" />
              <LiveStatsPanel betsPerSec={betsPerSec} />
              <BetLogTable />
              <GameGuide gameId={activeGame} />
            </>
          )}
        </div>
      </main>

      <MobileAnchorAd />
      <WalletModal />
      <FairnessModal />
      <StrategyModal />
      <StrategyShareModal />
      <BacktestModal />
      <RiskCalcModal />
      <GameInfoModal />
      <AccountModal />
      <PaywallModal />
    </div>
  );
}
