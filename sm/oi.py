"""Live & intraday Total Open Interest (Call vs Put OI).

Source routing (strictly read-only, zero credential leakage):
1. Primary (when connected & active): FYERS v3 Option Chain API (`options-chain-v3`)
   -> LIVE OI in exact shares/units (`freshness: "LIVE"`, `oi_unit: "shares"`).
   -> Also supports SENSEX (`BSE:SENSEX-INDEX`) in addition to NIFTY/BANKNIFTY/FINNIFTY/MIDCPNIFTY & F&O stocks.
2. Automatic fallback: NSE India Option Chain v3 (free public delayed feed)
   -> DELAYED OI in contracts/lots (`freshness: "DELAYED"`, `oi_unit: "contracts"`).

Intraday timestamped snapshots are stored separately per source under `data/oi_history/`
so FYERS shares and NSE contracts are NEVER mixed on the same green/red timeline chart.
"""
import http.cookiejar
import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime

from . import market as M

INDICES = {"NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY"}
FYERS_INDEX_MAP = {
    "NIFTY": "NSE:NIFTY50-INDEX",
    "BANKNIFTY": "NSE:NIFTYBANK-INDEX",
    "FINNIFTY": "NSE:FINNIFTY-INDEX",
    "MIDCPNIFTY": "NSE:MIDCPNIFTY-INDEX",
    "SENSEX": "BSE:SENSEX-INDEX",
}

HIST_DIR = M.DATA / "oi_history"
HIST_DIR.mkdir(parents=True, exist_ok=True)

NSE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": "https://www.nseindia.com/option-chain",
}

_LOCK = threading.Lock()
_CJ = http.cookiejar.CookieJar()
_OPENER = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(_CJ))
_COOKIE_TS = 0.0
_INFO_CACHE = {}        # sym -> (ts, {"expiryDates": [...]})
_FYERS_EXP_CACHE = {}   # sym -> (ts, {display_exp: unix_ts_str})
_CHAIN_CACHE = {}       # (src, sym, expiry) -> (ts, payload)
_HIST_LOCK = threading.Lock()

COOKIE_TTL = 240.0
INFO_TTL = 3600.0
FYERS_CHAIN_TTL = 8.0
NSE_CHAIN_TTL = 25.0


def _num(x):
    try:
        v = float(x)
        return v if v == v else 0.0
    except (TypeError, ValueError):
        return 0.0


def _sym_type(sym):
    return "Indices" if sym in INDICES else "Equity"


def _fyers_symbol(sym):
    return FYERS_INDEX_MAP.get(sym, f"NSE:{sym}-EQ")


def _fyers_creds():
    """Return (auth_header, AN_module) when FYERS is active & logged in today, else (None, None)."""
    try:
        from lab import prices as AN
        if AN.mode() != "fyers":
            return None, None
        k = AN._keys("fyers")
        s = AN._session("fyers")
        if k.get("api_key") and s and s.get("token"):
            return f"{k['api_key']}:{s['token']}", AN
    except Exception:
        pass
    return None, None


def _norm_fyers_exp(d_str):
    """Convert FYERS '29-12-2026' -> '29-Dec-2026' for consistent UI display."""
    try:
        return datetime.strptime(d_str.strip(), "%d-%m-%Y").strftime("%d-%b-%Y")
    except Exception:
        return d_str


def _parse_nse_ts(ts_str):
    """Parse '29-Dec-2026 11:05:34' (IST) into epoch seconds + 'HH:MM:SS' label + YYYY-MM-DD."""
    if not ts_str:
        now = M.now_ist()
        return int(now.timestamp()), now.strftime("%H:%M:%S"), now.date().isoformat()
    try:
        dt = datetime.strptime(ts_str.strip(), "%d-%b-%Y %H:%M:%S").replace(tzinfo=M.IST)
        return int(dt.timestamp()), dt.strftime("%H:%M:%S"), dt.date().isoformat()
    except Exception:
        now = M.now_ist()
        return int(now.timestamp()), now.strftime("%H:%M:%S"), now.date().isoformat()


def _hist_path(sym, expiry, day_iso, source_id):
    safe_exp = "".join(c for c in expiry if c.isalnum() or c == "-")
    safe_src = "fyers" if source_id == "fyers" else "nse"
    return HIST_DIR / f"{sym}_{safe_exp}_{day_iso}_{safe_src}.json"


def _load_history(sym, expiry, day_iso, source_id):
    p = _hist_path(sym, expiry, day_iso, source_id)
    if not p.exists():
        return []
    try:
        rows = json.loads(p.read_text(encoding="utf-8"))
        return rows if isinstance(rows, list) else []
    except Exception:
        return []


def _record_history(sym, expiry, day_iso, source_id, point):
    p = _hist_path(sym, expiry, day_iso, source_id)
    with _HIST_LOCK:
        rows = _load_history(sym, expiry, day_iso, source_id)
        if rows and rows[-1].get("ts") == point.get("ts"):
            rows[-1] = point
        elif rows and point["ts"] < rows[-1].get("ts", 0):
            return rows
        else:
            rows.append(point)
            if len(rows) > 1500:
                rows = rows[-1500:]
        try:
            p.write_text(json.dumps(rows), encoding="utf-8")
        except Exception:
            pass
        return rows


def _compute_max_pain(strikes_map):
    """Deterministic max pain strike minimizing total intrinsic option payout at expiry."""
    keys = sorted(strikes_map.keys())
    if not keys:
        return None
    best_strike, best_loss = None, None
    for s in keys:
        loss = 0.0
        for k in keys:
            ce_oi, pe_oi = strikes_map[k]
            if s > k and ce_oi:
                loss += (s - k) * ce_oi
            elif k > s and pe_oi:
                loss += (k - s) * pe_oi
        if best_loss is None or loss < best_loss:
            best_loss = loss
            best_strike = s
    return best_strike


def _finalize_payload(
    *, sym, source_id, source_label, oi_unit, expiry, expiries, underlying,
    ex_ts_str, ts_epoch, time_label, day_iso, call_oi, put_oi,
    call_chg_oi, put_chg_oi, call_vol, put_vol, strikes_out, strikes_map,
    max_ce_oi, max_ce_strike, max_pe_oi, max_pe_strike,
    max_ce_chg_strike, max_pe_chg_strike,
):
    strikes_out.sort(key=lambda x: x["strike"])

    atm_strike = None
    if underlying is not None and strikes_out:
        atm_strike = min(strikes_out, key=lambda x: abs(x["strike"] - underlying))["strike"]

    total_oi = call_oi + put_oi
    net_oi = put_oi - call_oi
    net_chg_oi = put_chg_oi - call_chg_oi
    pcr_oi = round(put_oi / call_oi, 4) if call_oi > 0 else None
    pcr_chg_oi = round(put_chg_oi / call_chg_oi, 4) if call_chg_oi > 0 and put_chg_oi >= 0 else None
    call_pct = round(call_oi / total_oi * 100, 2) if total_oi > 0 else None
    put_pct = round(put_oi / total_oi * 100, 2) if total_oi > 0 else None
    max_pain = _compute_max_pain(strikes_map)

    point = {
        "ts": ts_epoch,
        "time": time_label,
        "call_oi": round(call_oi),
        "put_oi": round(put_oi),
        "call_chg_oi": round(call_chg_oi),
        "put_chg_oi": round(put_chg_oi),
        "total_oi": round(total_oi),
        "net_oi": round(net_oi),
        "pcr": pcr_oi,
        "spot": underlying,
    }
    history = (
        _record_history(sym, expiry, day_iso, source_id, point)
        if total_oi > 0
        else _load_history(sym, expiry, day_iso, source_id)
    )

    mkt = M.market_status()
    age_sec = max(0, int(time.time() - ts_epoch))
    if mkt != "open":
        freshness = "MARKET CLOSED"
    elif age_sec > 300:
        freshness = "STALE"
    elif source_id == "fyers":
        freshness = "LIVE"
    else:
        freshness = "DELAYED"

    if pcr_oi is None:
        bias = "UNAVAILABLE"
    elif net_oi > 0:
        bias = "PUT HEAVY"
    elif net_oi < 0:
        bias = "CALL HEAVY"
    else:
        bias = "BALANCED"

    return {
        "ok": True,
        "sym": sym,
        "type": _sym_type(sym),
        "expiry": expiry,
        "expiries": expiries,
        "underlying": underlying,
        "exchange_ts": ex_ts_str,
        "ts_epoch": ts_epoch,
        "age_sec": age_sec,
        "fetched_at": int(time.time()),
        "source_id": source_id,
        "source": source_label,
        "oi_unit": oi_unit,
        "market_status": mkt,
        "freshness": freshness,
        "call_total_oi": round(call_oi),
        "put_total_oi": round(put_oi),
        "call_total_chg_oi": round(call_chg_oi),
        "put_total_chg_oi": round(put_chg_oi),
        "call_total_vol": round(call_vol),
        "put_total_vol": round(put_vol),
        "total_oi": round(total_oi),
        "net_oi": round(net_oi),
        "net_chg_oi": round(net_chg_oi),
        "call_pct": call_pct,
        "put_pct": put_pct,
        "pcr_oi": pcr_oi,
        "pcr_chg_oi": pcr_chg_oi,
        "bias": bias,
        "atm_strike": atm_strike,
        "max_pain": max_pain,
        "max_ce_strike": max_ce_strike if max_ce_oi > 0 else None,
        "max_ce_oi": round(max_ce_oi) if max_ce_oi > 0 else None,
        "max_pe_strike": max_pe_strike if max_pe_oi > 0 else None,
        "max_pe_oi": round(max_pe_oi) if max_pe_oi > 0 else None,
        "max_ce_chg_strike": max_ce_chg_strike,
        "max_pe_chg_strike": max_pe_chg_strike,
        "strike_count": len(strikes_out),
        "strikes": strikes_out,
        "history": history,
    }


# ------------------------------------------------------------------ FYERS v3 (LIVE)
def _fyers_fetch_chain(sym, expiry_display, auth_hdr, AN):
    fsym = _fyers_symbol(sym)
    exp_map = (_FYERS_EXP_CACHE.get(sym) or (0, {}))[1]
    ts_param = exp_map.get(expiry_display) if expiry_display else None
    url = f"https://api-t1.fyers.in/data/options-chain-v3?symbol={urllib.parse.quote(fsym)}&strikecount=50"
    if ts_param:
        url += f"&timestamp={urllib.parse.quote(str(ts_param))}"
    hdr = {"Authorization": auth_hdr, "User-Agent": "Mozilla/5.0", "Accept": "application/json"}
    try:
        req = urllib.request.Request(url, headers=hdr)
        with urllib.request.urlopen(req, timeout=12) as r:
            d = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"FYERS HTTP {e.code}: {AN._clean(e.reason, 'fyers')}")
    except Exception as e:
        raise RuntimeError(f"FYERS error: {AN._clean(e, 'fyers')}")

    if not isinstance(d, dict) or d.get("s") != "ok":
        msg = AN._clean((d or {}).get("message") or "unknown", "fyers")
        raise RuntimeError(f"FYERS refused: {msg}")

    data = d.get("data") or {}
    oc = data.get("optionsChain") or []
    exp_data = data.get("expiryData") or []
    if not oc or not exp_data:
        raise RuntimeError(f"FYERS returned empty option chain for {sym}")

    new_map = {}
    expiries = []
    for item in exp_data:
        disp = _norm_fyers_exp(str(item.get("date") or ""))
        if disp:
            expiries.append(disp)
            new_map[disp] = str(item.get("expiry") or "")
    _FYERS_EXP_CACHE[sym] = (time.time(), new_map)

    chosen_exp = expiry_display if (expiry_display and expiry_display in expiries) else expiries[0]

    underlying = None
    by_strike = {}
    sum_ce_oi = sum_pe_oi = 0.0
    call_chg_oi = put_chg_oi = 0.0
    call_vol = put_vol = 0.0

    for leg in oc:
        sp = _num(leg.get("strike_price"))
        ot = leg.get("option_type") or ""
        if sp < 0 or ot == "":
            if underlying is None and _num(leg.get("ltp")) > 0:
                underlying = _num(leg.get("ltp"))
            continue
        slot = by_strike.setdefault(sp, {})
        slot[ot] = leg
        if ot == "CE":
            sum_ce_oi += _num(leg.get("oi"))
            call_chg_oi += _num(leg.get("oich"))
            call_vol += _num(leg.get("volume"))
        elif ot == "PE":
            sum_pe_oi += _num(leg.get("oi"))
            put_chg_oi += _num(leg.get("oich"))
            put_vol += _num(leg.get("volume"))

    # FYERS provides full-expiry callOi & putOi at top level (in shares/units)
    call_oi = _num(data.get("callOi")) or sum_ce_oi
    put_oi = _num(data.get("putOi")) or sum_pe_oi

    max_ce_oi, max_ce_strike = -1.0, None
    max_pe_oi, max_pe_strike = -1.0, None
    max_ce_chg, max_ce_chg_strike = None, None
    max_pe_chg, max_pe_chg_strike = None, None
    strikes_out = []
    strikes_map = {}

    for sp, legs in by_strike.items():
        ce = legs.get("CE") or {}
        pe = legs.get("PE") or {}
        c_oi = _num(ce.get("oi"))
        p_oi = _num(pe.get("oi"))
        c_chg = _num(ce.get("oich"))
        p_chg = _num(pe.get("oich"))
        c_vol = _num(ce.get("volume"))
        p_vol = _num(pe.get("volume"))
        strikes_map[sp] = (c_oi, p_oi)
        if c_oi > max_ce_oi:
            max_ce_oi, max_ce_strike = c_oi, sp
        if p_oi > max_pe_oi:
            max_pe_oi, max_pe_strike = p_oi, sp
        if max_ce_chg is None or c_chg > max_ce_chg:
            max_ce_chg, max_ce_chg_strike = c_chg, sp
        if max_pe_chg is None or p_chg > max_pe_chg:
            max_pe_chg, max_pe_chg_strike = p_chg, sp

        strikes_out.append({
            "strike": sp,
            "ce_oi": round(c_oi),
            "pe_oi": round(p_oi),
            "ce_chg_oi": round(c_chg),
            "pe_chg_oi": round(p_chg),
            "ce_vol": round(c_vol),
            "pe_vol": round(p_vol),
            "ce_iv": None,  # FYERS options-chain-v3 does not include IV per leg
            "pe_iv": None,
            "ce_ltp": round(_num(ce.get("ltp")), 2) if ce else None,
            "pe_ltp": round(_num(pe.get("ltp")), 2) if pe else None,
            "ce_chg": round(_num(ce.get("ltpch")), 2) if ce else None,
            "pe_chg": round(_num(pe.get("ltpch")), 2) if pe else None,
            "pcr": round(p_oi / c_oi, 2) if c_oi > 0 else None,
        })

    now = M.now_ist()
    return _finalize_payload(
        sym=sym,
        source_id="fyers",
        source_label="FYERS v3 API",
        oi_unit="shares",
        expiry=chosen_exp,
        expiries=expiries,
        underlying=underlying,
        ex_ts_str=now.strftime("%d-%b-%Y %H:%M:%S"),
        ts_epoch=int(now.timestamp()),
        time_label=now.strftime("%H:%M:%S"),
        day_iso=now.date().isoformat(),
        call_oi=call_oi,
        put_oi=put_oi,
        call_chg_oi=call_chg_oi,
        put_chg_oi=put_chg_oi,
        call_vol=call_vol,
        put_vol=put_vol,
        strikes_out=strikes_out,
        strikes_map=strikes_map,
        max_ce_oi=max_ce_oi,
        max_ce_strike=max_ce_strike,
        max_pe_oi=max_pe_oi,
        max_pe_strike=max_pe_strike,
        max_ce_chg_strike=max_ce_chg_strike,
        max_pe_chg_strike=max_pe_chg_strike,
    )


# ------------------------------------------------------------------ NSE v3 (FALLBACK)
def _warm_cookies(force=False):
    global _COOKIE_TS
    if not force and _COOKIE_TS and (time.time() - _COOKIE_TS) < COOKIE_TTL and len(_CJ) > 0:
        return
    req = urllib.request.Request("https://www.nseindia.com/option-chain", headers=NSE_HEADERS)
    with _OPENER.open(req, timeout=12) as r:
        r.read()
    _COOKIE_TS = time.time()


def _nse_json(url, timeout=14):
    """Fetch JSON from NSE with cookie session and one automatic retry on 401/403."""
    with _LOCK:
        for attempt in (0, 1):
            _warm_cookies(force=(attempt == 1))
            req = urllib.request.Request(url, headers=NSE_HEADERS)
            try:
                with _OPENER.open(req, timeout=timeout) as r:
                    return json.loads(r.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                if e.code in (401, 403) and attempt == 0:
                    continue
                raise


def _nse_expiries(sym):
    hit = _INFO_CACHE.get(sym)
    if hit and (time.time() - hit[0]) < INFO_TTL:
        return hit[1].get("expiryDates") or []
    qsym = urllib.parse.quote(sym)
    data = _nse_json(f"https://www.nseindia.com/api/option-chain-contract-info?symbol={qsym}")
    if not isinstance(data, dict) or not data.get("expiryDates"):
        raise ValueError(f"No option contract info found for symbol '{sym}'")
    _INFO_CACHE[sym] = (time.time(), data)
    return data["expiryDates"]


def _nse_summarize(sym, expiry, raw):
    recs = raw.get("records") or {}
    filt = raw.get("filtered") or {}
    rows = filt.get("data") or []
    underlying = _num(recs.get("underlyingValue")) or None
    ex_ts_str = recs.get("timestamp") or ""
    ts_epoch, time_label, day_iso = _parse_nse_ts(ex_ts_str)

    call_oi = put_oi = call_chg_oi = put_chg_oi = call_vol = put_vol = 0.0
    max_ce_oi, max_ce_strike = -1.0, None
    max_pe_oi, max_pe_strike = -1.0, None
    max_ce_chg, max_ce_chg_strike = None, None
    max_pe_chg, max_pe_chg_strike = None, None
    strikes_out = []
    strikes_map = {}

    for r in rows:
        sp = _num(r.get("strikePrice"))
        if sp <= 0:
            continue
        ce = r.get("CE") or {}
        pe = r.get("PE") or {}
        c_oi = _num(ce.get("openInterest"))
        p_oi = _num(pe.get("openInterest"))
        c_chg = _num(ce.get("changeinOpenInterest"))
        p_chg = _num(pe.get("changeinOpenInterest"))
        c_vol = _num(ce.get("totalTradedVolume"))
        p_vol = _num(pe.get("totalTradedVolume"))

        call_oi += c_oi
        put_oi += p_oi
        call_chg_oi += c_chg
        put_chg_oi += p_chg
        call_vol += c_vol
        put_vol += p_vol

        strikes_map[sp] = (c_oi, p_oi)
        if c_oi > max_ce_oi:
            max_ce_oi, max_ce_strike = c_oi, sp
        if p_oi > max_pe_oi:
            max_pe_oi, max_pe_strike = p_oi, sp
        if max_ce_chg is None or c_chg > max_ce_chg:
            max_ce_chg, max_ce_chg_strike = c_chg, sp
        if max_pe_chg is None or p_chg > max_pe_chg:
            max_pe_chg, max_pe_chg_strike = p_chg, sp

        strikes_out.append({
            "strike": sp,
            "ce_oi": round(c_oi),
            "pe_oi": round(p_oi),
            "ce_chg_oi": round(c_chg),
            "pe_chg_oi": round(p_chg),
            "ce_vol": round(c_vol),
            "pe_vol": round(p_vol),
            "ce_iv": round(_num(ce.get("impliedVolatility")), 2) if ce.get("impliedVolatility") else None,
            "pe_iv": round(_num(pe.get("impliedVolatility")), 2) if pe.get("impliedVolatility") else None,
            "ce_ltp": round(_num(ce.get("lastPrice")), 2) if ce else None,
            "pe_ltp": round(_num(pe.get("lastPrice")), 2) if pe else None,
            "ce_chg": round(_num(ce.get("change")), 2) if ce else None,
            "pe_chg": round(_num(pe.get("change")), 2) if pe else None,
            "pcr": round(p_oi / c_oi, 2) if c_oi > 0 else None,
        })

    return _finalize_payload(
        sym=sym,
        source_id="nse",
        source_label="NSE India Option Chain v3",
        oi_unit="contracts",
        expiry=expiry,
        expiries=recs.get("expiryDates") or [],
        underlying=underlying,
        ex_ts_str=ex_ts_str,
        ts_epoch=ts_epoch,
        time_label=time_label,
        day_iso=day_iso,
        call_oi=call_oi,
        put_oi=put_oi,
        call_chg_oi=call_chg_oi,
        put_chg_oi=put_chg_oi,
        call_vol=call_vol,
        put_vol=put_vol,
        strikes_out=strikes_out,
        strikes_map=strikes_map,
        max_ce_oi=max_ce_oi,
        max_ce_strike=max_ce_strike,
        max_pe_oi=max_pe_oi,
        max_pe_strike=max_pe_strike,
        max_ce_chg_strike=max_ce_chg_strike,
        max_pe_chg_strike=max_pe_chg_strike,
    )


# ------------------------------------------------------------------ Public API
def get_expiries(sym):
    sym = (sym or "NIFTY").strip().upper()
    auth_hdr, AN = _fyers_creds()
    if auth_hdr:
        try:
            snap = _fyers_fetch_chain(sym, None, auth_hdr, AN)
            if snap.get("expiries"):
                return snap["expiries"]
        except Exception:
            pass
    return _nse_expiries(sym)


def snapshot(sym="NIFTY", expiry=None, force=False):
    """Return Total OI snapshot: FYERS v3 LIVE when connected, else NSE v3 DELAYED fallback."""
    sym = (sym or "NIFTY").strip().upper()
    auth_hdr, AN = _fyers_creds()
    fyers_warn = None

    # 1) Try connected broker (FYERS v3 LIVE) first
    if auth_hdr:
        key = ("fyers", sym, expiry or "__front__")
        hit = _CHAIN_CACHE.get(key)
        if not force and hit and (time.time() - hit[0]) < FYERS_CHAIN_TTL:
            out = dict(hit[1])
            out["age_sec"] = max(0, int(time.time() - out.get("ts_epoch", time.time())))
            out["cached"] = True
            return out
        try:
            res = _fyers_fetch_chain(sym, expiry, auth_hdr, AN)
            _CHAIN_CACHE[key] = (time.time(), res)
            _CHAIN_CACHE[("fyers", sym, res["expiry"])] = (time.time(), res)
            return res
        except Exception as e:
            fyers_warn = f"FYERS fallback to NSE: {AN._clean(e, 'fyers')}"

    # 2) Fallback to free public NSE India Option Chain v3
    try:
        expiries = _nse_expiries(sym)
    except Exception as e:
        return {
            "ok": False,
            "sym": sym,
            "freshness": "UNAVAILABLE",
            "source": "NSE India Option Chain v3",
            "error": f"{fyers_warn} | {e}" if fyers_warn else str(e),
        }

    chosen = expiry if expiry and expiry in expiries else expiries[0]
    key = ("nse", sym, chosen)
    hit = _CHAIN_CACHE.get(key)
    if not force and hit and (time.time() - hit[0]) < NSE_CHAIN_TTL:
        out = dict(hit[1])
        out["age_sec"] = max(0, int(time.time() - out.get("ts_epoch", time.time())))
        out["cached"] = True
        if fyers_warn:
            out["warning"] = fyers_warn
        return out

    qsym = urllib.parse.quote(sym)
    qexp = urllib.parse.quote(chosen)
    typ = _sym_type(sym)
    try:
        raw = _nse_json(f"https://www.nseindia.com/api/option-chain-v3?type={typ}&symbol={qsym}&expiry={qexp}")
        if not isinstance(raw, dict) or not raw.get("filtered"):
            raise ValueError(f"Empty option chain returned for {sym} {chosen}")
        res = _nse_summarize(sym, chosen, raw)
        if not res.get("expiries"):
            res["expiries"] = expiries
        if fyers_warn:
            res["warning"] = fyers_warn
        _CHAIN_CACHE[key] = (time.time(), res)
        return res
    except Exception as e:
        if hit:
            stale = dict(hit[1])
            stale["freshness"] = "STALE"
            stale["warning"] = f"Refresh failed: {e}"
            return stale
        return {
            "ok": False,
            "sym": sym,
            "expiry": chosen,
            "expiries": expiries,
            "freshness": "UNAVAILABLE",
            "source": "NSE India Option Chain v3",
            "error": str(e),
        }


def run(log=print):
    """Background collector: records NIFTY & BANKNIFTY Total OI (30s LIVE on FYERS, 60s DELAYED on NSE)."""
    log("oi collector: started (FYERS live when connected, else NSE fallback)")
    while True:
        try:
            for sym in ("NIFTY", "BANKNIFTY"):
                snapshot(sym, force=True)
                time.sleep(1.0)
        except Exception as e:
            log(f"oi collector: {e}")
        auth_hdr, _ = _fyers_creds()
        if not M.is_open():
            time.sleep(600)
        else:
            time.sleep(30 if auth_hdr else 60)
