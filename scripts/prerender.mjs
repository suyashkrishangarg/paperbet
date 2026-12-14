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
const useAdsense = adProviders.includes('adsense') && Boolean(adClient);
const aadsUnit = (k) => (env[`VITE_AADS_UNIT_${k}`] || env.VITE_AADS_UNIT || '').trim();
const adMarkup = (name) => {
  const k = name.toUpperCase().replace(/-/g, '_');
  const label = '<div style="font-size:10px;letter-spacing:.08em;text-transform:uppercase;opacity:.6;text-align:center">Advertisement</div>';
  for (const prov of adProviders) {
    if (prov === 'adsense' && adClient && env[`VITE_AD_SLOT_${k}`])
      return `<div class="ad-slot">${label}<ins class="adsbygoogle" style="display:block;min-height:250px" data-ad-client="${adClient}" data-ad-slot="${env[`VITE_AD_SLOT_${k}`]}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`;
    if (prov === 'aads' && /^\d+$/.test(aadsUnit(k)))
      return `<div class="ad-slot">${label}<iframe title="Advertisement" data-aa="${aadsUnit(k)}" src="https://acceptable.a-ads.com/${aadsUnit(k)}/?size=Adaptive" loading="lazy" scrolling="no" style="border:0;padding:0;width:100%;max-width:728px;height:250px;overflow:hidden;background:transparent;display:block;margin:auto"></iframe></div>`;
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
<p><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/contact">Contact</a></p></main>`;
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
.ad-slot{margin:24px 0}footer{max-width:820px;margin:0 auto;padding:20px;font-size:13px;color:#7d8090;border-top:1px solid #262833}
</style>
<!--ads-head-->
</head><body><header><a class="logo" href="/">Paper<b>Bet</b></a><nav class="top-nav" aria-label="Main"><a href="/">Games</a><a href="/strategies">Strategy guides</a><a href="/docs/strategy-json">AI docs</a><a class="btn" href="/dice">Open simulator</a></nav></header>
<main>${inner}</main>
<footer>${BRAND.name} is a free simulator that uses paper money only. Nothing can be bought, won or withdrawn. No betting strategy beats the house edge. 18+. · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/refunds">Refunds</a> · <a href="/contact">Contact</a> · <a href="/strategies">Strategy guides</a> · <a href="/docs/strategy-json">Strategy JSON / AI import</a></footer>
</body></html>`;

for (const a of STRATEGY_ARTICLES) {
  const p = `/strategies/${a.slug}`;
  const inner = `<p><a href="/strategies">Strategy guides</a> › ${esc(a.name)}</p><h1>${esc(a.title)}</h1><p>${esc(a.description)}</p>
<!--ad:article-top-->
${a.sections.map((s) => `<h2>${esc(s.h)}</h2>${s.p.map((x) => `<p>${esc(x)}</p>`).join('')}`).join('\n')}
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
  const title = `Betting Strategy Guides & Simulators – Martingale, Paroli, D'Alembert | ${BRAND.name}`;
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

// Privacy policy (required by AdSense and most ad networks)
{
  const sec = (h, ...ps) => `<h2>${h}</h2>${ps.map((x) => `<p>${x}</p>`).join('')}`;
  const inner = `<h1>Privacy policy</h1><p>Last updated ${new Date().toISOString().slice(0, 10)}.</p>
${sec('What ${BRAND.name} is', `${BRAND.name} is a free simulator that uses paper money only. Nothing can be bought, won or withdrawn.`)}
${sec('Data stored on your device', 'Your paper balance, settings, strategies and bet history are saved in your browser\'s local storage. They are not sent to us. Clearing your browser data deletes them.')}
${sec('Advertising and cookies', 'We show ads from third-party networks such as A-ADS and Google AdSense. These providers may use cookies, device identifiers and similar technologies to serve and measure ads, including personalised ads based on your visits to this and other sites.', 'Google\'s use of advertising cookies lets it and its partners serve ads based on your visits. You can opt out of personalised advertising at <a href="https://adssettings.google.com">Google Ads Settings</a> or <a href="https://www.aboutads.info">www.aboutads.info</a>. Where the law requires it (for example in the EU and UK), we ask for your consent first.')}
${sec('Analytics', 'We may use privacy-friendly, aggregate analytics to count visits and improve the site.')}
${sec('Children', `${BRAND.name} is intended for adults (18+) and is not directed at children.`)}
${sec('Contact', 'Questions about this policy can be sent through the contact details on the site.')}`;
  writePage('/privacy', withAds(articlePage(`Privacy policy | ${BRAND.name}`, `How ${BRAND.name} handles data, cookies and advertising.`, '/privacy', inner, '')));
  routes.push('/privacy');
}

// Terms, refunds and contact pages (needed for Razorpay website verification)
{
  const email = env.VITE_CONTACT_EMAIL || '';
  const mail = email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : '<b>[set VITE_CONTACT_EMAIL]</b>';
  const price = Number(process.env.PASS_PRICE_PAISE || env.VITE_PASS_PRICE_PAISE || 4900) / 100;
  const days = Number(process.env.PASS_DAYS || env.VITE_PASS_DAYS || 30);
  const sec = (h, ...ps) => `<h2>${h}</h2>${ps.map((x) => `<p>${x}</p>`).join('')}`;
  const pages = [
    ['terms', 'Terms of use', `<h1>Terms of use</h1>
${sec('The service', `${BRAND.name} is a free betting-strategy simulator that uses paper money only. Paper balances have no monetary value and cannot be bought, sold, transferred, won or withdrawn. ${BRAND.name} is not a gambling service and does not accept wagers.`)}
${sec('Eligibility', 'You must be 18 or older to use the site.')}
${sec('Pro pass', `The Pro pass costs ₹${price} and unlocks software features (advanced strategy rules, larger backtests, no ads) for ${days} days from the date of payment. It is a one-time payment and does not renew automatically. It never adds paper balance or any other value. A free timed unlock is also available by watching a rewarded ad.`)}
${sec('No advice', 'Simulations are for education. Past or simulated results do not predict future outcomes, and no betting strategy overcomes the house edge. Nothing on the site is financial or gambling advice.')}
${sec('Acceptable use', 'Do not attempt to disrupt the service, abuse the payment system, or resell access.')}
${sec('Liability', `The service is provided as is. To the extent the law allows, ${BRAND.name} is not liable for indirect losses arising from its use.`)}
${sec('Contact', `Questions: ${mail}.`)}`],
    ['refunds', 'Refund and cancellation policy', `<h1>Refund and cancellation policy</h1>
${sec('Cancellation', `The Pro pass is a one-time ${days}-day purchase with no auto-renewal, so there is nothing to cancel. It simply ends after ${days} days.`)}
${sec('Refunds', `If Pro did not work for you, email ${mail} within 7 days of payment with your Razorpay payment id (starts with pay_) and we will refund the full amount to the original payment method. Approved refunds are processed within 5–7 working days.`)}
${sec('Failed or duplicate payments', 'If money was debited but Pro was not activated, or you were charged twice, contact us with the payment id and we will activate or refund it.')}`],
    ['contact', 'Contact', `<h1>Contact</h1><p>Email: ${mail}</p><p>For Pro pass questions, include your Razorpay payment id (starts with pay_).</p>`],
  ];
  for (const [slug, title, inner] of pages) {
    writePage(`/${slug}`, withAds(articlePage(`${title} | ${BRAND.name}`, `${title} for ${BRAND.name}.`, `/${slug}`, inner, '')));
    routes.push(`/${slug}`);
  }
  if (!email) console.warn('prerender: VITE_CONTACT_EMAIL is not set; the terms/refunds/contact pages show a placeholder.');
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
  writePage(p, articlePage(title, desc, p, inner, extraCss + '\n' + techLd + '\n' + crumbLd([[BRAND.name, '/'], ['Strategy guides', '/strategies'], ['Strategy JSON', p]])).replace('<!--ads-head-->', ''));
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
