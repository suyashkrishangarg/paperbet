// Post-build: write one HTML entry per game route with its own <title>, description and canonical,
// so search engines index /dice, /crash, ... as separate pages. Set SITE_URL to emit canonical + sitemap.
//   SITE_URL=https://yourdomain.com npm run build
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';
import { loadEnv } from 'vite';

// Same env vars as the app (.env files + process env), see src/ads/config.ts.
const env = loadEnv('production', process.cwd(), 'VITE_');
const adProviders = (env.VITE_AD_PROVIDER || 'none').split(',').map((x) => x.trim().toLowerCase());
const adClient = env.VITE_ADSENSE_CLIENT || '';
// The AdSense code goes in every page's <head> whenever the publisher id is set (Google checks for it before
// approval); ad units only appear when VITE_AD_PROVIDER includes adsense and a slot id exists.
const useAdsense = Boolean(adClient);
const adMarkup = (name) => {
  const k = name.toUpperCase().replace(/-/g, '_');
  const label = '<div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;opacity:.6;text-align:center">Advertisement</div>';
  for (const prov of adProviders) {
    if (prov === 'adsense' && adClient && env[`VITE_AD_SLOT_${k}`])
      return `<div class="ad-slot">${label}<ins class="adsbygoogle" style="display:block;min-height:250px" data-ad-client="${adClient}" data-ad-slot="${env[`VITE_AD_SLOT_${k}`]}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`;
    if (prov === 'html' && env[`VITE_AD_HTML_${k}`]) return `<div class="ad-slot">${label}${env[`VITE_AD_HTML_${k}`]}</div>`;
  }
  return '';
};
// AdSense: the verification meta tag and the library go on every page as soon as the publisher id is set,
// so Google can review the site before any ad units exist (and Auto ads work if you turn them on).
const adsHead = useAdsense
  ? `<meta name="google-adsense-account" content="${adClient}" />\n    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adClient}" crossorigin="anonymous"></script>`
  : '';
const withAds = (html) => html.replace('<!--ads-head-->', adsHead).replace(/<!--ad:([a-z-]+)-->/g, (_, n) => adMarkup(n));

const dist = path.resolve('dist');
const base = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const siteUrl = (process.env.SITE_URL || '').replace(/\/+$/, '');

// Load game metadata + SEO copy straight from the TypeScript sources (single source of truth).
const load = (file) => {
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', out)(mod, mod.exports, (id) => {
    if (id.endsWith('/brand')) return load('src/brand.ts');
    if (id.endsWith('/engine/games')) return load('src/engine/games/index.ts');
    return {};
  });
  return mod.exports;
};
const { ALL_GAMES } = load('src/engine/games/index.ts');
const seo = load('src/seo.ts');
const { GAME_GUIDES, STRATEGY_ARTICLES } = load('src/content/guides.ts');
const BRAND = load('src/brand.ts').BRAND;
const abs = (p) => (siteUrl ? `${siteUrl}${p}` : p);
const ldJson = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;
const faqLd = (faq) => ldJson({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
const crumbLd = (items) => ldJson({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, p], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(p) })) });
/** Writes a page for a clean URL: "/" → index.html, "/dice" → dice.html (Cloudflare Pages serves it at /dice, no trailing slash). */
const writePage = (urlPath, html) => {
  const file = urlPath === '/' ? path.join(dist, 'index.html') : path.join(dist, `${urlPath.replace(/^\//, '')}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
};
const li = (xs) => xs.map((x) => `<li>${esc(x)}</li>`).join('');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const canonical = (p) => (siteUrl ? `<link rel="canonical" href="${siteUrl}${p}" />\n    <meta property="og:url" content="${siteUrl}${p}" />` : '');

const render = (title, desc, h1, p, { faq, head = '', body = '' }) => {
  let html = base
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${esc(desc)}"`)
    .replace(/(<meta property="og:title" content=")[^"]*"/, `$1${esc(title)}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${esc(desc)}"`)
    .replace('<!--canonical-->', canonical(p) + (adsHead ? `\n    ${adsHead}` : '') + `\n    <meta property="og:image" content="${abs('/og.png')}" />\n    <meta name="twitter:image" content="${abs('/og.png')}" />` + head)
    .replace('<meta name="twitter:card" content="summary" />', '<meta name="twitter:card" content="summary_large_image" />')
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
    .replace(/<noscript>[\s\S]*?<\/noscript>/, `<noscript><h1>${esc(h1)}</h1><p>${esc(desc)}</p></noscript>`);
  if (!faq) html = html.replace(/\s*<script type="application\/ld\+json">\s*\{\s*"@context": "https:\/\/schema.org",\s*"@type": "FAQPage"[\s\S]*?<\/script>/, '');
  return html;
};

// Home: crawlable links to every game and guide, plus WebSite/Organization data (site name + logo in Google results).
const siteLd = ldJson({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': abs('/#website'), name: BRAND.name, alternateName: ['PaperBet Games', 'Paper Bet'], url: abs('/') },
    { '@type': 'Organization', '@id': abs('/#org'), name: BRAND.name, url: abs('/'), logo: abs('/icon-512.png') },
  ],
});
const homeHtml = () => `<main class="prerender"><h1>${esc(BRAND.name)}: free betting strategy simulator with paper money</h1>
<p>${esc(BRAND.description)}</p>
<h2>Games</h2><ul>${ALL_GAMES.map((g) => `<li><a href="/${seo.slugOf(g.id)}">${esc(g.name)} simulator</a>: ${esc(g.tagline)}</li>`).join('')}</ul>
<h2>Betting strategy guides</h2><p><a href="/docs/strategy-json">Turn any strategy into PaperBet JSON with AI</a></p><ul>${STRATEGY_ARTICLES.map((a) => `<li><a href="/strategies/${a.slug}">${esc(a.title)}</a></li>`).join('')}</ul>
<p><a href="/about">About</a> · <a href="/pricing">Pricing</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/refunds">Refunds</a> · <a href="/shipping">Delivery</a> · <a href="/contact">Contact</a></p></main>`;
writePage('/', render(seo.HOME_TITLE, seo.HOME_DESCRIPTION, 'PaperBet – free betting strategy simulator', '/', { faq: true, head: '\n    ' + siteLd, body: homeHtml() }));

function guideHtml(g) {
  const gd = GAME_GUIDES[g.id];
  const rel = STRATEGY_ARTICLES.filter((a) => a.tryIn.includes(g.id));
  return `<main class="prerender"><h1>${esc(g.name)} simulator – test ${esc(g.name.toLowerCase())} betting strategies with paper money</h1>
<p>${esc(gd.intro)}</p><h2>How to play ${esc(g.name)}</h2><ul>${li(gd.how)}</ul>
<h2>Odds and house edge</h2><p>${esc(gd.odds)}</p>
<h2>${esc(g.name)} strategies to test</h2><ul>${li(gd.strategies)}</ul>
${rel.length ? `<p>Strategy guides: ${rel.map((a) => `<a href="/strategies/${a.slug}">${esc(a.name)}</a>`).join(' · ')}</p>` : ''}
<h2>${esc(g.name)} FAQ</h2>${gd.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}
<p><a href="/">All games</a> · <a href="/strategies">Betting strategy guides</a></p></main>`;
}

const routes = ['/'];
for (const g of ALL_GAMES) {
  const slug = seo.slugOf(g.id);
  writePage(
    `/${slug}`,
    render(seo.gameTitle(g), seo.gameDescription(g), `${g.name} simulator and strategy tester`, `/${slug}`, {
      faq: false,
      head: '\n    ' + faqLd(GAME_GUIDES[g.id].faq) + '\n    ' + crumbLd([[BRAND.name, '/'], [`${g.name} simulator`, `/${slug}`]]),
      body: guideHtml(g),
    })
  );
  routes.push(`/${slug}`);
}

// ── Standalone strategy articles (static HTML, no JS needed) ──
const nameOf = (id) => ALL_GAMES.find((x) => x.id === id)?.name ?? id;
const articlePage = (title, desc, p, inner, head) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}" /><meta name="theme-color" content="#0c0d11" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />${canonical(p)}
<meta property="og:type" content="article" /><meta property="og:site_name" content="${BRAND.name}" />
<meta property="og:title" content="${esc(title)}" /><meta property="og:description" content="${esc(desc)}" />
<meta property="og:image" content="${abs('/og.png')}" /><meta name="twitter:card" content="summary_large_image" />
${head}
<style>
body{margin:0;background:#0c0d11;color:#c9cbd6;font:16px/1.7 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
a{color:#f4f5f7;text-decoration-color:#4a4e5a;text-underline-offset:3px}a:hover{text-decoration-color:#2ee6a6}header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;max-width:820px;margin:0 auto;padding:18px 20px}
.top-nav{display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap;font-size:15px}.top-nav a{color:#a3a8b4;text-decoration:none}.top-nav a:hover{color:#fff}.top-nav a.btn,.top-nav a.btn:hover{color:#06281c;margin:0}
.logo{font-weight:650;font-size:20px;color:#fff;text-decoration:none}.logo b{color:#2ee6a6}
.btn{display:inline-block;background:#2ee6a6;color:#06281c;font-weight:600;padding:10px 18px;border-radius:8px;text-decoration:none;margin:4px 6px 4px 0}
.btn.alt{background:#23252e;color:#fff}main{max-width:820px;margin:0 auto;padding:8px 20px 60px}
h1{color:#fff;font-size:32px;line-height:1.25;margin:16px 0}h2{color:#fff;font-size:22px;margin-top:32px}h3{color:#fff;font-size:17px}
.card{background:#15161c;border:1px solid #262833;border-radius:12px;padding:18px 20px;margin:24px 0}
.tw{overflow:auto}table{border-collapse:collapse;width:100%;font-size:15px}th,td{border-bottom:1px solid #262833;padding:8px 10px;text-align:left;vertical-align:top}th{color:#fff}.ad-slot{margin:24px 0}footer{max-width:820px;margin:0 auto;padding:20px;font-size:13px;color:#7d8090;border-top:1px solid #262833}
</style>
<!--ads-head-->
</head><body><header><a class="logo" href="/">Paper<b>Bet</b></a><nav class="top-nav" aria-label="Main"><a href="/">Games</a><a href="/strategies">Strategy guides</a><a href="/docs/strategy-json">AI docs</a><a href="/about">About</a><a class="btn" href="/dice">Open simulator</a></nav></header>
<main>${inner}</main>
<footer>${BRAND.name} is a free simulator that uses paper money only. Nothing can be bought, won or withdrawn. No betting strategy beats the house edge. 18+. · <a href="/about">About</a> · <a href="/pricing">Pricing</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/refunds">Refunds</a> · <a href="/shipping">Delivery</a> · <a href="/contact">Contact</a> · <a href="/strategies">Strategy guides</a> · <a href="/docs/strategy-json">Strategy JSON / AI import</a></footer>
</body></html>`;

for (const a of STRATEGY_ARTICLES) {
  const p = `/strategies/${a.slug}`;
  const inner = `<p><a href="/strategies">Strategy guides</a> › ${esc(a.name)}</p><h1>${esc(a.title)}</h1><p>${esc(a.description)}</p>
<!--ad:article-top-->
${a.sections.map((s, i) => `<h2>${esc(s.h)}</h2>${s.p.map((x) => `<p>${esc(x)}</p>`).join('')}${(i === 1 || i === 3) && i < a.sections.length - 1 ? '\n<!--ad:article-inline-->' : ''}`).join('\n')}
<div class="card"><h3>Test ${esc(a.name)} free with paper money</h3><p>Run it live or backtest it over a million provably fair bets.</p>
${a.tryIn.map((id, i) => `<a class="btn${i ? ' alt' : ''}" href="/${seo.slugOf(id)}">${esc(nameOf(id))}</a>`).join('')}</div>
<!--ad:article-mid-->
<h2>FAQ</h2>${a.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}
<h2>More strategy guides</h2><ul>${STRATEGY_ARTICLES.filter((x) => x.slug !== a.slug).map((x) => `<li><a href="/strategies/${x.slug}">${esc(x.title)}</a></li>`).join('')}</ul>
<!--ad:article-bottom-->`;
  const head = faqLd(a.faq) + ldJson({ '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.description, author: { '@type': 'Organization', name: BRAND.name }, publisher: { '@type': 'Organization', name: BRAND.name } }) + crumbLd([[BRAND.name, '/'], ['Strategy guides', '/strategies'], [a.name, p]]);
  writePage(p, withAds(articlePage(a.title, a.description, p, inner, head)));
  routes.push(p);
}
{
  const title = `Betting Strategy Guides & Odds Explained – Martingale, House Edge, Variance | ${BRAND.name}`;
  const desc = 'Plain-English guides to popular betting strategies, each with a free paper-money simulator and million-bet backtests.';
  const inner = `<h1>Betting strategy guides</h1><p>${esc(desc)}</p><!--ad:article-top-->
${STRATEGY_ARTICLES.map((a) => `<div class="card"><h2 style="margin-top:0"><a href="/strategies/${a.slug}">${esc(a.name)}</a></h2><p>${esc(a.description)}</p></div>`).join('')}
<h2>Games</h2><p>${ALL_GAMES.map((g) => `<a href="/${seo.slugOf(g.id)}">${esc(g.name)}</a>`).join(' · ')}</p><!--ad:article-bottom-->`;
  writePage('/strategies', withAds(articlePage(title, desc, '/strategies', inner, crumbLd([[BRAND.name, '/'], ['Strategy guides', '/strategies']]))));
  routes.push('/strategies');
}

// 404 page: Cloudflare Pages serves 404.html with a real 404 status for unknown URLs.
fs.writeFileSync(
  path.join(dist, '404.html'),
  articlePage(`Page not found | ${BRAND.name}`, 'This page does not exist.', '/404',
    `<h1>Page not found</h1><p>That page doesn't exist. Try one of these:</p>
<p><a class="btn" href="/">All games</a><a class="btn alt" href="/dice">Dice</a><a class="btn alt" href="/crash">Crash</a><a class="btn alt" href="/mines">Mines</a><a class="btn alt" href="/strategies">Strategy guides</a></p>`,
    '<meta name="robots" content="noindex" />')
    .replace(/<link rel="canonical"[^>]*>\s*<meta property="og:url"[^>]*>/, '')
    .replace('<!--ads-head-->', ''),
);

// ── Site pages: about, pricing, privacy, terms, refunds, delivery, contact ──
// AdSense reviews the about and privacy pages; Razorpay checks pricing, terms, refunds, delivery and contact.
// Optional business details come from env and appear only when set: nothing is made up.
{
  const email = env.VITE_CONTACT_EMAIL || '';
  const mail = email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : '<b>[set VITE_CONTACT_EMAIL]</b>';
  const legalName = (env.VITE_LEGAL_NAME || '').trim();
  const phone = (env.VITE_CONTACT_PHONE || '').trim();
  const address = (env.VITE_CONTACT_ADDRESS || '').trim();
  const operator = legalName ? `${esc(legalName)}, the operator of ${BRAND.name}` : `the ${BRAND.name} team`;
  const { plansFor, formatPrice, planLabel } = load('server/plans.ts');
  const priceOf = (region, id) => { const p = plansFor(region).find((x) => x.id === id); return `${formatPrice(p.amount, p.currency)} for ${planLabel(p)}`; };
  const inPrices = `${priceOf('IN', 'week')} or ${priceOf('IN', 'month')}`;
  const usdPrices = `${priceOf('INTL', 'week')} or ${priceOf('INTL', 'month')}`;
  const priceLine = `In India: ${inPrices}. Outside India: ${usdPrices}`;
  const proFree = env.VITE_PRO_FOR_EVERYONE !== 'false';
  const updated = new Date().toISOString().slice(0, 10);
  const sec = (h, ...ps) => `<h2>${h}</h2>${ps.map((x) => `<p>${x}</p>`).join('')}`;
  const ul = (xs) => `<ul>${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`;
  const contactLines = [
    legalName && `Business name: ${esc(legalName)}`,
    `Email: ${mail}`,
    phone && `Phone: ${esc(phone)}`,
    address && `Address: ${esc(address)}`,
  ].filter(Boolean);
  const freeNote = proFree
    ? `<div class="card"><h3 style="margin-top:0">Pro is free for everyone right now</h3><p>During launch every Pro feature is open to all visitors at no cost. No payment is taken. When paid passes open, this page shows the price before anyone pays.</p></div>`
    : '';

  const pages = [
    ['about', `About ${BRAND.name}`, `What ${BRAND.name} is, who makes it and why: a free, paper-money betting strategy simulator for learning how odds, house edge and staking plans really behave.`, `<h1>About ${BRAND.name}</h1>
<p>${BRAND.name} is a free education tool. It lets you try betting strategies such as Martingale, Paroli and D'Alembert with paper money, run them over millions of simulated rounds, and see what the maths says before anyone is tempted to try them for real.</p>
${sec('What you can do here', ul([
  `Play ${ALL_GAMES.length} simulated casino-style games (dice, crash, mines, plinko, roulette, blackjack and more) with a paper balance.`,
  'Build a staking strategy with simple rules, or import one from JSON, and run it automatically.',
  'Backtest a strategy over up to a million rounds and see the spread of results, the worst drawdown and how often it goes broke.',
  'Check any round with the fairness tool: every result comes from a published seed and can be recomputed.',
  'Read plain-English <a href="/strategies">strategy guides</a> on progressions, house edge, variance and bankroll risk.',
]))}
${sec('What it is not', `${BRAND.name} is not a casino and not a gambling service. There are no deposits, no wagers and no prizes. Paper money cannot be bought, sold, won, withdrawn or exchanged for anything. We do not link to or advertise real-money gambling sites, and we do not accept payment for promoting them.`)}
${sec('Why it exists', 'Betting systems are sold online with screenshots of winning streaks. A simulator shows the full picture: the long losing runs, the rare large loss that wipes out many small wins, and the house edge that no staking plan removes. The aim is that people understand the odds, so fewer of them lose real money chasing a system.')}
${sec('How the games work', `Each game uses the provably fair method common to crypto casino "originals": a hashed server seed, a client seed you can change, and a nonce that counts rounds. The payout tables follow the published rules of those games, so the house edge in the simulator matches the real thing. The <a href="/docs/strategy-json">strategy format docs</a> explain the rules engine in full.`)}
${sec('Responsible play', `${BRAND.name} is for adults (18+). If gambling with real money is causing you harm, stop and talk to someone: in India, Tele-MANAS is free on 14416; elsewhere, <a href="https://www.gamblingtherapy.org">Gambling Therapy</a> offers free support in many languages. See our <a href="/strategies/responsible-gambling">responsible gambling guide</a> for warning signs and more helplines.`)}
${sec('How the site is funded', `${BRAND.name} is free to use and is supported by ads from Google AdSense. ${proFree ? 'Pro features are currently free for everyone.' : `An optional <a href="/pricing">Pro pass</a> unlocks extra software features.`} See the <a href="/privacy">privacy policy</a> for how ads use cookies.`)}
${sec('Contact', `Questions, corrections or feedback: ${mail}. We read everything and fix mistakes in the guides quickly.`)}`],

    ['pricing', 'Pricing', `${BRAND.name} pricing: the simulator is free. Optional Pro passes cost ${inPrices} in India, and ${usdPrices} elsewhere. One-time payments, no auto-renewal.`, `<h1>Pricing</h1>
<p>${BRAND.name} is free to use. An optional Pro pass unlocks extra software features. It never adds paper balance or anything of monetary value.</p>
${freeNote}
<div class="tw"><table><thead><tr><th></th><th>Free</th><th>Pro pass</th></tr></thead><tbody>
<tr><td>Price in India</td><td>₹0</td><td>${inPrices}${proFree ? ' (free during launch)' : ''}</td></tr>
<tr><td>Price outside India</td><td>$0</td><td>${usdPrices}${proFree ? ' (free during launch)' : ''}</td></tr>
<tr><td>All ${ALL_GAMES.length} games, manual and auto play</td><td>Yes</td><td>Yes</td></tr>
<tr><td>Strategy rules</td><td>Bet size, resets and stops</td><td>Every action: win chance, multiplier, side switches, profit triggers</td></tr>
<tr><td>Backtests</td><td>Up to 10 seeds, 100,000 rounds</td><td>Up to 100 seeds, 1,000,000 rounds, run to bust</td></tr>
<tr><td>Ads</td><td>Shown</td><td>Hidden</td></tr>
</tbody></table></div>
${sec('How payment works', 'Payments are processed by Razorpay or Cashfree Payments. In India you pay in rupees by UPI, card, net banking or wallet; outside India you pay in US dollars by card through Razorpay. Each pass is a single payment, inclusive of any applicable taxes. It does not renew: when the week or the 30 days are up, the pass ends on its own and nothing more is charged. Buying another pass while one is active adds its time.')}
${sec('Delivery', `The pass is a digital licence, activated in your browser right after payment. See the <a href="/shipping">delivery policy</a>.`)}
${sec('Refunds', `Not happy? Ask within 7 days for a full refund. See the <a href="/refunds">refund policy</a>.`)}`],

    ['privacy', 'Privacy policy', `How ${BRAND.name} handles data, cookies and advertising.`, `<h1>Privacy policy</h1><p>Last updated ${updated}.</p>
${sec('Who we are', `This policy covers ${BRAND.name} (${esc(siteUrl || 'this website')}), operated by ${operator}. ${BRAND.name} is a free simulator that uses paper money only. Nothing can be bought, won or withdrawn.`)}
${sec('Data stored on your device', 'Your paper balance, settings, strategies, profile name and bet history are saved in your browser\'s local storage. They are not sent to us. Clearing your browser data deletes them.')}
${sec('Advertising and cookies', 'We use Google AdSense to show ads. Google and its partners are third-party vendors that use cookies, device identifiers and similar technologies to serve ads based on your visits to this site and other sites on the internet, and to measure them.', 'Google\'s use of advertising cookies lets it and its partners serve ads to you based on those visits. You can opt out of personalised advertising at <a href="https://adssettings.google.com">Google Ads Settings</a>, and opt out of some third-party vendors\' cookies at <a href="https://www.aboutads.info/choices">www.aboutads.info/choices</a>. Read <a href="https://policies.google.com/technologies/partner-sites">how Google uses information from sites that use its services</a>.', 'Where the law requires it (for example in the EU, the UK and Switzerland), a consent message asks for your choice before personalised ads load. We do not show real-money gambling ads.')}
${sec('Payments', 'If you buy a Pro pass, Razorpay or Cashfree Payments processes the payment under its own privacy policy (<a href="https://razorpay.com/privacy/">Razorpay</a>, <a href="https://www.cashfree.com/privacypolicy/">Cashfree</a>). We never see your card or bank details. We receive the payment or order id, amount and status, which we use to activate the pass and to handle refunds. Cashfree asks for a mobile number for its receipt; it goes to Cashfree and we do not store it. The pass itself is a signed token stored in your browser.')}
${sec('Server logs', 'Our host, Cloudflare, keeps short-lived technical logs (such as IP address and browser type) to deliver the site and protect it from abuse.')}
${sec('Children', `${BRAND.name} is intended for adults (18+) and is not directed at children. We do not knowingly collect data from children.`)}
${sec('Your choices', 'You can clear local data at any time in your browser, block cookies in your browser settings, and opt out of personalised ads with the links above. To ask about a payment record, write to us.')}
${sec('Changes', 'We update this page when our practices change and show the date at the top.')}
${sec('Contact', `Questions about this policy: ${mail}.`)}`],

    ['terms', 'Terms of use', `Terms of use for ${BRAND.name}, the free paper-money betting strategy simulator.`, `<h1>Terms of use</h1><p>Last updated ${updated}.</p>
${sec('The service', `${BRAND.name} is a free betting-strategy simulator run by ${operator}. It uses paper money only. Paper balances have no monetary value and cannot be bought, sold, transferred, won or withdrawn. ${BRAND.name} is not a gambling service, does not accept wagers and offers no prizes.`)}
${sec('Eligibility', 'You must be 18 or older to use the site.')}
${sec('Pro pass', `A Pro pass unlocks software features (every strategy rule, larger backtests, no ads) for 7 or 30 days from the date of payment. ${priceLine}. Each pass is a one-time payment and does not renew automatically. It never adds paper balance or any other value.${proFree ? ' During launch, Pro features are free for everyone and no payment is taken.' : ''} Prices are listed on the <a href="/pricing">pricing page</a>.`)}
${sec('No advice', 'Simulations are for education. Past or simulated results do not predict future outcomes, and no betting strategy overcomes the house edge. Nothing on the site is financial or gambling advice.')}
${sec('Acceptable use', 'Do not attempt to disrupt the service, abuse the payment system, or resell access.')}
${sec('Liability', `The service is provided as is. To the extent the law allows, ${BRAND.name} is not liable for indirect losses arising from its use.`)}
${sec('Governing law', 'These terms are governed by the laws of India.')}
${sec('Contact', `Questions: ${mail}.`)}`],

    ['refunds', 'Refund and cancellation policy', `Refund and cancellation policy for the ${BRAND.name} Pro pass.`, `<h1>Refund and cancellation policy</h1><p>Last updated ${updated}.</p>
${proFree ? '<p>Pro is currently free for everyone, so no payments are being taken. This policy applies once paid passes open.</p>' : ''}
${sec('Cancellation', 'Each Pro pass is a one-time purchase of 7 or 30 days with no auto-renewal, so there is nothing to cancel. It simply ends when its time is up.')}
${sec('Refunds', `If Pro did not work for you, email ${mail} within 7 days of payment with your payment id (Razorpay: starts with pay_; Cashfree: the order id starting with pb_) and we will refund the full amount to the original payment method. Approved refunds are processed within 5–7 working days.`)}
${sec('Failed or duplicate payments', 'If money was debited but Pro was not activated, or you were charged twice, contact us with the payment id and we will activate or refund it.')}`],

    ['shipping', 'Shipping and delivery policy', `How the ${BRAND.name} Pro pass is delivered: digitally and instantly, nothing is shipped.`, `<h1>Shipping and delivery policy</h1><p>Last updated ${updated}.</p>
${sec('Nothing is shipped', `${BRAND.name} sells no physical goods. The Pro pass is a digital licence for software features on this website.`)}
${sec('Delivery time', 'The pass is activated in the same browser right after a successful payment, usually within a few seconds. A confirmation appears on screen and the payment provider sends a receipt.')}
${sec('If it does not arrive', `If your payment succeeded but Pro is not active within 15 minutes, email ${mail} with your payment id (Razorpay pay_… or Cashfree pb_…). We activate it or refund it, usually within one working day.`)}
${sec('Using another device', 'The pass lives in the browser where you bought it. To move it to another device, contact us with the payment id.')}`],

    ['contact', 'Contact', `Contact ${BRAND.name}: support, payments and feedback.`, `<h1>Contact us</h1>
${ul(contactLines)}
<p>We reply within two working days. For Pro pass questions, include your payment id (Razorpay pay_… or Cashfree pb_…).</p>
<p>Useful pages: <a href="/about">About</a> · <a href="/pricing">Pricing</a> · <a href="/refunds">Refunds</a> · <a href="/shipping">Delivery</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>`],
  ];
  for (const [slug, h, desc, inner] of pages) {
    const title = slug === 'about' ? `About ${BRAND.name}: free paper-money betting strategy simulator` : `${h} | ${BRAND.name}`;
    const head = slug === 'about' ? ldJson({ '@context': 'https://schema.org', '@type': 'AboutPage', name: h, url: abs('/about'), description: desc }) : '';
    writePage(`/${slug}`, withAds(articlePage(title, desc, `/${slug}`, inner, head)));
    routes.push(`/${slug}`);
  }
  if (!email) console.warn('prerender: VITE_CONTACT_EMAIL is not set; the policy pages show a placeholder.');
}

// ── Strategy JSON docs for people and AI assistants, generated from the engine's own tables ──
{
  // Bundle with esbuild: the docs import the real engine (actions, game capabilities), not a copy.
  const cache = path.resolve('node_modules/.cache/paperbet');
  fs.mkdirSync(cache, { recursive: true });
  const outfile = path.join(cache, 'strategyDocs.mjs');
  await esbuild({ entryPoints: ['src/content/strategyDocs.ts'], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error' });
  const docs = await import(`${pathToFileURL(outfile).href}?t=${Date.now()}`);
  const site = siteUrl || 'https://paperbet.games';
  const md = docs.strategyDocsMarkdown(site);

  // Small Markdown → HTML for the subset the docs use (headings, lists, tables, code, links, bold, italics).
  const inline = (t) => esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+|\/[^)\s]*)\)/g, (_, a, h) => `<a href="${h}">${a}</a>`)
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, (_, pre, u) => `${pre}<a href="${u}">${u}</a>`);
  const mdToHtml = (src) => {
    const out = [];
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.startsWith('```')) {
        const buf = [];
        while (++i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i]);
        out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`);
      } else if (/^#{1,3} /.test(l)) {
        const n = l.match(/^#+/)[0].length;
        const text = l.slice(n + 1);
        const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        out.push(`<h${n} id="${id}">${inline(text)}</h${n}>`);
      } else if (l.startsWith('|')) {
        const rows = [];
        while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
        i--;
        const cells = (r) => r.slice(1, -1).split(' | ').map((c) => c.trim());
        out.push(`<div class="tw"><table><thead><tr>${cells(rows[0]).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      } else if (/^\s*(-|\d+\.) /.test(l)) {
        const ordered = /^\d+\./.test(l.trim());
        const items = [];
        while (i < lines.length && /^\s*(-|\d+\.) /.test(lines[i])) {
          const sub = /^\s{2,}/.test(lines[i]);
          const txt = inline(lines[i].replace(/^\s*(-|\d+\.) /, ''));
          if (sub && items.length) items[items.length - 1] += `<ul><li>${txt}</li></ul>`;
          else items.push(txt);
          i++;
        }
        i--;
        const tag = ordered ? 'ol' : 'ul';
        out.push(`<${tag}>${items.map((x) => `<li>${x}</li>`).join('').replace(/<\/ul><\/li><li><ul>/g, '')}</${tag}>`);
      } else if (l.trim()) {
        const buf = [l];
        while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#|\||```|\s*(-|\d+\.) )/.test(lines[i + 1])) buf.push(lines[++i]);
        out.push(`<p>${inline(buf.join(' '))}</p>`);
      }
    }
    return out.join('\n');
  };

  const p = docs.DOCS_PATH;
  const title = `Strategy JSON format & AI import | ${BRAND.name}`;
  const desc = 'Write betting strategies as JSON or let ChatGPT convert one from a video, then test it in PaperBet with one link. Fields, rules, actions, games and examples.';
  const extraCss = '<style>pre{background:#15161c;border:1px solid #262833;border-radius:10px;padding:14px;overflow:auto;font-size:13px;line-height:1.5}code{font-family:ui-monospace,Consolas,monospace;font-size:.9em;color:#e6e8ec}.tw{overflow:auto}table{border-collapse:collapse;width:100%;font-size:14px;margin:12px 0}th,td{border:1px solid #262833;padding:7px 9px;text-align:left;vertical-align:top}th{background:#15161c;color:#fff}</style>';
  const inner = `<p style="font-size:14px"><a href="/strategies">Strategy guides</a> › Strategy JSON · <a href="${p}.md">Markdown</a> · <a href="/strategy.schema.json">JSON Schema</a> · <a href="/llms.txt">llms.txt</a></p>\n${mdToHtml(md)}`;
  const techLd = ldJson({ '@context': 'https://schema.org', '@type': 'TechArticle', headline: title, description: desc, url: abs(p), publisher: { '@type': 'Organization', name: BRAND.name } });
  writePage(p, withAds(articlePage(title, desc, p, inner, extraCss + '\n' + techLd + '\n' + crumbLd([[BRAND.name, '/'], ['Strategy guides', '/strategies'], ['Strategy JSON', p]]))));
  routes.push(p);
  fs.writeFileSync(path.join(dist, `${p.slice(1)}.md`), md);
  fs.writeFileSync(path.join(dist, 'strategy.schema.json'), JSON.stringify(docs.strategySchema(site), null, 2) + '\n');
  fs.writeFileSync(path.join(dist, 'llms.txt'), docs.llmsTxt(site));
}

// ads.txt: required by AdSense and most networks to sell your inventory.
if (adClient) {
  const line = `google.com, ${adClient.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`;
  const extra = (env.VITE_ADS_TXT_EXTRA || '').split('\\n').filter(Boolean);
  fs.writeFileSync(path.join(dist, 'ads.txt'), [line, ...extra].join('\n') + '\n');
}

if (siteUrl) {
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(
    path.join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      routes.map((r) => `  <url><loc>${siteUrl}${r}</loc><lastmod>${today}</lastmod></url>`).join('\n') +
      `\n</urlset>\n`
  );
  fs.appendFileSync(path.join(dist, 'robots.txt'), `\nSitemap: ${siteUrl}/sitemap.xml\n`);
  console.log(`prerender: ${routes.length} pages + sitemap for ${siteUrl}`);
} else {
  console.warn(`prerender: ${routes.length} pages written. Set SITE_URL to add canonical tags and sitemap.xml.`);
}
