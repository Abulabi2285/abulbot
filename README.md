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
