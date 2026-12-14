import { plainClick, slugOf } from '../../seo';
import { AdSlot } from '../../ads/AdSlot';
import {
  Activity,
  BookOpen,
  FileCode,
  Sparkles,
  Upload,
  ArrowRight,
  Clock,
  Crown,
  Gift,
  Play,
  Plus,
  ShieldCheck,
  Star,
  UserCheck,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { getCurrencyMeta } from '../../engine/currencies';
import { ALL_GAMES } from '../../engine/games';
import { formatCompactINR, formatINR, round8 } from '../../engine/math';
import { getVipProgress } from '../../engine/vip';
import { useAuthStore } from '../../store/useAuthStore';
import { FAUCET_COOLDOWN_MS, useSimulatorStore } from '../../store/useSimulatorStore';
import { GAME_COVERS } from './GameCovers';
import { LiveBetsFeed } from './LiveBetsFeed';
import { OnboardingCard } from './OnboardingCard';
import { useStrategyShare } from '../strategy/shareStore';
import { SeoContent } from './SeoContent';

export const HomeLobby: React.FC = () => {
  const currentUser = useAuthStore((s) => s.currentUser);
  const balance = useSimulatorStore((s) => s.balance);
  const vaultBalance = useSimulatorStore((s) => s.vaultBalance);
  const ls = useSimulatorStore((s) => s.liveStats);
  const strategies = useSimulatorStore((s) => s.strategies);
  const favoriteGames = useSimulatorStore((s) => s.favoriteGames);
  const recentGames = useSimulatorStore((s) => s.recentGames);
  const curCode = useSimulatorStore((s) => s.settings.currencyCode);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const lastFaucetClaimAt = useSimulatorStore((s) => s.lastFaucetClaimAt);

  const launchGame = useSimulatorStore((s) => s.launchGame);
  const toggleFavoriteGame = useSimulatorStore((s) => s.toggleFavoriteGame);
  const openAccountModal = useSimulatorStore((s) => s.openAccountModal);
  const openBacktestModal = useSimulatorStore((s) => s.openBacktestModal);
  const openStrategyModal = useSimulatorStore((s) => s.openStrategyModal);
  const setActiveStrategyId = useSimulatorStore((s) => s.setActiveStrategyId);
  const claimFaucet = useSimulatorStore((s) => s.claimFaucet);
  const openRiskCalcModal = useSimulatorStore((s) => s.openRiskCalcModal);
  const showShare = useStrategyShare((s) => s.show);

  const [category, setCategory] = useState<'all' | 'originals' | 'cards' | 'arcade' | 'favorites'>('all');
  const [search, setSearch] = useState('');
  const [faucetMsg, setFaucetMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const curMeta = getCurrencyMeta(curCode, sym);
  const vip = useMemo(() => getVipProgress(ls.wagered), [ls.wagered]);
  const netWorth = round8(balance + vaultBalance);
  const usdNetWorth = netWorth * curMeta.usdPrice;
  const winRate = ls.bets > 0 ? ((ls.wins / ls.bets) * 100).toFixed(1) : '0.0';

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_GAMES.filter((g) => {
      if (category === 'favorites' && !favoriteGames.includes(g.id)) return false;
      if (category !== 'all' && category !== 'favorites' && g.category !== category) return false;
      if (q && !g.name.toLowerCase().includes(q) && !g.tagline.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, search, favoriteGames]);

  const faucetReadyInSec = useMemo(() => {
    if (!lastFaucetClaimAt) return 0;
    const rem = FAUCET_COOLDOWN_MS - (nowMs - lastFaucetClaimAt);
    return rem > 0 ? Math.ceil(rem / 1000) : 0;
  }, [lastFaucetClaimAt, nowMs]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleFaucet = () => {
    const res = claimFaucet();
    if (res.ok) {
      setFaucetMsg(`+${formatINR(res.amount ?? curMeta.faucetAmount, sym)} credited!`);
    } else if (res.waitSec) {
      setFaucetMsg(`Ready in ${formatCountdown(res.waitSec)}`);
    }
    setTimeout(() => setFaucetMsg(null), 3500);
  };

  return (
    <div className="home-lobby">
      <section className="lobby-hero">
        <div className="hero-main-card">
          <div className="hero-eyebrow">
            <ShieldCheck size={14} />
            <span>Paper money, provably fair, free to use</span>
          </div>

          <h1 className="hero-title">
            {currentUser ? (
              <>
                Welcome back, {currentUser.username}. <span className="hero-accent">Pick up where you left off.</span>
              </>
            ) : (
              <>
                Test betting strategies. <span className="hero-accent">Risk no real money.</span>
              </>
            )}
          </h1>

          <p className="hero-sub">
            18 casino games with free paper money. Run strategies on autopilot, then backtest them over a million
            bets with the same provably fair maths.
          </p>

          <div className="hero-actions">
            <button type="button" className="primary-btn hero-cta-play" onClick={() => launchGame(recentGames[0] ?? 'dice')}>
              <Play size={16} fill="currentColor" /> {recentGames[0] ? `Resume ${ALL_GAMES.find((g) => g.id === recentGames[0])?.name ?? 'playing'}` : 'Play Dice'}
            </button>
            <button type="button" className="sec-btn hero-cta" onClick={() => openBacktestModal(true)}>
              <Activity size={15} /> Backtest a strategy
            </button>
          </div>
          <button type="button" className="hero-link" onClick={() => openStrategyModal(null)}>
            Or build a strategy from scratch <ArrowRight size={14} />
          </button>

          {recentGames.length > 1 && (
            <div className="hero-recent">
              <span>Recent</span>
              {recentGames.slice(1, 5).map((id) => {
                const g = ALL_GAMES.find((x) => x.id === id);
                if (!g) return null;
                return (
                  <a
                    key={id}
                    href={`/${slugOf(id)}`}
                    className="hero-recent-chip"
                    onClick={(e) => {
                      if (!plainClick(e)) return;
                      e.preventDefault();
                      launchGame(id);
                    }}
                  >
                    {g.name}
                  </a>
                );
              })}
            </div>
          )}
        </div>

        <aside className="hero-wallet-card">
          <div className="hwc-label">Paper balance</div>
          <div className="hwc-balance">{formatINR(netWorth, sym)}</div>
          <div className="hwc-sub">
            Wallet {formatCompactINR(balance, sym)} · Vault {formatCompactINR(vaultBalance, sym)}
            {curMeta.code !== 'USD' && <> · ≈ ${usdNetWorth.toLocaleString('en-US', { maximumFractionDigits: 0 })}</>}
          </div>

          <div className="hwc-row">
            <div>
              <div className="hwc-row-title"><Gift size={13} /> Free refill</div>
              <div className={`hwc-row-sub ${faucetMsg ? 'ok' : ''}`}>
                {faucetMsg
                  ? faucetMsg
                  : faucetReadyInSec > 0
                  ? <><Clock size={11} /> Next in {formatCountdown(faucetReadyInSec)}</>
                  : `+${formatINR(curMeta.faucetAmount, sym)} every hour`}
              </div>
            </div>
            <button type="button" className="sec-btn sm accent" disabled={faucetReadyInSec > 0} onClick={handleFaucet}>
              {faucetReadyInSec > 0 ? 'Wait' : 'Claim'}
            </button>
          </div>

          <div className="hwc-stats">
            <div><span>Bets</span><b>{ls.bets.toLocaleString('en-IN')}</b></div>
            <div><span>Profit</span><b className={ls.profit > 0 ? 'pos' : ls.profit < 0 ? 'neg' : ''}>{ls.profit > 0 ? '+' : ''}{formatCompactINR(ls.profit, sym)}</b></div>
            <div><span>Win rate</span><b>{winRate}%</b></div>
          </div>

          <div className="hwc-rank" title={vip.next ? `Wager ${formatCompactINR(vip.remaining, sym)} more to reach ${vip.next.name}` : 'Top rank'}>
            <div className="hwc-rank-line">
              <span><Crown size={13} style={{ color: vip.current.color }} /> {vip.current.name}</span>
              <span>{vip.next ? `${formatCompactINR(vip.remaining, sym)} to ${vip.next.name}` : 'Top rank'}</span>
            </div>
            <div className="hwc-rank-track"><div style={{ width: `${Math.max(2, vip.progressPct)}%`, background: vip.current.color }} /></div>
          </div>

          {!currentUser && (
            <button type="button" className="hero-link hwc-signin-link" onClick={() => openAccountModal(true)}>
              <UserCheck size={14} /> Sign in to save progress
            </button>
          )}
        </aside>
      </section>

      <OnboardingCard />

      <AdSlot placement="lobby-top" />

      {/* 18 Originals Games Library */}
      <section className="home-section">
        <div className="home-section-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h2 className="home-h2">Games <span className="home-count">{filteredGames.length}</span></h2>
            <div className="log-filter-pills">
              {([
                ['all', 'All'],
                ['originals', 'Originals'],
                ['cards', 'Cards & table'],
                ['arcade', 'Arcade'],
                ['favorites', `Favourites${favoriteGames.length ? ` (${favoriteGames.length})` : ''}`],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`log-filter-pill ${category === k ? 'active' : ''}`}
                  onClick={() => setCategory(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            className="nav-search"
            style={{ maxWidth: 250 }}
            placeholder="Search games..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="games-cover-grid">
          {filteredGames.map((g) => {
            const art = GAME_COVERS[g.id];
            const isFav = favoriteGames.includes(g.id);
            return (
              <div key={g.id} className="game-cover-card">
                <button
                  type="button"
                  className="game-cover-fav"
                  title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                aria-label={isFav ? `Remove ${g.name} from favourites` : `Add ${g.name} to favourites`}
                  onClick={() => toggleFavoriteGame(g.id)}
                >
                  <Star size={14} fill={isFav ? '#ffbe4d' : 'none'} style={{ color: isFav ? '#ffbe4d' : '#d2d4da' }} />
                </button>

                <a
                  href={`/${slugOf(g.id)}`}
                  className="game-cover-launch"
                  aria-label={`Play ${g.name} simulator`}
                  onClick={(e) => {
                    if (!plainClick(e)) return;
                    e.preventDefault();
                    launchGame(g.id);
                  }}
                >
                  <div className="game-cover-art" style={{ background: art.gradient }}>
                    {art.art}
                    <div className="game-cover-play">
                      <Play size={14} fill="currentColor" /> Play
                    </div>
                  </div>
                  <div className="game-cover-info">
                    <div className="game-cover-title-row">
                      <b>{g.name}</b>
                      <span className="game-max-tag">{g.rtpLabel.replace(' RTP', '')}</span>
                    </div>
                    <span>Up to {art.maxMult.replace(/^max\s*/i, '')}</span>
                  </div>
                </a>
              </div>
            );
          })}
        </div>
      </section>

      {/* Strategy Presets Studio */}
      <section className="home-section">
        <div className="home-section-head">
          <div>
            <h2 className="home-h2">Your strategies <span className="home-count">{strategies.length}</span></h2>
            <small className="hint">Strategies work on all 18 games. Build rules, run them on autopilot, then backtest them across many seeds.</small>
          </div>
          <div className="btn-row">
            <button type="button" className="sec-btn sm accent" onClick={() => openStrategyModal(null)}>
              <Plus size={13} /> New strategy
            </button>
            <button type="button" className="sec-btn sm" onClick={() => openBacktestModal(true)}>
              <Activity size={13} /> Batch backtest
            </button>
            <button type="button" className="sec-btn sm" onClick={() => showShare('import')}>
              <Upload size={13} /> Import
            </button>
          </div>
        </div>
        {strategies.length === 0 ? (
          <div className="home-strat-card" style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div className="home-strat-name">No strategies yet</div>
              <div className="hint" style={{ marginTop: 4 }}>
                Create rules for win and loss streaks, bet sizing and stops, or start from Martingale, Paroli or D'Alembert in the builder.
              </div>
            </div>
            <div className="btn-row">
              <button type="button" className="sec-btn accent" onClick={() => openStrategyModal(null)}>
                <Plus size={14} /> Build your first strategy
              </button>
              <button type="button" className="sec-btn" onClick={() => launchGame('dice')}>
                Open Dice
              </button>
            </div>
          </div>
        ) : (
          <div className="home-strats-grid">
            {strategies.map((st) => (
              <div key={st.id} className="home-strat-card">
                <div>
                  <div className="home-strat-name">{st.name}</div>
                  <div className="hint" style={{ marginTop: 4 }}>
                    Base {formatINR(st.defaults.betAmount, sym)} · {st.defaults.multiplier}× · {st.conditions.length} rules
                  </div>
                </div>
                <div className="btn-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="sec-btn sm accent"
                    onClick={() => {
                      setActiveStrategyId(st.id);
                      launchGame('dice');
                    }}
                  >
                    Run in dice
                  </button>
                  <button
                    type="button"
                    className="sec-btn sm"
                    onClick={() => {
                      setActiveStrategyId(st.id);
                      openBacktestModal(true);
                    }}
                  >
                    Backtest
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="home-section" aria-labelledby="learn-title">
        <div className="home-section-head">
          <h2 className="home-h2" id="learn-title">Learn and tools</h2>
        </div>
        <div className="learn-grid">
          <a className="learn-card" href="/strategies">
            <BookOpen size={18} />
            <b>Strategy guides</b>
            <span>How Martingale, Paroli, D'Alembert and stop rules really behave, with numbers.</span>
          </a>
          <a className="learn-card" href="/docs/strategy-json">
            <FileCode size={18} />
            <b>Strategy JSON and AI docs</b>
            <span>Give this link to ChatGPT with a YouTube strategy and get a file you can import here.</span>
          </a>
          <button type="button" className="learn-card" onClick={() => showShare('ai')}>
            <Sparkles size={18} />
            <b>Make a strategy with AI</b>
            <span>Copy a ready prompt, paste the reply, then backtest it in one click.</span>
          </button>
          <button type="button" className="learn-card" onClick={() => openRiskCalcModal(true)}>
            <ShieldCheck size={18} />
            <b>Risk calculator</b>
            <span>See how many losses in a row your bankroll survives before you bet.</span>
          </button>
        </div>
      </section>

      {/* Real Verified User Bets Table */}
      <LiveBetsFeed />

      <AdSlot placement="lobby-mid" />

      <SeoContent />
    </div>
  );
};
