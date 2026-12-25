"""Versioned Read-Only Intelligence API (/api/v1/*) for Sierra Stock Market Terminal
and external read-only consumers (e.g., Sierra Personal Assistant).

ZERO order execution endpoints. ZERO credential exposure. ZERO fabricated values."""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from markets import registry as REG
from markets import sessions as SES
from providers import yahoo as YF
from intelligence import currency_strength as CS
from intelligence import cross_market as XM
from sm import smc


def _quotes_dict(category: Optional[str] = None, asset_class: Optional[str] = None) -> Tuple[List[Dict[str, Any]], Dict[str, Dict[str, Any]]]:
    insts = REG.list_instruments(category=category, asset_class=asset_class)
    qs = [q.to_dict() for q in YF.get_quotes(insts)]
    return qs, {q["id"]: q for q in qs}


def _cross_market_ids() -> List[str]:
    return [
        "IDX:NIFTY", "IDX:BANKNIFTY", "IDX:INDIAVIX", "IDX:DXY",
        "FX:EURUSD", "FX:USDJPY", "FX:USDINR",
        "CMDFUT:GC=F", "CMDFUT:SI=F", "CMDFUT:CL=F", "CMDFUT:BZ=F", "CMDFUT:HG=F",
        "MACRO:US10Y", "GLB:SPX", "GLB:NDX",
    ]


def handle_v1(path: str, q: Dict[str, str]) -> Optional[Tuple[int, Dict[str, Any]]]:
    """Dispatch GET /api/v1/* requests. Returns (http_code, payload) or None if unmatched."""
    now_iso = datetime.now(timezone.utc).isoformat(timespec="seconds")

    if path == "/api/v1/health":
        return 200, {
            "status": "ok",
            "api_version": "v1",
            "read_only": True,
            "order_execution": False,
            "timestamp_utc": now_iso,
            "providers": [YF.get_provider_health()],
            "instruments_registered": len(REG.REGISTRY_LIST),
        }

    if path == "/api/v1/markets":
        return 200, {
            "categories": [
                {"id": "indian", "name": "Indian Market", "status": SES.session_status("nse_equity")},
                {"id": "forex", "name": "Global Forex", "status": SES.session_status("forex_24x5")},
                {"id": "commodities", "name": "Commodities", "status": SES.session_status("cme_futures")},
                {"id": "cross_market", "name": "Cross-Market Intelligence", "status": SES.session_status("forex_24x5")},
                {"id": "macro", "name": "Global Macro", "status": SES.session_status("us_treasury")},
            ],
            "timestamp_utc": now_iso,
        }

    if path == "/api/v1/instruments":
        insts = REG.list_instruments(category=q.get("category") or None, asset_class=q.get("asset_class") or None, provider=q.get("provider") or None)
        limit = max(1, min(200, int(q.get("limit", "200"))))
        return 200, {"count": len(insts), "instruments": [i.to_dict() for i in insts[:limit]]}

    if path == "/api/v1/quotes":
        cat = q.get("category") or None
        if cat == "all":
            cat = None
        qs, _ = _quotes_dict(category=cat, asset_class=q.get("asset_class") or None)
        return 200, {"timestamp_utc": now_iso, "count": len(qs), "quotes": qs}

    if path == "/api/v1/candles":
        inst = REG.get_instrument(q.get("id", ""))
        if not inst:
            return 404, {"error": f"Unknown instrument id: {q.get('id', '')}"}
        tf = q.get("tf", "15m")
        return 200, YF.get_candles(inst, tf=tf)

    if path == "/api/v1/market-status":
        return 200, {
            "timestamp_utc": now_iso,
            "profiles": {p: SES.session_status(p) for p in ("nse_equity", "forex_24x5", "cme_futures", "mcx", "us_equity", "us_treasury")},
            "forex_sessions": SES.forex_sessions(),
        }

    if path == "/api/v1/data-quality":
        return 200, {
            "timestamp_utc": now_iso,
            "yahoo": YF.get_provider_health(),
            "freshness_policy": "Distinguishes exchange_age_sec (observation age) from receipt_age_sec (fetch age).",
            "read_only": True,
        }

    if path == "/api/v1/forex/sessions":
        return 200, SES.forex_sessions()

    if path == "/api/v1/forex/strength":
        fx_insts = [i for i in REG.list_instruments(category="forex", asset_class="FOREX_SPOT") if i.id in CS.BASKET_IDS]
        qs = YF.get_quotes(fx_insts)
        rets = {x.id: x.change_pct for x in qs}
        meta = {i.id: (i.base_currency, i.quote_currency) for i in fx_insts}
        return 200, CS.compute_currency_strength(rets, meta, timeframe="1d", timestamp=now_iso)

    if path == "/api/v1/commodities/overview":
        qs, by_id = _quotes_dict(category="commodities")
        return 200, {
            "timestamp_utc": now_iso,
            "quotes": qs,
            "ratios": XM.commodity_ratios(by_id),
            "note": "COMEX/NYMEX/ICE continuous front-month futures (USD), LBMA spot metals (unavailable on free Yahoo feed), and MCX INR futures (broker required) are strictly separated.",
        }

    if path == "/api/v1/commodities/ratios":
        _, by_id = _quotes_dict(category="commodities")
        return 200, {"timestamp_utc": now_iso, "ratios": XM.commodity_ratios(by_id)}

    if path == "/api/v1/structure":
        inst = REG.get_instrument(q.get("id", ""))
        if not inst:
            return 404, {"error": f"Unknown instrument id: {q.get('id', '')}"}
        tf = q.get("tf", "15m")
        cd = YF.get_candles(inst, tf=tf)
        candles = cd.get("candles") or []
        if len(candles) < 30:
            return 200, {"id": inst.id, "symbol": inst.symbol, "tf": tf, "read": None, "note": "Insufficient OHLC bars for SMC read (min 30)."}
        df = pd.DataFrame(candles)
        df.index = pd.to_datetime(df["time"], unit="s", utc=True)
        rd = smc.read(df[["open", "high", "low", "close", "volume"]], swing=2 if tf in ("1m", "5m") else 3, prec=inst.price_precision)
        return 200, {
            "id": inst.id, "symbol": inst.symbol, "tf": tf,
            "provider": inst.provider, "volume_type": inst.volume_type,
            "price_precision": inst.price_precision, "tick_size": inst.tick_size,
            "unit": inst.unit, "asset_class": inst.asset_class,
            "disclaimer": "Rule-based OHLC technical patterns, not verified institutional order flow.",
            "read": rd,
        }

    if path == "/api/v1/cross-market/overview":
        insts = [REG.get_instrument(i) for i in _cross_market_ids()]
        insts = [i for i in insts if i is not None]
        qs = [x.to_dict() for x in YF.get_quotes(insts)]
        by_id = {x["id"]: x for x in qs}
        return 200, {
            "timestamp_utc": now_iso,
            "quotes": qs,
            "regime": XM.cross_market_regime(by_id),
            "ratios": XM.commodity_ratios(by_id),
        }

    if path == "/api/v1/cross-market/correlation":
        win = max(5, min(120, int(q.get("window", "30"))))
        core_ids = ["IDX:NIFTY", "IDX:INDIAVIX", "IDX:DXY", "FX:EURUSD", "FX:USDJPY", "FX:USDINR", "CMDFUT:GC=F", "CMDFUT:CL=F", "GLB:SPX", "MACRO:US10Y"]
        series: Dict[str, Dict[str, float]] = {}
        labels: List[str] = []
        for iid in core_ids:
            inst = REG.get_instrument(iid)
            if not inst:
                continue
            try:
                cd = YF.get_candles(inst, tf="1d", rng="6mo", ttl=600.0)
                s = {datetime.fromtimestamp(c["time"], tz=timezone.utc).date().isoformat(): c["close"] for c in (cd.get("candles") or [])}
                if len(s) >= 10:
                    series[inst.symbol] = s
                    labels.append(inst.symbol)
            except Exception:
                continue
        pearson_mat: List[List[Dict[str, Any]]] = []
        spearman_mat: List[List[Dict[str, Any]]] = []
        for a in labels:
            pr, sr = [], []
            for b in labels:
                if a == b:
                    pr.append({"r": 1.0, "n": len(series[a]), "reliable": True})
                    sr.append({"rho": 1.0, "n": len(series[a]), "reliable": True})
                else:
                    ra, rb = XM.aligned_log_returns(series[a], series[b], window=win)
                    pr.append(XM.pearson(ra, rb, min_n=5))
                    sr.append(XM.spearman(ra, rb, min_n=5))
            pearson_mat.append(pr)
            spearman_mat.append(sr)
        return 200, {
            "timestamp_utc": now_iso,
            "window_days": win,
            "methodology": "Synchronized daily log returns on exact shared trading dates (no forward-fill of closed markets).",
            "labels": labels,
            "pearson": pearson_mat,
            "spearman": spearman_mat,
        }

    if path == "/api/v1/cross-market/regime":
        insts = [REG.get_instrument(i) for i in _cross_market_ids()]
        qs = [x.to_dict() for x in YF.get_quotes([i for i in insts if i])]
        return 200, XM.cross_market_regime({x["id"]: x for x in qs})

    if path == "/api/v1/macro/overview":
        macro_insts = REG.list_instruments(category="macro")
        qs = [x.to_dict() for x in YF.get_quotes(macro_insts)]
        by_id = {x["id"]: x for x in qs}
        y3m = (by_id.get("MACRO:US3M") or {}).get("ltp")
        y10 = (by_id.get("MACRO:US10Y") or {}).get("ltp")
        y30 = (by_id.get("MACRO:US30Y") or {}).get("ltp")
        spread_10_3m = round(y10 - y3m, 3) if (y10 is not None and y3m is not None) else None
        spread_30_10 = round(y30 - y10, 3) if (y30 is not None and y10 is not None) else None
        return 200, {
            "timestamp_utc": now_iso,
            "yields": qs,
            "curves": {
                "10Y_minus_3M_pct": spread_10_3m,
                "30Y_minus_10Y_pct": spread_30_10,
                "inversion_10Y_3M": (spread_10_3m < 0) if spread_10_3m is not None else None,
            },
            "calendar": {
                "status": "UNAVAILABLE_FREE_LIVE",
                "note": "Live consensus/actual economic calendar requires an authorized official/FRED/BLS/RBI feed. Never fabricated.",
                "official_sources": [
                    {"name": "Federal Reserve (FOMC)", "url": "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"},
                    {"name": "FRED Economic Data", "url": "https://fred.stlouisfed.org/"},
                    {"name": "Reserve Bank of India (MPC)", "url": "https://www.rbi.org.in/"},
                    {"name": "BLS (US CPI / NFP)", "url": "https://www.bls.gov/schedule/"},
                    {"name": "EIA (Crude Inventories)", "url": "https://www.eia.gov/petroleum/supply/weekly/"},
                ],
            },
        }

    if path == "/api/v1/intelligence/snapshot":
        mode = q.get("mode", "concise")
        fx_sess = SES.forex_sessions()
        xm_insts = [REG.get_instrument(i) for i in _cross_market_ids()]
        xm_qs = [x.to_dict() for x in YF.get_quotes([i for i in xm_insts if i])]
        by_id = {x["id"]: x for x in xm_qs}
        snap = {
            "schema_version": "1.0",
            "read_only": True,
            "timestamp_utc": now_iso,
            "market_status": {
                "india_nse": SES.session_status("nse_equity"),
                "forex": {"status": fx_sess["status"], "active_sessions": fx_sess["active_sessions"], "overlaps": fx_sess["overlaps"]},
                "commodities_cme": SES.session_status("cme_futures"),
                "mcx": SES.session_status("mcx"),
            },
            "cross_market_regime": XM.cross_market_regime(by_id),
            "commodity_ratios": XM.commodity_ratios(by_id),
            "data_quality": {"yahoo_provider": YF.get_provider_health()["last_ok"], "rate_limited": YF.get_provider_health()["rate_limited_until"] > 0},
        }
        if mode == "detailed":
            snap["quotes"] = xm_qs
            snap["forex_sessions"] = fx_sess
        return 200, snap

    return None
