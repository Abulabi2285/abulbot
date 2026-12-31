# Abul AI Bot — NSE Desk

This repository contains the existing NSE Desk application and its Cloudflare relay.

## Files

- `index.html` — the NSE Desk v140 single-page application.
- `cloudflare-worker.js` — restricted NSE data relay, Gemini bridge, and optional cloud Journal API.
- `_headers` — baseline security headers for static hosting.

## Deploy the app

The app is static. Connect this repository to Cloudflare Pages and use:
- Framework preset: **None**
- Build command: leave blank
- Build output directory: **.**
- Root directory: **/**

Every push to `main` can then trigger a Pages deployment. The public Pages URL is the app URL.

## Deploy the Cloudflare Worker

1. In Cloudflare, open **Workers & Pages** and create a Worker.
2. Paste the complete contents of `cloudflare-worker.js` into the Worker editor and deploy.
3. Open the Worker **Settings → Bindings** and add a **D1 database** binding named exactly `JOURNAL`. Create a D1 database if you do not already have one.
4. Under **Settings → Variables and Secrets**, add a secret named exactly `JOURNAL_KEY`. Choose a private value of at least 8 characters. Do not put this value in GitHub or in this README.
5. Deploy again after adding the binding and secret.

The Worker creates its Journal table automatically on first use. The database binding name and secret name are case-sensitive.

## Connect NSE Desk

In the app, open **Connection**. Enter the Worker URL followed by `/` and the same secret value used for `JOURNAL_KEY`, for example:

`https://your-worker.your-subdomain.workers.dev/your-private-secret`

The app removes the secret path from the saved relay URL and uses the secret only for Journal requests. Keep the full URL private. NSE relay requests are restricted to a fixed allowlist of market-data and news hosts; the Worker does not accept arbitrary proxy destinations.

## Gemini

The Gemini API key is entered in the app's own AI settings and is sent to Google's Generative Language API. The Worker bridge is available as a fallback for browsers that block direct Gemini requests. Never commit API keys, journal secrets, exports, or account credentials to this repository.

## Important

- NSE and other upstream sources can rate-limit or change their endpoints. A successful deployment does not guarantee uninterrupted market data.
- This app provides research and analysis tools, not broker execution. Verify prices and calculations before making a trading decision.
- Test the Worker connection and Journal sync from the app after deployment.


## Abul AI Strategy Centre

The new **AI Strategy** tab opens `strategy.html` and uses `strategy-engine.js` for deterministic technical scoring, validation gates, ATR-based position sizing, and a basic historical backtest.

### Supported workflows
- **Intraday:** upload 5-minute or 15-minute OHLCV candles.
- **Swing:** upload daily OHLCV candles.
- **Universe:** enter any NSE stock, NIFTY or BANKNIFTY symbol for analysis context; the uploaded candle file must match the selected symbol and timeframe.
- **Evidence:** provide broad-market change/breadth, optional derivatives confirmation and event-risk status.
- **Risk:** default risk budget is 0.5% of capital per trade; user can adjust it. Quantity is capped by both risk budget and exposure limit.
- **Backtest:** uses the same basic signal rules on the uploaded history. It is a research approximation, not a broker-grade simulator; slippage, fees, taxes, dividends, survivorship bias and intrabar execution uncertainty are not modeled.

### CSV format

Required columns: `open,high,low,close,volume`; optional `timestamp`. One row per candle, chronological. Use real, correctly adjusted data. Intraday and daily files must not be mixed.

### Important data and signal limitations

The Strategy Centre does not claim to fetch live NSE candles by itself. It requires a user-supplied OHLCV file and explicit market context; missing or stale inputs force **WAIT**. Options confirmation and event-risk flags are manual inputs in this initial release, not independently verified feeds. No orders are sent to a broker. Validate calculations and backtests against trusted data before relying on them.


## Product blueprint and current implementation status

Abul AI is designed as a stock-first NSE research platform with two separate trading engines and one shared risk system. It is not an automated order execution system.

### Product areas

1. **Command Center** — daily regime, ranked candidates, alerts and market summary.
2. **Market Intelligence** — NIFTY benchmarks, breadth, volatility and sector rotation.
3. **Smart Stock Scanner** — ranked NSE equity universe with liquidity and data-quality gates.
4. **Intraday Engine** — 5-minute/15-minute opening-range breakout, retest and VWAP confirmation.
5. **Swing Engine** — daily 50/200-day trend, weekly trend confirmation, consolidation breakout/retest and pullback.
6. **Technical Analyzer** — trend, momentum, ATR, VWAP and price structure.
7. **F&O Intelligence** — stock derivatives context; index options are not the initial trading focus.
8. **News Intelligence** — announcements, earnings and event-risk checks.
9. **AI Trading Analyst** — explains deterministic engine outputs; must not invent prices, signals or probabilities.
10. **Risk & Trade Planner** — position sizing, stop/target, aggregate exposure and daily loss limits.
11. **Journal & Analytics** — persistent trades, outcomes and performance.
12. **Backtesting Lab** — historical replay, expectancy, average R, drawdown and cost-aware analysis.

Existing Heatmap, Options, Patterns, News, FII/DII, Journal, My List and Gemini features remain in the original NSE Desk app. The AI Strategy page is an additional tab, not a replacement for those modules.

### Trading rules implemented in the strategy engine

- Intraday: first 15 minutes define the opening range (three 5-minute candles, or the first 15-minute candle); require a subsequent breakout and retest, VWAP alignment, relative volume confirmation, fresh data and market-regime confirmation.
- Swing: require at least 210 daily candles, 50 weekly candles, daily 50/200-day alignment, weekly trend confirmation, volume confirmation and a valid structural stop.
- Market regime: requires both benchmark trend and breadth. Missing inputs produce UNKNOWN and block new recommendations.
- Score weights are strategy-specific and transparent. Event risk is a negative score factor and a hard gate.
- Risk controls default to 0.5% capital risk per trade, 1.5% aggregate open risk and 1% intraday daily loss stop. These are configurable starting safeguards, not optimized settings.
- Intraday volume confirmation uses a same-time historical baseline when loaded from the connected NSE candle service. CSV testing can supply \`timeOfDayVolumeBaseline\`.
- Backtesting refuses to synthesize missing index regime data. Each row must contain point-in-time \`indexTrend\` (bull/bear/mixed) and \`breadth\` (0–1). Swing weekly trend is aggregated from past daily bars during replay to avoid using future weekly candles.

### CSV format

Daily/intraday CSV required columns: \`open,high,low,close,volume\`. Optional columns: \`timestamp,indexTrend,breadth,vix,timeOfDayVolumeBaseline\`. For historical backtests, indexTrend and breadth are required for every row. For intraday backtests, provide the time-of-day volume baseline. For swing signal analysis, provide a separate weekly CSV with at least 50 rows.

### Known limitations / release gates

- The scanner currently scans a user-entered list of up to 20 symbols, not the complete NSE universe. Full-universe scanning needs a licensed symbol master, tradability filters, throughput controls and a licensed data feed.
- Market breadth and sector relative strength still need verified automatic feeds; they are user inputs at this stage.
- Options confirmation and event/news risk are not yet automatically joined to each stock candidate.
- Bid/ask spread is not yet available from the current candle feed; a missing per-symbol spread is a hard WAIT gate. The scanner intentionally does not reuse one stock's spread across other symbols.
- Gemini explanation is not yet wired to the structured strategy report. The current strategy calculations remain deterministic.
- The basic backtest is an approximation. It still requires complete point-in-time data, realistic fees/taxes/slippage, corporate actions, a survivorship-safe universe and out-of-sample testing.
- Cloudflare Worker authentication, rate limiting, API-secret handling and backup encryption remain required Phase 1 security work.
- Cloudflare Pages deployment and live end-to-end NSE verification have not been completed by this code commit.

Do not describe a module as live-validated merely because its page loads or its JavaScript tests pass. The release gate is source verification, calculation tests, data-source reconciliation, paper trading and end-to-end testing.


## Secured relay setup (required before the next deployment)

The Worker now requires a shared relay secret on every POST route, including NSE proxy, Journal, Gemini proxy and Cloudflare AI.

1. In Cloudflare Worker **Settings → Variables and Secrets**, add a secret named \`RELAY_KEY\` with a randomly generated value of at least 32 characters.
2. Set \`JOURNAL_KEY\` to the same value if cloud Journal sync is enabled. The app takes the secret from the path segment in the Worker address, for example \`https://your-worker.workers.dev/YOUR_LONG_SECRET\`; it strips the secret from the saved address and sends it in the \`X-NSE-Desk-Key\` header.
3. Add the Cloudflare Workers AI binding named \`AI\` if you want the existing Gemini/AI assistant's Cloudflare model fallback to work.
4. Optionally set \`APP_ORIGIN\` to the exact deployed Pages origin. Requests with a different browser Origin are rejected.
5. Optionally configure a Cloudflare rate-limiting binding named \`RELAY_LIMITER\`; the Worker applies it by client IP. Without this binding, shared-secret authentication still applies, but rate limiting is not active.
6. Update the Worker with the current \`cloudflare-worker.js\` and deploy it. The static site must also be redeployed so it sends the new header.

The application now excludes \`nd-relay-key\`, \`nd-gem\` and \`jr-cloud\` from the portable backup export/import. The relay secret is kept in browser local storage for this single-user app and is excluded from portable backups; it is still accessible to same-origin browser code, so this is a shared-secret gate rather than per-user identity authentication. The existing direct-Gemini feature continues to keep its Gemini key in browser local storage; that key is excluded from portable backups but is not server-side protected in this version. Never commit either key to GitHub.

**Important:** the Worker code has been updated in GitHub, but it has not been deployed to your Cloudflare account or tested against your live Pages origin in this session. Do not rely on the relay until these secrets and bindings are configured and the deployed endpoints are verified.
