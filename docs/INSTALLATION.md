# Installation

## System Requirements

- **Operating System:** macOS (Intel or Apple Silicon), Linux, or Windows 10/11.
- **Python:** **3.10 or newer** (tested locally with Python 3.12 via Homebrew on macOS).
  > On macOS, `/usr/bin/python3` is typically Python 3.9.6. The provided `install.sh` / `run.sh` scripts automatically search for Python 3.10+ (Homebrew / python.org).
- **Disk Space:** ~500 MB for `.venv` + Python packages and local historical market caches in `data/`.
- **Internet Access:** Required on first launch to install Python packages and fetch free public market data (Yahoo Finance / NSE India). Optional if running offline unit tests.
- **Browser:** Any modern Chromium, Safari, or Firefox browser.
- **Node.js (optional, developers only):** Needed only to run `tests/test_quant_engine.mjs` and JS syntax checks (tested with Node v24.16.0).

## Python Dependencies

Declared in [`requirements.txt`](../requirements.txt):

- `numpy`
- `pandas`
- `tzdata`
- `websocket-client`

Frontend chart rendering loads **TradingView Lightweight Charts 4.2.0** from `unpkg.com` and fonts (`Inter`, `IBM Plex Mono`, `JetBrains Mono`, `Barlow Condensed`) from Google Fonts.

## macOS

### Option A — Double-click launchers

1. Clone or download and extract the repository.
2. Make scripts executable once if downloaded via `git clone`:
   ```bash
   chmod +x install.sh run.sh Install.command Run.command
   ```
3. Double-click **`Install.command`** (creates `.venv`, installs dependencies, and performs initial setup).
4. Double-click **`Run.command`** (starts the local server and opens `http://localhost:8810`).

### Option B — Terminal

```bash
git clone https://github.com/pl593433/Sierra-Stock-Market-Terminal.git
cd Sierra-Stock-Market-Terminal
chmod +x install.sh run.sh Install.command Run.command
./install.sh
./run.sh
```

If Python 3.10+ is not found on macOS:

```bash
brew install python@3.12
```

Then re-run `./install.sh`.

## Linux

```bash
git clone https://github.com/pl593433/Sierra-Stock-Market-Terminal.git
cd Sierra-Stock-Market-Terminal
chmod +x install.sh run.sh
./install.sh
./run.sh
```

Make sure the `python3-venv` system package is installed if your distribution packages it separately (for example `sudo apt install python3-venv`).

## Windows

1. Download or clone the repository.
2. Install **Python 3.10+** from python.org with **Add python.exe to PATH** enabled.
3. Double-click **`install.bat`** (one-time setup).
4. Double-click **`run.bat`** to start the server and open `http://localhost:8810`.

## Verifying Your Installation

### Offline automated checks

```bash
.venv/bin/python -B -m unittest tests/test_multi_asset.py -v
node tests/test_quant_engine.mjs   # optional, requires Node.js
```

### Runtime check

With `./run.sh` (or `Run.command` / `run.bat`) running, open:

- Terminal UI: `http://localhost:8810`
- Read-only health endpoint: `http://127.0.0.1:8810/api/v1/health`

A healthy response returns JSON containing `"read_only": true` and `"order_execution": false`.

## Upgrading

1. Back up `data/settings.json` (only if you configured optional local broker keys).
2. Pull the latest changes (`git pull`) or extract the new release into a separate folder.
3. Re-run `./install.sh` (or `install.bat`) if `requirements.txt` changed.
4. Restart the server with `./run.sh`.

## Uninstalling

Delete the repository folder. All virtual environment files (`.venv/`), caches, and optional local settings (`data/`) live inside it. To also remove UI preferences, clear `localStorage` keys `ml-theme`, `ml-term-v1`, and `sm_watch` in your browser.
