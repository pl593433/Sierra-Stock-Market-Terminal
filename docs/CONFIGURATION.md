# Configuration

Sierra Stock Market Terminal works out of the box with **zero configuration** using free delayed public data (Yahoo Finance and NSE India).

## Environment Variables

Copy [`.env.example`](../.env.example) as a reference if you need to override runtime variables:

| Variable | Default | Where Read | Purpose |
|---|---|---|---|
| `MARKETLAB_PORT` | `8810` | `app.py`, `lab/brokers.py` | Local HTTP port for the web server and broker OAuth callback URL. |

Example:

```bash
MARKETLAB_PORT=8820 ./run.sh
```

> Do **not** commit `.env` files. They are ignored by `.gitignore`.

## Optional Broker Configuration (`data/settings.json`)

Broker API credentials are **never** stored in `.env`, source code, or browser `localStorage`.

When you configure an optional read-only broker feed using the in-app **`Data`** modal, credentials are saved strictly on your local disk at:

```text
data/settings.json
```

This path is excluded by `.gitignore`. All broker integrations are strictly read-only for market data and historical candles — order placement, modification, and cancellation are not implemented.

See [`docs/PRIVACY.md`](PRIVACY.md) for what stays local vs. what external endpoints are contacted.

## Browser Preferences (`localStorage`)

The frontend persists non-sensitive UI preferences in your browser:

| Key | Purpose |
|---|---|
| `ml-theme` | Active theme (`"dark"` or `"light"`). |
| `ml-term-v1` | Terminal layout customization (`Edit Layout`), workspace presets, watchlists, alert cooldown/filter settings, and saved scanner presets. |
| `sm_watch` | Watchlist used by the preserved classic `sector.html` page. |

To reset all terminal UI preferences without touching backend files or `data/`:

1. Open browser DevTools → Console.
2. Run `localStorage.removeItem("ml-term-v1")` (or also remove `ml-theme`).
3. Reload `http://localhost:8810`.

## Multi-Asset Read-Only API

External read-only tools (such as the Sierra personal assistant) can poll `http://127.0.0.1:8810/api/v1/*`. See [`docs/SIERRA_INTEGRATION.md`](SIERRA_INTEGRATION.md) for all 17 endpoints and query parameters.

## Market Data & Freshness Policies

- Public Yahoo Finance and NSE India feeds are delayed/public data and are always labeled honestly in the UI (`DELAYED`, `STALE`, `MARKET CLOSED`, `REPLAY`, or `UNAVAILABLE`).
- Global OTC Forex spot (`FX:*`), Indian NSE CDS currency futures, COMEX/NYMEX continuous futures (`CMDFUT:*`), LBMA spot metals, and Indian MCX futures are never merged silently.
- Instruments requiring an authorized broker feed explicitly show `BROKER REQUIRED` rather than placeholder numbers.
