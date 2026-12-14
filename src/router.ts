import { gameDescription, gameFromSlug, gameTitle, HOME_DESCRIPTION, HOME_TITLE, slugOf } from './seo';
import { ALL_GAMES } from './engine/games';
import { useSimulatorStore } from './store/useSimulatorStore';
import { decodeStrategyHash } from './engine/strategyFormat';
import { useStrategyShare } from './components/strategy/shareStore';

/**
 * Tiny path router: "/" is the lobby, "/<game-slug>" opens a game.
 * The URL is the source of truth on load and on back/forward; store changes push new URLs.
 */
const pathFor = (view: 'home' | 'game', game: Parameters<typeof slugOf>[0]) =>
  view === 'home' ? '/' : `/${slugOf(game)}`;

const setMeta = (title: string, description: string) => {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
};

const applyLocation = () => {
  const st = useSimulatorStore.getState();
  const slug = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (!slug) {
    if (st.activeView !== 'home') st.goHome();
    return;
  }
  const game = gameFromSlug(slug);
  if (game) {
    if (st.activeView !== 'game' || st.activeGame !== game.id) st.launchGame(game.id);
  } else {
    window.history.replaceState(null, '', '/');
    st.goHome();
  }
};

const syncMeta = () => {
  const { activeView, activeGame } = useSimulatorStore.getState();
  const g = ALL_GAMES.find((x) => x.id === activeGame);
  if (activeView === 'game' && g) setMeta(gameTitle(g), gameDescription(g));
  else setMeta(HOME_TITLE, HOME_DESCRIPTION);
};

/** "/dice#strategy=…" (from Share, an AI or the docs): open the import window with it, then tidy the URL. */
const importFromHash = () => {
  const text = decodeStrategyHash(window.location.hash);
  if (text === null) return;
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  useStrategyShare.getState().show('import', text, true);
};

export function initRouter() {
  applyLocation();
  importFromHash();
  window.addEventListener('hashchange', importFromHash);
  syncMeta();
  window.addEventListener('popstate', () => {
    applyLocation();
    syncMeta();
  });
  useSimulatorStore.subscribe((s, prev) => {
    if (s.activeView === prev.activeView && s.activeGame === prev.activeGame) return;
    const path = pathFor(s.activeView, s.activeGame);
    if (path !== window.location.pathname) window.history.pushState(null, '', path);
    syncMeta();
    window.scrollTo({ top: 0 });
  });
}
