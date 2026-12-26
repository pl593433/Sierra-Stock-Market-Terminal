# Contributing to Sierra Stock Market Terminal

Thank you for your interest in contributing! This project builds upon [heysanjeevv/market-lab](https://github.com/heysanjeevv/market-lab) and follows a strict **local-first, read-only, zero-mandatory-paid-API** philosophy.

## Core Principles

1. **Read-only only** — Do not add order placement, modification, or cancellation endpoints.
2. **No fabricated data** — Unavailable fields must remain `None` / `null` / `N/A`, never replaced with `0` or simulated values.
3. **No mandatory paid APIs or LLM dependencies** — Core analytics and calculations must remain deterministic and runnable locally.
4. **Preserve upstream credit** — Maintain attribution to `heysanjeevv/market-lab` and third-party libraries.
5. **Privacy first** — Never commit `data/`, `.venv/`, API keys, broker credentials, journals, or personal screenshots.

## Development Setup

```bash
git clone https://github.com/pl593433/Sierra-Stock-Market-Terminal.git
cd Sierra-Stock-Market-Terminal
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

Start the local server:

```bash
.venv/bin/python -u app.py
# Opens at http://127.0.0.1:8810
```

## Running Offline Tests & Checks

Every pull request should pass all offline checks (no network or broker account required):

```bash
# Python deterministic unit tests
.venv/bin/python -B -m unittest tests/test_multi_asset.py -v

# Python syntax compile check
.venv/bin/python -m py_compile app.py sm/*.py sx/*.py lab/*.py markets/*.py providers/*.py intelligence/*.py integration/*.py

# JavaScript deterministic unit tests & syntax checks
node tests/test_quant_engine.mjs
node --check web/quant_engine.js
node --check web/terminal.js
node --check web/multi_asset.js
```

## Pull Request Workflow

1. Fork the repository and create a topic branch (`git checkout -b fix/short-description` or `feat/short-description`).
2. Keep changes focused and minimal; avoid mixing unrelated refactors with bug fixes.
3. Add or update deterministic unit tests for calculation changes.
4. Document any new `/api/v1/*` endpoints or configuration options.
5. Ensure no secrets, `data/`, or `.venv/` files are included in `git status`.
6. Open a Pull Request describing **what changed**, **why**, **how it was tested**, and **any limitations** (e.g., whether live market hours were tested).

## Good First Contribution Areas

- Collision-free label placement at `breadth = 0%` on the Sector Rotation matrix.
- Custom workspace preset create/rename/delete UI controls in Settings.
- Extended Smart Money Scanner filter dropdowns (Z-score, RS vs NIFTY, OB/FVG lifecycle).
- Additional deterministic unit tests for `sm/smc.py` and `markets/sessions.py` DST transitions.
- Accessibility audits (ARIA labels, contrast checks, keyboard navigation).
