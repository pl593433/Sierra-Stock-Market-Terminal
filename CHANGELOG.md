# Changelog

All notable changes to **Sierra Stock Market Terminal** are documented in this file.
Versioning follows [Semantic Versioning](https://semver.org/). Note: no formal GitHub release tags have been published yet; `0.9.0-beta` reflects current open-source preview maturity.

## [Unreleased]

### Added
- Open-source engineering infrastructure: `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `ROADMAP.md`, `SUPPORT.md`, `.env.example`, `.github/` templates, CI workflow, and `docs/` engineering guides.
- Offline deterministic JS test suite moved into repository at `tests/test_quant_engine.mjs`.
- Strengthened `.gitignore` patterns (`*.key`, `*.pem`, `*.db`, `*.sqlite*`, `*.pkl`, `backups/`, `qa_*/`, `paper_journal.json`).

## [0.9.0-beta] — 2026-12-25

### Added
- **Institutional Monochrome Terminal UI** (`web/index.html`, `web/terminal.css`, `web/terminal.js`) with dark (`#0D0E10`) and light (`#F5F6F8`) themes, `Inter` + `IBM Plex Mono`, compact 44px toolbar, collapsible disclaimer, collapsible navigation rail, and circular Sierra branding (`web/sierra-logo.jpg`).
- **12 Indian Market workspaces** plus preserved classic Sector Map (`web/sector.html`), Strategy Lab (`web/lab.html`), and Smart Money view (`web/smart.html`).
- **Displacement Chart Modes A–F** (Complete, Focus, Indices Only, Sector Focus, Custom Selection, Leaders/Laggards) with zoom/pan/reset, crosshair readout, opacity/width controls, and toggleable layers.
- **Deterministic Quant Engine** (`web/quant_engine.js`): sample/pop std dev, IQR, Z-score, percentile rank, aligned interval-return Pearson correlation matrix, dual reconciled breadth (`from_open` vs `prevClose`), data quality diagnostics, OB/FVG lifecycle states, rule-based market regime tags, and collision-avoided sector rotation labels.
- **Customizable Overview layout** (`Edit Layout` drag-and-drop block reordering, visibility toggles, reset, 9 presets, schema-v2 `localStorage` persistence).
- **Additional Indian index feeds** (`sm/feed.py`): `FINNIFTY`, `MIDCPNIFTY`, and `INDIAVIX`.
- **Multi-Asset Intelligence (Phases 8–14):**
  - `markets/`: unified 73-instrument registry, canonical models, and DST-aware multi-asset session engine.
  - `providers/yahoo.py`: rate-limited, TTL-cached adapter with `exchange_age_sec` vs `receipt_age_sec`.
  - `intelligence/`: G8 equal-weight log-return Currency Strength engine, Cross-Market Pearson/Spearman correlation engine, commodity ratios, and rule-based Cross-Market Regime classifier.
  - `integration/read_only_api.py`: 17 read-only `GET /api/v1/*` endpoints + `docs/SIERRA_INTEGRATION.md`.
  - `web/multi_asset.js`: Global Forex, Commodities, Cross-Market, and Global Macro workspaces with interactive TradingView Lightweight Charts and local `sm/smc.py` overlays.
  - `tests/test_multi_asset.py`: 13 deterministic Python unit tests.
- **macOS usability:** Python 3.10+ auto-detection in `install.sh`, `/api/status` health-check in `run.sh`, executable bits, and double-click `Install.command` / `Run.command`.

### Fixed
- Duplicate DOM IDs between Overview and Displacement views leaving Market Displacement blank.
- Duplicate `#ma-smc-panel` ID blocking Commodities and Cross-Market click-to-chart views.
- Yahoo Finance `HTTP 429` caused by mismatched User-Agent header in `providers/yahoo.py`.
- `sm/smc.py` rounding precision (`prec` parameter) for 4–5 decimal Forex pairs.
- `window.mouseup`, `ResizeObserver`, and `requestAnimationFrame` leaks.
- Day-% change mismatch on Stock Intelligence (uses live day `%` instead of chart window `chartPreviousClose`).
- Missing `/favicon.ico` 404 request and mobile `390×844` header wrapping.
- RFC-4180 CSV escaping and spreadsheet formula-prefix neutralization (`=`, `+`, `-`, `@`).

### Attribution
- Built on top of [`heysanjeevv/market-lab`](https://github.com/heysanjeevv/market-lab) (MIT).
