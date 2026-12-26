# Privacy & Data Handling

Sierra Stock Market Terminal is designed as a **local-first, read-only** desktop research tool.

## What Stays on Your Computer

All application state, market caches, and optional credentials stay inside the local project directory and your browser:

- `data/` (excluded from Git via `.gitignore`):
  - Cached intraday and historical market bars (`data/bars/`, `data/history/`, `data/days/`)
  - Cached research notes and classification metadata
  - Optional local broker configuration and tokens (`data/settings.json`)
  - Local paper/swing journal outputs (`data/paper_journal.json`, `data/swing_trades.pkl`)
- Browser `localStorage`:
  - `ml-theme` (dark/light preference)
  - `ml-term-v1` (workspace layout, presets, watchlists, alert filters)
  - `sm_watch` (classic `sector.html` watchlist)

## What Leaves Your Computer

The server only makes outbound network requests to retrieve public market data or (only if you explicitly configure one) read-only data from your chosen broker:

1. **Yahoo Finance** — delayed/public OHLC candles for Indian equities, indices, Forex pairs, global commodity futures, global indices, and US Treasury yields.
2. **NSE India** — public index constituents, quotes, F&O universe, holidays, and filings.
3. **Wikipedia & Google News RSS** — company descriptions and news headlines (when viewing company research).
4. **Browser CDN assets** — TradingView Lightweight Charts 4.2.0 (`unpkg.com`) and fonts (`fonts.googleapis.com`).
5. **Optional Broker API** — only if you enter your own keys in the local `Data` modal (stored solely in `data/settings.json`).

## What This Software Never Does

- **No telemetry or analytics:** Zero usage tracking, error-reporting beacons, or third-party trackers.
- **No order execution:** Cannot place, modify, or cancel orders with any broker.
- **No credential leakage:** `/api/v1/*` endpoints and frontend `localStorage` never expose broker keys or tokens.
- **No screenshots, microphone, camera, or LLM calls:** Deterministic engines run locally without sending your screen or data to any AI service.
- **No public network exposure by default:** Intended for local use at `http://localhost:8810`. Do not expose this server directly to the public internet without adding your own authentication and TLS reverse proxy.

## Reporting Bugs Safely

Before opening a GitHub issue or sharing logs, confirm you have removed:

- `data/settings.json` and any API keys, tokens, or client IDs
- Personal trading journals (`data/paper_journal.json`, `data/swing_trades.pkl`)
- Private screenshots showing account IDs or personal file paths

For suspected security vulnerabilities, follow [`SECURITY.md`](../SECURITY.md) instead of filing a public issue.
