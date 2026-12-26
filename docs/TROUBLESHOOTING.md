# Troubleshooting

## macOS: Python version errors or installation fails

- **Symptom:** `SyntaxError`, missing `zoneinfo` / typing errors, or pip failures when running `python3`.
- **Cause:** macOS ships with `/usr/bin/python3` (3.9.x), whereas this project targets Python **3.10+**.
- **Fix:**
  ```bash
  brew install python@3.12
  rm -rf .venv
  ./install.sh
  ```
  `install.sh` and `run.sh` automatically prefer Homebrew / python.org Python 3.10+ over the system 3.9 binary.

## Port `8810` is already in use

- **Symptom:** `OSError: [Errno 48] Address already in use` when launching.
- **Fix A (stop the existing process):**
  ```bash
  lsof -i :8810
  kill <PID>
  ```
- **Fix B (use another port):**
  ```bash
  MARKETLAB_PORT=8820 ./run.sh
  ```

## Yahoo Finance returns `HTTP 429` or empty/stale candles

- **Symptom:** Multi-asset workspaces show delayed/stale timestamps or `UNAVAILABLE` for a symbol temporarily.
- **Cause:** Yahoo Finance rate-limits repeated bursts from a single IP.
- **Fix:**
  1. Wait 1–2 minutes and refresh the workspace (avoid rapid repeated reloads).
  2. Check `GET http://127.0.0.1:8810/api/v1/data-quality` to inspect provider errors and latency.
  3. Confirm `providers/yahoo.py` still uses `UA = "Mozilla/5.0"` (already fixed in this release).

## Markets show `MARKET CLOSED`, `STALE`, or `BROKER REQUIRED`

- **Expected behavior, not a bug:**
  - `MARKET CLOSED`: Exchange session is outside regular trading hours (DST-aware session checks in `markets/sessions.py` and NSE hours/holidays).
  - `DELAYED`: Public free feed (Yahoo Finance / NSE India) rather than a live broker stream.
  - `BROKER REQUIRED`: Indian MCX futures and NSE CDS currency futures require an authorized broker feed; global spot precious metals (`XAU/USD`, etc.) are not substituted with COMEX futures.
  - `REPLAY`: You are inspecting historical replay data — live ticks are isolated until you exit replay mode.

## Charts do not render

- **Cause:** Lightweight Charts 4.2.0 is loaded from `https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js`.
- **Fix:** Verify internet connectivity or that an ad-blocker/firewall is not blocking `unpkg.com`. Reload with a hard refresh (`Cmd+Shift+R` / `Ctrl+Shift+R`).

## Layout or workspace preferences feel stuck

- **Fix:** Click **`Edit Layout` → `Reset`** inside the terminal, or clear `localStorage.removeItem("ml-term-v1")` in browser DevTools and reload.

## macOS Gatekeeper warns when double-clicking `Install.command` / `Run.command`

- **Fix:** Right-click the file → **Open** → confirm, or run `./install.sh` / `./run.sh` directly from Terminal after `chmod +x install.sh run.sh Install.command Run.command`.

## Checking health & logs

Run in a terminal while the server is running:

```bash
curl http://127.0.0.1:8810/api/v1/health
```

For bug reports, include OS, Python version (`.venv/bin/python --version`), browser version, the affected workspace, and any redacted browser console error. Never attach `data/settings.json` or broker credentials.
