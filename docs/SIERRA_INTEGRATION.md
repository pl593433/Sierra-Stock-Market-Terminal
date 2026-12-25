# Sierra Assistant Integration Guide (Read-Only API v1)

This terminal exposes a **strictly read-only**, localhost-only (`http://127.0.0.1:8810`) versioned REST interface for external intelligence consumers such as the **Sierra personal assistant**.

## Safety & Privacy Boundaries
- **Read-only only:** Zero order placement, modification, or cancellation endpoints exist.
- **No credentials exposed:** API responses never return broker keys, tokens, or local settings.
- **No screenshots required:** Structured JSON snapshots are provided for zero-token-first analysis.
- **Standalone operation:** The terminal works 100% independently when Sierra is offline.

## Endpoints

| Endpoint | Description |
|---|---|
| `GET /api/v1/health` | Service status, API version, read-only confirmation, provider health |
| `GET /api/v1/markets` | Supported market categories and DST-aware session status |
| `GET /api/v1/instruments` | Canonical instrument registry (`?category=`, `?asset_class=`, `?provider=`) |
| `GET /api/v1/quotes` | Normalized quotes with `exchange_age_sec` vs `receipt_age_sec` (`?category=`) |
| `GET /api/v1/candles` | OHLC candles (`?id=FX:EURUSD&tf=15m`) |
| `GET /api/v1/market-status` | All session profiles + Forex session clock |
| `GET /api/v1/data-quality` | Provider latency/errors/freshness policy |
| `GET /api/v1/forex/strength` | Equal-weight log-return G8 Currency Strength |
| `GET /api/v1/forex/sessions` | Sydney/Tokyo/London/NY sessions & overlaps |
| `GET /api/v1/commodities/overview` | Commodity futures + ratios + spot/MCX separation |
| `GET /api/v1/commodities/ratios` | Gold/Silver, Brent/WTI, Copper/Gold |
| `GET /api/v1/structure` | Rule-based SMC read (`?id=CMDFUT:GC=F&tf=15m`) |
| `GET /api/v1/cross-market/overview` | Cross-asset quotes, regime & ratios |
| `GET /api/v1/cross-market/correlation` | Synchronized daily log-return Pearson & Spearman matrices (`?window=30`) |
| `GET /api/v1/cross-market/regime` | Transparent rule-based cross-market regime |
| `GET /api/v1/macro/overview` | US Treasury yields (`3M`, `10Y`, `30Y`), spreads & official calendar links |
| `GET /api/v1/intelligence/snapshot` | Compact structured JSON snapshot (`?mode=concise\|detailed`) |

## Sierra-Side Status
No separate Sierra assistant repository was found on this workstation. Complete the Sierra-side connector by polling `GET http://127.0.0.1:8810/api/v1/intelligence/snapshot?mode=concise` and respecting `market_status` and `freshness`.
