"""Rate-limited, TTL-cached Yahoo Finance adapter for Forex, Commodities, Global Indices, and Yields.
Distinguishes exchange_age_sec (observation age) from receipt_age_sec (fetch age) and respects HTTP 429."""
import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from markets.models import Instrument, NormalizedQuote, pip_delta
from markets.sessions import session_status

# Match sm/market.py User-Agent so Yahoo Finance endpoints respond consistently without spurious 429s
UA = "Mozilla/5.0"
SPARK_URL = "https://query2.finance.yahoo.com/v7/finance/spark?symbols={}&range={}&interval={}"
CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval={}&range={}"

_LOCK = threading.Lock()
_CACHE: Dict[str, tuple] = {}
_HEALTH = {"requests": 0, "errors": 0, "rate_limited_until": 0.0, "last_ok": None, "last_error": None}


def _http_get(url: str, timeout: int = 12) -> bytes:
    now = time.time()
    if now < _HEALTH["rate_limited_until"]:
        raise RuntimeError(f"Yahoo rate-limited until {int(_HEALTH['rate_limited_until'] - now)}s")
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    _HEALTH["requests"] += 1
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read()
        _HEALTH["last_ok"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        return data
    except urllib.error.HTTPError as e:
        _HEALTH["errors"] += 1
        _HEALTH["last_error"] = f"HTTP {e.code}"
        if e.code == 429:
            _HEALTH["rate_limited_until"] = time.time() + 120
        raise
    except Exception as e:
        _HEALTH["errors"] += 1
        _HEALTH["last_error"] = str(e)[:120]
        raise


def _cached(key: str, ttl: float, fn):
    with _LOCK:
        hit = _CACHE.get(key)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
    val = fn()
    with _LOCK:
        if len(_CACHE) > 256:
            # bounded cache eviction (oldest half)
            oldest = sorted(_CACHE.items(), key=lambda kv: kv[1][0])[:128]
            for k, _ in oldest:
                _CACHE.pop(k, None)
        _CACHE[key] = (time.time(), val)
    return val


def _freshness_for(inst: Instrument, exch_age: Optional[int], mkt_status: str) -> str:
    if mkt_status == "CLOSED":
        return "MARKET_CLOSED"
    if mkt_status == "BREAK":
        return "MARKET_CLOSED"
    if exch_age is None:
        return "UNAVAILABLE"
    if inst.asset_class == "MACRO_INDICATOR":
        return "HISTORICAL_ONLY" if exch_age > 86400 * 5 else "DELAYED"
    if exch_age > 900:
        return "STALE"
    return "DELAYED"


def get_quotes(instruments: List[Instrument], ttl: float = 30.0) -> List[NormalizedQuote]:
    """Batch-fetch quotes for Yahoo-backed instruments; explicitly flag broker_required / unavailable."""
    out_map: Dict[str, NormalizedQuote] = {}
    yahoo_insts = [i for i in instruments if i.provider == "yahoo" and i.provider_symbol]
    now_dt = datetime.now(timezone.utc)
    now_iso = now_dt.isoformat(timespec="seconds")

    for inst in instruments:
        if inst.provider != "yahoo" or not inst.provider_symbol:
            out_map[inst.id] = NormalizedQuote(
                id=inst.id, symbol=inst.symbol, asset_class=inst.asset_class,
                provider=inst.provider, freshness="UNAVAILABLE",
                market_status=session_status(inst.session_profile, now_dt)["status"],
                unit=inst.unit, quote_currency=inst.quote_currency,
                price_precision=inst.price_precision,
                error=inst.note or "Provider unavailable on free public feed",
            )

    def _fetch_batch(batch: List[Instrument]) -> Dict[str, Any]:
        syms = ",".join(urllib.parse.quote(i.provider_symbol) for i in batch)
        key = f"spark:{syms}"
        return _cached(key, ttl, lambda: json.loads(_http_get(SPARK_URL.format(syms, "5d", "15m"))))

    for idx in range(0, len(yahoo_insts), 15):
        batch = yahoo_insts[idx:idx + 15]
        try:
            payload = _fetch_batch(batch)
            by_y = {r["symbol"]: (r.get("response") or [None])[0] for r in (payload.get("spark") or {}).get("result") or []}
            for inst in batch:
                resp = by_y.get(inst.provider_symbol)
                ss = session_status(inst.session_profile, now_dt)
                if not resp:
                    out_map[inst.id] = NormalizedQuote(
                        id=inst.id, symbol=inst.symbol, asset_class=inst.asset_class,
                        provider="yahoo", receipt_time=now_iso, freshness="UNAVAILABLE",
                        market_status=ss["status"], unit=inst.unit,
                        quote_currency=inst.quote_currency, price_precision=inst.price_precision,
                        error=f"No data returned for {inst.provider_symbol}",
                    )
                    continue
                meta = resp.get("meta") or {}
                ltp = meta.get("regularMarketPrice")
                prev = meta.get("chartPreviousClose") or meta.get("previousClose")
                # Prefer exact last bar before today if available for 1-day change
                ts = resp.get("timestamp") or []
                q_obj = ((resp.get("indicators") or {}).get("quote") or [{}])[0]
                closes = q_obj.get("close") or []
                vols = q_obj.get("volume") or []
                highs = q_obj.get("high") or []
                lows = q_obj.get("low") or []
                opens = q_obj.get("open") or []
                valid_c = [(t, c) for t, c in zip(ts, closes) if c is not None]
                # Day prev close: regularMarketPreviousClose if provided, else meta chartPreviousClose
                if meta.get("regularMarketPreviousClose") is not None:
                    prev = meta["regularMarketPreviousClose"]
                elif len(valid_c) >= 2:
                    last_day = datetime.fromtimestamp(valid_c[-1][0], tz=timezone.utc).date()
                    prior = [c for t, c in valid_c if datetime.fromtimestamp(t, tz=timezone.utc).date() < last_day]
                    if prior:
                        prev = prior[-1]
                mt = meta.get("regularMarketTime")
                exch_iso = datetime.fromtimestamp(mt, tz=timezone.utc).isoformat(timespec="seconds") if mt else None
                exch_age = max(0, int(time.time() - mt)) if mt else None
                chg_abs = round(ltp - prev, inst.price_precision) if (ltp is not None and prev is not None) else None
                chg_pct = round(((ltp / prev) - 1.0) * 100.0, 2) if (ltp is not None and prev not in (None, 0)) else None
                tot_vol = sum(v for v in vols if v is not None) if vols else None
                vol_type = inst.volume_type if (tot_vol and tot_vol > 0) else "UNAVAILABLE"
                v_hi = max((x for x in highs if x is not None), default=None)
                v_lo = min((x for x in lows if x is not None), default=None)
                v_op = next((x for x in opens if x is not None), None)

                out_map[inst.id] = NormalizedQuote(
                    id=inst.id, symbol=inst.symbol, asset_class=inst.asset_class,
                    provider="yahoo",
                    exchange_time=exch_iso, receipt_time=now_iso,
                    exchange_age_sec=exch_age, receipt_age_sec=0,
                    open=round(v_op, inst.price_precision) if v_op is not None else None,
                    high=round(v_hi, inst.price_precision) if v_hi is not None else None,
                    low=round(v_lo, inst.price_precision) if v_lo is not None else None,
                    close=round(ltp, inst.price_precision) if ltp is not None else None,
                    ltp=round(ltp, inst.price_precision) if ltp is not None else None,
                    prev_close=round(prev, inst.price_precision) if prev is not None else None,
                    change_abs=chg_abs, change_pct=chg_pct,
                    change_pips=pip_delta(ltp, prev, inst.pip_size),
                    volume=tot_vol if vol_type != "UNAVAILABLE" else None,
                    volume_type=vol_type,
                    freshness=_freshness_for(inst, exch_age, ss["status"]),
                    market_status=ss["status"],
                    unit=inst.unit, quote_currency=inst.quote_currency,
                    price_precision=inst.price_precision,
                    extra={"provider_symbol": inst.provider_symbol, "continuous": inst.continuous},
                )
        except Exception as e:
            for inst in batch:
                out_map[inst.id] = NormalizedQuote(
                    id=inst.id, symbol=inst.symbol, asset_class=inst.asset_class,
                    provider="yahoo", receipt_time=now_iso, freshness="DISCONNECTED",
                    market_status=session_status(inst.session_profile, now_dt)["status"],
                    unit=inst.unit, quote_currency=inst.quote_currency,
                    price_precision=inst.price_precision, error=str(e)[:120],
                )
    return [out_map[i.id] for i in instruments if i.id in out_map]


def get_candles(inst: Instrument, tf: str = "15m", rng: Optional[str] = None, ttl: float = 60.0) -> Dict[str, Any]:
    """Fetch normalized OHLC candles for a single Yahoo-backed instrument."""
    if inst.provider != "yahoo" or not inst.provider_symbol:
        return {"id": inst.id, "symbol": inst.symbol, "error": inst.note or "Provider unavailable", "candles": []}
    valid_tf = {"1m": "5d", "5m": "1mo", "15m": "60d", "30m": "60d", "60m": "6mo", "1d": "2y", "1wk": "5y"}
    if tf not in valid_tf:
        tf = "15m"
    use_rng = rng or valid_tf[tf]
    key = f"chart:{inst.provider_symbol}:{tf}:{use_rng}"
    def _do():
        url = CHART_URL.format(urllib.parse.quote(inst.provider_symbol), tf, use_rng)
        d = json.loads(_http_get(url))["chart"]["result"][0]
        meta = d.get("meta") or {}
        ts = d.get("timestamp") or []
        q = ((d.get("indicators") or {}).get("quote") or [{}])[0]
        candles = []
        for i, t in enumerate(ts):
            o, h, l, c = (q.get(k, [None] * len(ts))[i] for k in ("open", "high", "low", "close"))
            v = (q.get("volume") or [0] * len(ts))[i]
            if o is None or h is None or l is None or c is None:
                continue
            candles.append({"time": int(t), "open": float(o), "high": float(h), "low": float(l), "close": float(c), "volume": float(v or 0)})
        return {
            "id": inst.id, "symbol": inst.symbol, "provider": "yahoo",
            "provider_symbol": inst.provider_symbol, "tf": tf, "range": use_rng,
            "ltp": meta.get("regularMarketPrice"), "prev_close": meta.get("chartPreviousClose"),
            "exchange_time": datetime.fromtimestamp(meta["regularMarketTime"], tz=timezone.utc).isoformat(timespec="seconds") if meta.get("regularMarketTime") else None,
            "volume_type": inst.volume_type, "candles": candles,
        }
    return _cached(key, ttl, _do)


def get_provider_health() -> Dict[str, Any]:
    return {
        "provider": "yahoo",
        "capabilities": ["quotes_delayed", "candles_ohlc", "continuous_futures", "treasury_yields"],
        "unsupported": ["exchange_l2_depth", "open_interest_live", "spot_precious_metals", "mcx_inr", "nse_cds"],
        **_HEALTH,
        "cache_entries": len(_CACHE),
    }
