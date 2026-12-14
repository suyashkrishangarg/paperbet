import React, { useMemo, useState } from 'react';
import { Bot, Check, Copy, Download, Link2, Upload } from 'lucide-react';
import { describeCondition } from '../../engine/strategies';
import { parseStrategyInput, strategyJson, strategyLinkHash, strategyToPortable } from '../../engine/strategyFormat';
import type { StrategyDefinition } from '../../engine/types';
import { ALL_GAMES } from '../../engine/games';
import { strategyNeedsPro } from '../../premium/features';
import { useProStatus } from '../../premium/usePremium';
import { slugOf } from '../../seo';
import { useSimulatorStore } from '../../store/useSimulatorStore';
import { useStrategyShare, type ShareTab } from './shareStore';

/** Assistants can't reach localhost, so point them at the live site when testing locally. */
const SITE = typeof location !== 'undefined' && !/^(localhost|127\.|\[::1\])/.test(location.hostname) ? location.origin : 'https://paperbet.games';
const DOCS_URL = `${SITE}/docs/strategy-json`;

const useCopied = () => {
  const [copied, setCopied] = useState('');
  const copy = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied((k) => (k === key ? '' : k)), 1600);
  };
  return { copied, copy };
};

const sameStrategy = (a: StrategyDefinition, b: StrategyDefinition) =>
  JSON.stringify({ ...strategyToPortable(a), name: '' }) === JSON.stringify({ ...strategyToPortable(b), name: '' });

/** Import (paste or link), share (link / JSON / file) and "make one with AI" in one window. */
export const StrategyShareModal: React.FC = () => {
  const { open, tab, text, fromLink, setTab, setText, close } = useStrategyShare();
  const strategies = useSimulatorStore((s) => s.strategies);
  const activeId = useSimulatorStore((s) => s.activeStrategyId);
  const activeGame = useSimulatorStore((s) => s.activeGame);
  const sym = useSimulatorStore((s) => s.settings.currencySymbol);
  const importStrategies = useSimulatorStore((s) => s.importStrategies);
  const setActiveStrategyId = useSimulatorStore((s) => s.setActiveStrategyId);
  const openBacktestModal = useSimulatorStore((s) => s.openBacktestModal);
  const { pro } = useProStatus();
  const { copied, copy } = useCopied();
  const [done, setDone] = useState('');

  const parsed = useMemo(() => (tab === 'import' && text.trim() ? parseStrategyInput(text) : null), [tab, text]);

  // Match each parsed strategy against what is saved: identical → skip; same name, different rules → "(2)".
  const plan = useMemo(() => {
    if (!parsed) return [];
    const names = new Set(strategies.map((s) => s.name.trim().toLowerCase()));
    return parsed.strategies.map((s) => {
      const existing = strategies.find((x) => sameStrategy(x, s));
      if (existing) return { s, existing };
      let name = s.name;
      for (let n = 2; names.has(name.trim().toLowerCase()); n++) name = `${s.name} (${n})`;
      names.add(name.trim().toLowerCase());
      return { s: { ...s, name }, existing: null as StrategyDefinition | null };
    });
  }, [parsed, strategies]);

  if (!open) return null;
  const active = strategies.find((s) => s.id === activeId) ?? null;
  const gameName = ALL_GAMES.find((g) => g.id === activeGame)?.name ?? 'Dice';
  const pagePath = `/${slugOf(ALL_GAMES.some((g) => g.id === activeGame) ? activeGame : 'dice')}`;

  const doImport = (thenBacktest: boolean) => {
    const fresh = plan.filter((p) => !p.existing).map((p) => p.s);
    if (fresh.length) importStrategies(fresh);
    const first = plan[0]?.existing ?? fresh[0];
    if (first) setActiveStrategyId(first.id);
    const skipped = plan.length - fresh.length;
    setDone(`${fresh.length ? `Added ${fresh.length}` : 'Nothing new to add'}${skipped ? ` · ${skipped} already saved` : ''}. Pick Strategy mode and press Start.`);
    setText('');
    if (thenBacktest) { close(); openBacktestModal(true); }
  };

  const aiPrompt = `Read the PaperBet strategy format at ${DOCS_URL} (Markdown: ${DOCS_URL}.md).
Then turn this betting strategy into one PaperBet strategy JSON object, following the format exactly:

<paste the YouTube link, or describe the strategy>

Reply with the JSON in a code block, say what (if anything) PaperBet can't express, and give me a test link for ${gameName}: ${SITE}${pagePath}#strategy=<the JSON, URL-encoded>`;

  const tabs: [ShareTab, string][] = [['import', 'Import'], ['share', 'Share'], ['ai', 'Make with AI']];

  return (
    <div className="modal-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal share-modal" role="dialog" aria-labelledby="share-title">
        <div className="modal-header">
          <h2 id="share-title">Strategies: import & share</h2>
          <button type="button" className="close-btn" aria-label="Close" onClick={close}>&times;</button>
        </div>
        <div className="modal-tabs">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" className={`modal-tab ${tab === k ? 'active' : ''}`} onClick={() => { setTab(k); setDone(''); }}>{label}</button>
          ))}
        </div>

        {tab === 'import' && (
          <>
            {fromLink && <div className="share-banner"><Link2 size={14} /> This strategy came from a link. Check the rules, then add it.</div>}
            <textarea
              className="mono share-text"
              placeholder={'Paste strategy JSON here: one strategy, a list, or an AI answer with a ```json block.'}
              value={text}
              onChange={(e) => { setText(e.target.value); setDone(''); }}
              spellCheck={false}
            />
            {done && <div className="share-ok"><Check size={14} /> {done}</div>}
            {parsed && (
              <div className="share-result">
                {parsed.errors.map((m) => <div key={m} className="share-err">{m}</div>)}
                {plan.map(({ s, existing }) => (
                  <div key={s.id} className="share-strat">
                    <div className="share-strat-head">
                      <b>{s.name}</b>
                      <span className="dim">
                        {s.defaults.betAmount} bet · {s.defaults.multiplier}× · {s.conditions.length} rule{s.conditions.length === 1 ? '' : 's'}
                        {s.game ? ` · for ${ALL_GAMES.find((g) => g.id === s.game)?.name}` : ''}
                      </span>
                      {!pro && strategyNeedsPro(s) && <span className="pro-tag">PRO</span>}
                      {existing && <span className="share-tag">already saved</span>}
                    </div>
                    <ol className="share-rules">
                      {s.conditions.slice(0, 8).map((c, i) => <li key={i}>{describeCondition(c, sym)}</li>)}
                      {s.conditions.length > 8 && <li className="dim">…and {s.conditions.length - 8} more</li>}
                    </ol>
                    {s.source && <a className="share-src" href={s.source} target="_blank" rel="noopener noreferrer nofollow">Source</a>}
                  </div>
                ))}
                {parsed.warnings.length > 0 && (
                  <details className="share-warn"><summary>{parsed.warnings.length} note{parsed.warnings.length > 1 ? 's' : ''} about what was adjusted</summary>
                    <ul>{parsed.warnings.map((m) => <li key={m}>{m}</li>)}</ul>
                  </details>
                )}
              </div>
            )}
            <div className="btn-row share-foot">
              <span className="hint">Format: <a href="/docs/strategy-json" target="_blank" rel="noopener">strategy JSON docs</a></span>
              <span style={{ flex: 1 }} />
              <button type="button" className="sec-btn" disabled={!plan.length} onClick={() => doImport(false)}><Upload size={14} /> Add</button>
              <button type="button" className="sec-btn accent" disabled={!plan.length} onClick={() => doImport(true)}>Add & backtest</button>
            </div>
          </>
        )}

        {tab === 'share' && (
          <div className="share-grid">
            <div className="share-card">
              <div className="share-card-title">This strategy{active ? `: ${active.name}` : ''}</div>
              {!active ? (
                <div className="hint">Pick or create a strategy first.</div>
              ) : (
                <div className="btn-row">
                  <button type="button" className="sec-btn accent" onClick={() => copy('link', `${location.origin}${pagePath}${strategyLinkHash(active)}`)}>
                    {copied === 'link' ? <Check size={14} /> : <Link2 size={14} />} {copied === 'link' ? 'Link copied' : 'Copy link'}
                  </button>
                  <button type="button" className="sec-btn" onClick={() => copy('json', strategyJson(active))}>
                    {copied === 'json' ? <Check size={14} /> : <Copy size={14} />} {copied === 'json' ? 'Copied' : 'Copy JSON'}
                  </button>
                </div>
              )}
              <div className="hint">Anyone who opens the link gets the strategy in PaperBet, ready to run or backtest on {gameName}.</div>
            </div>
            <div className="share-card">
              <div className="share-card-title">All {strategies.length} saved strategies</div>
              <div className="btn-row">
                <button type="button" className="sec-btn" disabled={!strategies.length} onClick={() => copy('all', strategyJson(strategies))}>
                  {copied === 'all' ? <Check size={14} /> : <Copy size={14} />} {copied === 'all' ? 'Copied' : 'Copy JSON'}
                </button>
                <button
                  type="button"
                  className="sec-btn"
                  disabled={!strategies.length}
                  onClick={() => {
                    const url = URL.createObjectURL(new Blob([strategyJson(strategies)], { type: 'application/json' }));
                    const a = Object.assign(document.createElement('a'), { href: url, download: 'paperbet-strategies.json' });
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download size={14} /> Download file
                </button>
              </div>
              <div className="hint">A backup you can paste back in with Import, on any device.</div>
            </div>
          </div>
        )}

        {tab === 'ai' && (
          <div className="share-ai">
            <p className="hint">
              <Bot size={14} style={{ verticalAlign: '-2px' }} /> Saw a strategy in a video? Ask ChatGPT, Claude or Gemini to convert it.
              The <a href="/docs/strategy-json" target="_blank" rel="noopener">format docs</a> are written for them.
            </p>
            <ol className="share-steps">
              <li>Copy this prompt and paste it into the assistant, with the video link or a description.</li>
              <li>Open the test link it gives you, or paste its JSON into <b>Import</b>.</li>
              <li>Check the rules PaperBet shows, then <b>Add & backtest</b>.</li>
            </ol>
            <pre className="share-prompt">{aiPrompt}</pre>
            <div className="btn-row">
              <button type="button" className="sec-btn accent" onClick={() => copy('prompt', aiPrompt)}>
                {copied === 'prompt' ? <Check size={14} /> : <Copy size={14} />} {copied === 'prompt' ? 'Prompt copied' : 'Copy prompt'}
              </button>
              <button type="button" className="sec-btn" onClick={() => setTab('import')}>I have the JSON</button>
            </div>
            <p className="hint">Assistants can't run PaperBet themselves, and they sometimes misread a strategy, so always check the rules before trusting a backtest.</p>
          </div>
        )}
      </div>
    </div>
  );
};
