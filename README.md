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
    <td><img src="docs/sierra/after-overview-dark.png" alt="After: Sierra Stock Market Terminal Dark"></td>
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
| **Preserved Core** | `app.py`, `sm/`, `sx/`, `lab/`, `web/smart.html`, `web/sector.html`, `web/lab.html` | **100% preserved** — classic views remain accessible from the sidebar or `/smart.html` |

---

## Verified Stabilization Highlights

- **Fixed blank Displacement workspace bug** caused by duplicate DOM IDs between Overview and Displacement views.
- **Fixed event listener / observer / rAF leaks** (`JSEventListeners` dropped **11,835 → 1,463**, −87.6%; DOM nodes **23,905 → 16,536**, −30.8%).
- **Fixed day-% mismatch on Stock Intelligence** (uses live day `%` instead of Yahoo's `chartPreviousClose` window start).
- **Zero console errors, zero page errors, zero failed network requests** in isolated headless Chrome CDP verification across `1280×800`, `1440×900`, `1920×1080`, `2560×1440`, and mobile `390×844`.
- **9/9 deterministic unit tests passed** for `web/quant_engine.js`.

---

## Quick Start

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

## License & Acknowledgements
MIT License — see [LICENSE](LICENSE).  
Based on and credits to **[heysanjeevv/market-lab](https://github.com/heysanjeevv/market-lab)**.
