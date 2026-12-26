# Architecture

Sierra Stock Market Terminal is a local-first, read-only multi-asset market intelligence application built on top of [`heysanjeevv/market-lab`](https://github.com/heysanjeevv/market-lab).

It runs entirely on your computer via a Python `ThreadingHTTPServer` (`app.py`, default port `8810`) serving a vanilla HTML/CSS/JavaScript frontend with no build step and no database server.

## High-Level Data Flow

```mermaid
flowchart LR
  subgraph Sources["Public & Optional Broker Feeds"]
    YF["Yahoo Finance\n(delayed public OHLC)"]
    NSE["NSE India\n(public indices & F&O)"]
    RSS["Wikipedia & Google News RSS\n(company context)"]
    BRK["Optional Broker APIs\n(read-only, local keys)"]
  end

  subgraph Backend["Local Python Server (app.py :8810)"]
    SM["sm/\nSmart Money & Replay Engine"]
    SX["sx/\nSector Map & News Engine"]
    LAB["lab/\nStrategy & Swing Lab + Brokers"]
    MKT["markets/\nRegistry, Models & Sessions"]
    PRV["providers/yahoo.py\nMulti-Asset Adapter"]
    INT["intelligence/\nCurrency Strength & Cross-Market"]
    API["integration/read_only_api.py\nVersioned GET /api/v1/*"]
  end

  subgraph Frontend["Browser UI (web/)"]
    UI["index.html + terminal.css + terminal.js\n12 Workspaces & Edit Layout"]
    QE["quant_engine.js\nDeterministic Quant Engine"]
    MA["multi_asset.js\nForex, Commodities, Cross-Market, Macro"]
    LWC["Lightweight Charts 4.2.0\nCandlesticks & SMC Overlays"]
    CLS["Classic Views\nsmart.html · sector.html · lab.html"]
  end

  YF --> SM & SX & PRV
  NSE --> SM & SX
  RSS --> SX
  BRK --> LAB

  SM & SX & LAB --> Backend
  PRV --> MKT & INT --> API
  SM --> API

  Backend -->|"HTTP JSON & SSE"| UI
  UI --> QE & MA & LWC
  Backend --> CLS
```

## Module Breakdown

| Path | Responsibility |
|---|---|
| `app.py` | Entry point, `ThreadingHTTPServer` on `MARKETLAB_PORT` (default `8810`), static file server for `web/`, legacy JSON/SSE endpoints, and dispatch into `/api/v1/*`. |
| `sm/` | Core Smart Money tape engine (`feed.py`), Yahoo/NSE fetching (`market.py`), rule-based SMC detection (`smc.py`: `BOS`, `CHoCH`, Order Blocks, FVGs, Liquidity Sweeps with configurable decimal precision `prec`), structure helpers (`structure.py`), and isolated historical replay (`replay.py`). |
| `sx/` | Sector Map live state (`live.py`), sector universe & historical cache (`universe.py`), market helpers (`market.py`), SMC overlays (`smc.py`), structure (`structure.py`), and news/summaries (`news.py`). |
| `lab/` | Strategy & Swing Lab backtesting, feature extraction, regime/gap analysis, broker adapters (`brokers.py`), and local settings management (`prices.py` → `data/settings.json`). |
| `markets/` | Multi-asset canonical registry (`registry.py`, 73 registered instruments), normalized data models (`models.py`), and DST-aware session profiles (`sessions.py`). |
| `providers/` | Multi-asset Yahoo Finance adapter (`yahoo.py`) using `User-Agent: Mozilla/5.0` and explicit freshness/error reporting. |
| `intelligence/` | Equal-weight log-return G8 currency strength (`currency_strength.py`) and cross-market Pearson/Spearman correlation matrices & rule-based regime (`cross_market.py`). |
| `integration/` | Read-only versioned REST API (`read_only_api.py`) serving 17 `GET /api/v1/*` endpoints for external tools such as the Sierra assistant. See [`SIERRA_INTEGRATION.md`](SIERRA_INTEGRATION.md). |
| `web/` | Monochrome terminal UI (`index.html`, `terminal.css`, `terminal.js`), pure deterministic quantitative engine (`quant_engine.js`), multi-asset views & scoped chart slots (`multi_asset.js`), plus preserved classic modules (`smart.html`, `sector.html`, `lab.html`). |
| `tests/` | Offline unit tests: `test_multi_asset.py` (Python `unittest`) and `test_quant_engine.mjs` (Node.js ES module tests). |

## Design & Safety Invariants

1. **Read-only by design:** No order placement, modification, or cancellation endpoints exist anywhere in the codebase.
2. **Deterministic calculations:** Smart Money structures, market breadth, market regime, currency strength, and quantitative metrics run locally with zero LLM calls and zero paid APIs.
3. **Explicit asset separation:** Global OTC Forex spot, Indian NSE CDS currency futures, COMEX/NYMEX continuous futures (USD), LBMA spot metals, and Indian MCX futures (INR) maintain distinct canonical IDs and availability labels.
4. **Honest freshness & missing data:** Unavailable values are never silently coerced to zero. The UI distinguishes `LIVE`, `DELAYED`, `STALE`, `MARKET CLOSED`, `REPLAY`, and `UNAVAILABLE`.
5. **Local persistence only:** Runtime caches and optional broker keys stay inside `data/` (gitignored). UI preferences stay in browser `localStorage`.

## Runtime Storage

- `data/` (gitignored): Cached intraday bars, historical series, research notes, holiday calendar, optional local broker configuration (`data/settings.json`), and paper/swing journal outputs.
- Browser `localStorage`:
  - `ml-theme`: `"dark"` or `"light"`
  - `ml-term-v1`: Terminal workspace layout, presets, watchlists, alert settings, and scanner preferences (schema-versioned).
  - `sm_watch`: Watchlist shared by the classic `sector.html` view.
