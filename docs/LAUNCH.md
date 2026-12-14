# PaperBet launch guide: deploy, ads, SEO, marketing

## 1. Deploy (Cloudflare Pages, free)

The site is fully static. The CDN serves everything and backtests run in each visitor's browser, so 2–5k concurrent users costs ₹0.

1. Buy the domain (Cloudflare Registrar sells at cost, or use the registrar you picked).
2. Push this folder to a private GitHub repo.
3. In Cloudflare, go to **Workers & Pages → Create → Pages → Connect to Git** and pick the repo.
   - Build command: `npm run build`
   - Output directory: `dist`
   - Environment variables: copy the ones you need from `.env.example`. At minimum set `SITE_URL=https://yourdomain`.
4. Open **Custom domains** and add your domain. HTTPS is set up automatically.
5. Every push to `main` redeploys. When you change any env var, trigger a new deployment, because the values are baked in at build time.

If you don't want to use Git, run `npm run build` and then `npx wrangler pages deploy dist`.

## 2. Search engines (first week)

1. **Google Search Console**:
   - Add the domain property and verify it with the DNS record (Cloudflare adds it in one click).
   - Submit `https://yourdomain/sitemap.xml`.
   - Use **URL inspection → Request indexing** on `/`, `/dice`, `/crash`, `/mines` and `/strategies/martingale`.
2. **Bing Webmaster Tools**: import the site from Search Console. Bing also feeds DuckDuckGo and ChatGPT search.
3. Check a page with Google's Rich Results Test. Game pages carry FAQ and breadcrumb data; strategy pages carry Article, FAQ and breadcrumb data.

### What is already built in

- **25 pre-rendered pages:**
  - home
  - 18 game pages
  - 5 strategy articles (Martingale, Paroli, D'Alembert, flat betting, stop-loss/take-profit)
  - `/strategies` index
- **Per page:** its own title, description, canonical URL, Open Graph image (`/og.png`), JSON-LD structured data and real text content.
- **Each game page:** a how-to-play section, odds, strategies to test and an FAQ. The text is shown in the app and also sits in the raw HTML for crawlers.
- **Site files:** `sitemap.xml`, `robots.txt` and `ads.txt` are generated at build time.

### What grows traffic from here

- **More strategy articles:** each is one entry in `src/content/guides.ts` (`STRATEGY_ARTICLES`). Target real searches:
  - "dice strategy for small balance"
  - "best mines strategy"
  - "crash 2x strategy"
  - "is martingale profitable"
  - "plinko strategy"
  - "keno how many numbers"
- **Backtest numbers in each article:** add a real result, for example "Martingale busted 63/100 seeds before 10k bets". Unique data like that is what earns links.
- **Get linked:** answer questions on Reddit and Quora with a link to the matching article, not to the homepage.

## 3. Ads

### How it works in the code

- `src/ads/config.ts` reads env vars; `src/ads/AdSlot.tsx` renders the ad slots.
- With no env vars set there are no ads and no empty boxes.
- Add `?adpreview` to any URL to see every placement as a labelled box.

| Placement | Where | Size (desktop / mobile) |
|---|---|---|
| `lobby-top` | above the games grid | 728×90 / 320×100 |
| `lobby-mid` | below the live bets feed | 728×90 / 300×250 |
| `game-below` | directly under every game board | 728×90 / 320×100 |
| `guide-side` | beside the game guide | 300×250 |
| `guide-bottom` | end of the game guide | 728×90 / 300×250 |
| `mobile-anchor` | sticky bottom bar on phones, dismissible | 320×50 |
| `article-top`, `article-mid`, `article-bottom` | strategy articles | responsive |

That is 6 placements in the app (up to 4 on one game page), plus 3 in each article. Every slot reserves its size, so the page doesn't jump, and loads only when scrolled near, so the game stays fast.

### Why not more ads

Packing in more ads earns *less*, for three reasons:

- **Chrome blocks ads on the whole site** if it fails the Better Ads Standards. Failing includes:
  - pop-ups
  - ads covering more than 30% of a phone screen
  - countdown interstitials
  - sticky ads larger than 30% of the screen
  - flashing ads
  - auto-playing video with sound
- **Google demotes pages** with intrusive interstitials or ad-heavy layouts above the fold, which costs you the SEO traffic.
- **Ad networks pay by viewability and engagement.** More, smaller-value slots lower your per-ad rate (RPM), and AdSense can limit or ban accounts for "excessive ads" or accidental clicks.

The current layout is close to the most you can run safely. To earn more, add **AdSense Auto ads**: turn on anchor and vignette ads in the AdSense dashboard. Google places those within its own limits.

### Which network

0. **A-ADS (running now, no approval):** sign up at aads.com with an email, create an ad unit for `paperbet.games`
   (size **Adaptive**), and tick **Gambling** (plus Adult and Risky) under the content types to block.
   - Set `VITE_AD_PROVIDER=aads` and `VITE_AADS_UNIT=<unit id>`; one unit fills every placement.
     `VITE_AADS_UNIT_<PLACEMENT>` gives a placement its own unit if you want per-slot stats.
   - Pays in Bitcoin (Lightning has no minimum). Earnings are small; it keeps the slots filled until AdSense.
   - When AdSense is approved, use `VITE_AD_PROVIDER=adsense,aads`: AdSense fills every placement that has a
     `VITE_AD_SLOT_*` id and A-ADS fills the rest, so you can move slots over one at a time.
1. **Google AdSense:** apply first. You need the live domain, the content pages (done) and a privacy policy page.
   - Approval is not guaranteed. Google restricts gambling-related content, and a betting simulator can be refused.
   - The disclaimers ("paper money only, nothing can be won or withdrawn") help.
   - Setup:
     - Set `VITE_AD_PROVIDER=adsense` and `VITE_ADSENSE_CLIENT=ca-pub-…`.
     - Create one display ad unit per placement and put its id in `VITE_AD_SLOT_<PLACEMENT>`.
     - `ads.txt` is generated for you.
   - For EU/UK visitors, turn on AdSense **Privacy & messaging** (GDPR consent). Google requires a certified consent tool there.
2. **If AdSense refuses:** Ezoic, Adsterra (banners only), or crypto-audience networks such as Bitmedia, Coinzilla or A-ADS.
   - Use `VITE_AD_PROVIDER=html` and paste each zone's snippet into `VITE_AD_HTML_<PLACEMENT>`.
   - Add the network's `ads.txt` lines in `VITE_ADS_TXT_EXTRA`.
   - **Avoid pop-unders and "direct link" ads.** They pay well briefly, then Chrome warnings and lost trust kill the traffic.

### Legal: block real-money gambling ads

- India's Promotion and Regulation of Online Gaming Act, 2025 bans advertising online money games, and that can include sites that carry the ads.
- Crypto ad networks mostly sell crypto casino ads.
- In every network:
  - Block gambling/betting/casino ad categories.
  - Block known casino advertisers.
  - Re-check the ads you see every week.
- Never run Stake affiliate links, and never let paper money be bought or cashed out.

### Rewarded ads and the Pro pass (built)

**What Pro unlocks**
- Advanced strategy rules: change win chance or multiplier, switch sides, change game settings, and profit conditions other than "stop".
- Bigger backtests: up to 100 seeds, 1,000,000 bets and "to bust". Free users get 10 seeds and 100,000 bets.
- The paid pass also removes all ads.

Everything else stays free. The gates are in `src/premium/features.ts`.

**Rewarded ad: Pro for 60 minutes, ads stay on**
1. Create a Google Ad Manager account. It's free, and you can link it from AdSense.
2. Create a *Rewarded* ad unit for web and set `VITE_GAM_REWARDED_UNIT=/your-network-code/paperbet_rewarded`.
3. Without the unit, the "Watch ad" button shows as unavailable in production. In `npm run dev` or with `?adpreview` it plays a simulated 10-second ad, so you can test the flow.

**Pro pass: ₹49 for 30 days, one-time payment through Razorpay, no auto-renewal**
1. Create a Razorpay account and finish KYC.
   - Razorpay reviews your website. The build generates `/terms`, `/refunds`, `/contact` and `/privacy`; set `VITE_CONTACT_EMAIL` first.
   - Read `/refunds` before going live. It promises a full refund within 7 days; change it if you want a different policy.
2. Run `node scripts/gen-pass-keys.mjs`. In Cloudflare Pages → Settings → Variables and secrets:
   - add `PASS_SIGNING_KEY` (the private key) as an **encrypted secret**
   - add `VITE_PASS_PUBLIC_KEY` (the public key) as a normal variable
3. Add `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` as encrypted secrets. Test with `rzp_test_` keys first, then switch to live keys.
4. Optional: `PASS_PRICE_PAISE` (default 4900) and `PASS_DAYS` (default 30).
5. Redeploy. The backend is `functions/api/pass/[action].ts` (Cloudflare Pages Functions, free tier) and needs no database:
   - Razorpay's signature is checked on the server.
   - The server returns a pass token signed with your private key.
   - The browser checks the token with the public key.
   - "Restore" re-issues the pass on any device from the Razorpay payment id.

**Risks to know**
- Razorpay's policies prohibit gambling and betting businesses, and a betting simulator may get flagged in review. Describe it accurately: "a strategy simulator with no real-money play; users pay for software features only". If it's refused, try Cashfree or PhonePe PG, which have similar rules.
- Everything runs in the browser, so a determined user could patch the JavaScript to unlock Pro. At ₹49 that's an acceptable trade for a ₹0 server bill.
- Anyone who has another buyer's payment id can restore that buyer's pass. Payment ids appear only on the buyer's receipt.

## 4. Marketing (₹0 budget)

1. **Short videos: the main channel.** Screen-record backtests:
   - "I ran Martingale for 1,000,000 bets"
   - "Best Mines strategy? Tested 100 seeds"
   - "Can you beat Limbo with 1.01×?"

   Post the same clip to YouTube Shorts, Instagram Reels and TikTok, with the link in the bio and pinned comment. This topic has a big existing audience.
2. **Reddit, Discord and Telegram communities** about crypto casino originals and betting maths:
   - Post findings ("bust rate of 6 popular dice strategies"), not ads.
   - Read each community's rules first. Many ban links, so offer the tool in replies when people ask "does X strategy work?"
3. **YouTube creators** who stream Stake-style originals: offer them a free tool to test their viewers' strategies. A single mention beats months of SEO.
4. **Shareable results:** next feature worth building is a "share this backtest" image or link. Every share is free distribution.
5. **Launch posts:** Product Hunt, Indie Hackers, Hacker News "Show HN" (frame it as a provably fair maths simulator), and r/SideProject.
6. **Consistency:** two articles a week from Search Console's "queries" report. Once pages show impressions, write more on those topics.

Don't market to minors. Keep "18+, paper money only, no strategy beats the house edge" on everything, which also helps with ad-network approval.

## 5. Cloudflare settings checklist

- **SSL/TLS → Overview:** Full. **SSL/TLS → Edge Certificates:** Always Use HTTPS on.
- **Caching → Configuration → Crawler Hints:** on. Cloudflare then pings Bing, Yandex and other IndexNow engines whenever pages change.
- **Rules → Redirect Rules → template "Redirect from WWW to root":** sends www.paperbet.games to paperbet.games, so search engines see one site.
- **Workers & Pages → paperbet → Metrics:** enable Web Analytics (free and cookie-free).
- **Security → Bots:** leave Bot Fight Mode off at first; verified crawlers like Googlebot are allowed either way. If "Block AI bots" is on, turn it off if you want ChatGPT, Perplexity and similar tools to find and cite the site.
- **Email → Email Routing:** create `contact@paperbet.games` forwarding to your inbox, and use it for `VITE_CONTACT_EMAIL`. It's free.
