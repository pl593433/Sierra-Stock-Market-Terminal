<div align="center">
  <img src="web/sierra-logo.jpg" alt="Sierra Logo" width="84" height="84" style="border-radius:50%;object-fit:cover;">
  <h1>Sierra Stock Market Terminal</h1>
  <p><strong>Institutional Monochrome NSE Market Intelligence Terminal</strong><br>
  Built on top of <a href="https://github.com/heysanjeevv/market-lab"><strong>heysanjeevv/market-lab</strong></a> — 100% local, zero paid APIs, read-only.</p>
</div>

> **Educational software — not investment advice.** Everything is computed locally on your computer from free delayed public data (Yahoo Finance & NSE India) or your own connected broker feed (read-only). This software cannot place, modify, or cancel orders. Patterns, backtests, and analytics are not recommendations. You are solely responsible for your own trades.

---

## Credits & Upstream Attribution

Huge shoutout and full credit to **[heysanjeevv / market-lab](https://github.com/heysanjeevv/market-lab)**!

**Sierra Stock Market Terminal** is directly built upon `heysanjeevv/market-lab`'s open-source NSE engine — preserving all of its original Smart Money Concept calculations (`BOS`, `CHoCH`, Order Blocks, FVGs, Liquidity Sweeps), 12 broker API adapters, historical replay system, NSE research notes, Sector Map, and Strategy/Swing Lab. If you find this project useful, please go give the [original repository](https://github.com/heysanjeevv/market-lab) a star as well!

---

## Before vs After

### Visual Comparison

<table>
  <tr>
    <th width="50%">Before (Original market-lab)</th>
    <th width="50%">After (Sierra Stock Market Terminal)</th>
  </tr>
  <tr>
    <td><img src="docs/smart-money.jpg" alt="Before: Original Market Lab UI"></td>
    <td><img src="docs/sierra/after-overview-dark.jpg" alt="After: Sierra Stock Market Terminal Dark"></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/sierra/after-overview-light.png" alt="Sierra Light Theme"><br><sub><b>Monochrome Light Theme</b> — one-click switch, semantic-only green/red/amber</sub></td>
    <td width="50%"><img src="docs/sierra/after-displacement.png" alt="Displacement Chart"><br><sub><b>Advanced Displacement Chart</b> — Modes A–F, zoom/pan/reset, crosshair, toggleable layers</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/sierra/after-quant-corr.png" alt="Quant Correlation Matrix"><br><sub><b>Quant Intelligence</b> — 11×11 Rolling Pearson return correlation matrix on aligned interval returns (plus 6 other deterministic tabs)</sub></td>
  </tr>
</table>

### What Changed (Before → After)

| Area | Before (`market-lab` original) | After (`Sierra Stock Market Terminal`) |
|---|---|---|
| **Branding & Theme** | Light/inverted-dark glass style with glow & oversized header | **Sierra monochrome design system** (`#0D0E10` dark / `#F5F6F8` light), `Inter` + `IBM Plex Mono`, circular Sierra logo & favicon, semantics only for bull/bear/warning |
| **Navigation & Layout** | Smart Money, Sector Map, and Strategy Lab stacked on one long scroll page | **Compact 44px toolbar**, collapsible disclaimer, **collapsible navigation rail** with **12 dedicated workspaces** + preserved classic Sector Map & Strategy Lab |
| **Index Intelligence Strip** | 3 indices (`NIFTY`, `BANKNIFTY`, `SENSEX`) | **6 live indices** (`NIFTY 50`, `BANK NIFTY`, `SENSEX`, `FINNIFTY`, `MIDCPNIFTY`, `INDIA VIX`) with sparklines, SMC tags & RS vs NIFTY (`sm/feed.py` updated) |
| **Data Integrity & Breadth** | Single `from_open <= 0` bear bucket (flat stocks folded into bearish); no Data Quality panel | **Dual reconciled breadth** (`Open+ / Open− / Flat` **and** `Prev-Close A/D`), **Data Quality strip** (source, session, coverage %, age, missing, dupes, invalid — no fake score), **OB/FVG lifecycle states** (`IN ZONE`, `TOUCHED`, `APPROACHING`, `ACTIVE`, `MITIGATED`) |
| **Market Regime** | Not available | Rule-based **Market Regime bar** with measurable evidence thresholds (`Broad Bullish/Bearish`, `Sector Divergence`, `Concentrated Leadership`, etc.) |
| **Displacement Chart** | Single view, fixed display | **6 Modes (A–F)**: Complete, Focus, Indices Only, Sector Focus, Custom Selection, Leaders/Laggards + zoom/pan/reset, crosshair readout, opacity/width sliders, toggleable layers |
| **Customizable Workspace** | Fixed layout | **`Edit Layout` mode** with drag-and-drop block reordering, visibility toggles, reset, **9 workspace presets**, and schema-v2 `localStorage` persistence |
| **Quant Intelligence** | Not available | Pure deterministic [`web/quant_engine.js`](web/quant_engine.js) (0 dependencies, 0 LLM calls) with **7 tabs**: Stats & Z-Score, Rolling Pearson Correlation Matrix, Relative Strength, Momentum, Volatility (non-annualized), clickable Dispersion histogram, and Methodology |
| **Sector Intelligence** | Basic chip column + separate Sector Map | Heatmap, sortable ranked table, and **4-quadrant Sector Rotation Matrix** (`Leading`, `Improving`, `Weakening`, `Lagging`) with collision-avoided labels & leader lines |
| **Scanner, Alerts & Watchlist** | Tile-only Smart Money view + short `ABHI KYA HUA` list | **Smart Money Scanner** (Table / Cards / Detailed, search, multi-filters, saved presets, RFC-4180 formula-safe CSV export), **Notification Centre** (dedup + cooldown), persistent **Watchlist** |
| **macOS Setup & Launch** | `install.sh`/`run.sh` relied on default `python3` (macOS 3.9), no `.command` launchers, non-executable | Auto-detects **Python 3.10+** (Homebrew / python.org), health-checks `/api/status` before opening browser, adds double-click **`Install.command`** & **`Run.command`** |
| **Multi-Asset Intelligence** | Indian NSE equities & indices only | **73 registered instruments** across **Global Forex** (26 pairs + DXY, G8 log-return currency strength, DST-aware session clock), **Commodities** (17 global futures + Gold/Silver, Brent/WTI, Copper/Gold ratios), **Cross-Market** (10×10 Pearson & Spearman correlation matrices + regime), and **Global Macro** (US Treasury yield curve `3M`/`10Y`/`30Y`) |
| **Forex / Commodity Charts** | NSE stock charts only | **Interactive TradingView Lightweight Charts + SMC Overlays** (`OB`, `FVG`, `BOS`/`CHoCH`, `PDH`/`PDL`/`OR`, `VWAP`, timeframes `1m`–`1D`) for **every Forex pair, Commodity future, and Cross-Market instrument** with exact decimal precision (e.g. 5 decimals for `EUR/USD`) |
| **Read-Only v1 API** | Internal endpoints only | **17 versioned read-only `GET /api/v1/*` endpoints** + [Sierra Integration Guide](docs/SIERRA_INTEGRATION.md) (`read_only: true`, `order_execution: false`) |
| **Preserved Core** | `app.py`, `sm/`, `sx/`, `lab/`, `web/smart.html`, `web/sector.html`, `web/lab.html` | **100% preserved** — classic views remain accessible from the sidebar or `/smart.html` |

---

## Multi-Asset Intelligence (Forex, Commodities, Cross-Market & Global Macro)

Strictly separates **global OTC Forex spot** from **Indian NSE CDS currency futures** (`BROKER REQUIRED`), and **COMEX/NYMEX continuous futures (USD)** from **LBMA spot precious metals** (`UNAVAILABLE` on free feed) and **Indian MCX futures (INR)** (`BROKER REQUIRED`).

<table>
  <tr>
    <td width="50%"><img src="docs/sierra/live_forex.png" alt="Global Forex Workspace"><br><sub><b>Global Forex</b> — DST-aware session clock, 19/19 G8 currency strength, 26 live/delayed pairs with exact pip sizes</sub></td>
    <td width="50%"><img src="docs/sierra/live_commodities.png" alt="Global Commodities Workspace"><br><sub><b>Commodities</b> — 17 global futures, Gold/Silver, Brent/WTI &amp; Copper/Gold ratios, explicit Spot &amp; MCX separation</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/sierra/live_crossmarket.png" alt="Cross-Market Intelligence"><br><sub><b>Cross-Market Intelligence</b> — 15-instrument board, Cross-Market Regime &amp; 10×10 Pearson/Spearman daily log-return matrix</sub></td>
    <td width="50%"><img src="docs/sierra/live_macro.png" alt="Global Macro Workspace"><br><sub><b>Global Macro</b> — Live US Treasury yields (3M, 10Y, 30Y), curve spreads &amp; official macro release links</sub></td>
  </tr>
</table>

### Interactive TradingView SMC Charts Across All Asset Classes

Click any row in **Forex**, **Commodities**, or **Cross-Market** to open its interactive candlestick chart with local `sm/smc.py` overlays (`OB`, `FVG`, `BOS`/`CHoCH`, `PDH`/`PDL`/`OR`, `VWAP`) and exact instrument decimal precision:

<table>
  <tr>
    <td width="50%"><img src="docs/sierra/chart_eurusd.png" alt="EUR/USD 15m SMC Chart"><br><sub><b>EUR/USD (15m)</b> — 5-decimal precision (`PDH 1.07193`, `PDL 1.06735`, `BOS BULLISH`)</sub></td>
    <td width="50%"><img src="docs/sierra/chart_gold.png" alt="GOLD 15m SMC Chart"><br><sub><b>COMEX GOLD (15m)</b> — `CHoCH BEARISH`, Order Blocks, FVGs &amp; PDH/PDL sweeps</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/sierra/chart_sp500.png" alt="S&amp;P 500 15m SMC Chart"><br><sub><b>S&amp;P 500 (15m)</b> — Cross-Market interactive chart with BOS/CHoCH, Order Blocks, FVGs &amp; session liquidity levels</sub></td>
  </tr>
</table>

---

## Verified Stabilization Highlights

- **Fixed blank Displacement workspace bug** caused by duplicate DOM IDs between Overview and Displacement views.
- **Fixed duplicate chart slot ID bug** across `Forex`, `Commodities`, and `Cross-Market` so click-to-chart opens cleanly inside the active workspace.
- **Fixed Yahoo Finance `HTTP 429` mismatch** in `providers/yahoo.py` (`User-Agent: Mozilla/5.0` matching `sm/market.py`).
- **Fixed `sm/smc.py` decimal precision** (`prec` parameter so Forex pairs render 5 decimals instead of rounding to `1.07`).
- **Fixed event listener / observer / rAF leaks** (`JSEventListeners` dropped **11,835 → 1,463**, −87.6%; DOM nodes **23,905 → 16,536**, −30.8%).
- **Fixed day-% mismatch on Stock Intelligence** (uses live day `%` instead of Yahoo's `chartPreviousClose` window start).
- **Zero console errors, zero page errors, zero failed network requests** in isolated headless Chrome CDP verification across `1280×800`, `1440×900`, `1920×1080`, `2560×1440`, and mobile `390×844`.
- **Unit tests passed:** **9/9** JS (`web/quant_engine.js`) + **13/13** Python (`tests/test_multi_asset.py`).

---

## Quick Start

> **Status:** `v0.9.0-beta` — local-first, read-only beta release. Requires **Python 3.10+** (macOS users: `install.sh` / `run.sh` automatically prefer Homebrew/python.org Python 3.10+ over macOS's built-in 3.9).

### macOS / Linux
```bash
git clone https://github.com/pl593433/Sierra-Stock-Market-Terminal.git
cd Sierra-Stock-Market-Terminal
chmod +x install.sh run.sh Install.command Run.command
./install.sh     # or double-click Install.command (one-time setup, ~10-20 min)
./run.sh         # or double-click Run.command (opens http://localhost:8810)
```

### Windows
1. Download ZIP and extract the folder.
2. Double-click **`install.bat`** (one-time setup, requires Python 3.10+ with *Add python.exe to PATH*).
3. Double-click **`run.bat`** to launch **`http://localhost:8810`**.

Full platform setup, upgrade, and troubleshooting steps are in [`docs/INSTALLATION.md`](docs/INSTALLATION.md) and [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md).

---

## Architecture

```mermaid
flowchart LR
  YF["Yahoo Finance\n(delayed public OHLC)"] --> BE
  NSE["NSE India\n(public indices & F&O)"] --> BE
  BRK["Optional Broker APIs\n(read-only, local keys)"] --> BE
  subgraph BE["Local Python Server (app.py :8810)"]
    CORE["sm/ · sx/ · lab/"]
    MA["markets/ · providers/ · intelligence/"]
    API["integration/read_only_api.py\n(GET /api/v1/*)"]
  end
  BE -->|"HTTP JSON & SSE"| UI["web/\n12 Workspaces + Quant + Multi-Asset\nLightweight Charts 4.2.0"]
```

- **Backend:** Python 3.10+ standard library `ThreadingHTTPServer`, `numpy`, `pandas`, `tzdata`, `websocket-client`
- **Frontend:** Vanilla HTML/CSS/JavaScript (no build step), TradingView Lightweight Charts 4.2.0, `Inter` & `IBM Plex Mono`
- **Testing:** Offline Python `unittest` (`tests/test_multi_asset.py`) and Node.js ES module tests (`tests/test_quant_engine.mjs`)
- **System Requirements:** macOS / Linux / Windows 10+, Python 3.10+, ~500 MB disk space, modern browser (Node.js optional for running JS unit tests)

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the complete module breakdown and safety invariants.

---

## Known Limitations

- Free public feeds (Yahoo Finance & NSE India) are **delayed** and subject to upstream rate limits (`HTTP 429` cooldowns).
- **Indian MCX futures** and **Indian NSE CDS currency futures** require an authorized broker feed (`BROKER REQUIRED`).
- **LBMA spot precious metals** (`XAU/USD`, `XAG/USD`, etc.) are explicitly marked `UNAVAILABLE` on the free feed and are never substituted with COMEX futures.
- Designed for **local desktop use only** (`http://localhost:8810`); not hardened for direct public internet exposure.
- Live-market intraday verification depends on active exchange trading hours; offline CI validates syntax, deterministic unit tests, secret patterns, and documentation links only.

---

## Keyboard Shortcuts
- `/` — Global symbol search
- `1`–`9` — Switch workspaces
- `A` — Notification drawer · `W` — Watchlist
- `[` — Toggle navigation rail · `T` — Dark/Light theme · `F` — Fullscreen · `Esc` — Close modals

---

## Data Sources
- **Yahoo Finance** — historical & intraday OHLC price candles (delayed public data)
- **NSE India** — index constituents, quotes, F&O universe, holidays, filings
- **Wikipedia & Google News RSS** — company summaries & headlines
- **Optional Broker APIs** — Angel One, Zerodha, Upstox, Dhan, Groww, FYERS, Kotak Neo, and more via the built-in `Data` modal (keys stored locally in `data/settings.json` only, never committed)

---

## Documentation & Community

| Guide | Purpose |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Module layout, data flow, and safety invariants |
| [`docs/INSTALLATION.md`](docs/INSTALLATION.md) | macOS, Linux, and Windows setup and upgrade instructions |
| [`docs/CONFIGURATION.md`](docs/CONFIGURATION.md) | `MARKETLAB_PORT`, `data/settings.json`, and `localStorage` keys |
| [`docs/PRIVACY.md`](docs/PRIVACY.md) | Local-first data handling and outbound request disclosure |
| [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) | Common macOS, port, rate-limit, and chart fixes |
| [`docs/SIERRA_INTEGRATION.md`](docs/SIERRA_INTEGRATION.md) | Read-only `GET /api/v1/*` contract for Sierra assistant |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | How to contribute and run offline tests |
| [`SECURITY.md`](SECURITY.md) | Responsible vulnerability reporting |
| [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) | Contributor Covenant 2.1 |
| [`CHANGELOG.md`](CHANGELOG.md) | Release history and changes (`v0.9.0-beta`) |
| [`ROADMAP.md`](ROADMAP.md) | Planned work and out-of-scope items |
| [`SUPPORT.md`](SUPPORT.md) | Where to ask questions and report issues |

---

## License & Acknowledgements
MIT License — see [LICENSE](LICENSE).  
Based on and credits to **[heysanjeevv/market-lab](https://github.com/heysanjeevv/market-lab)**.
