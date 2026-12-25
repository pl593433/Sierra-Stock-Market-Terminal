"""Cross-Market Quantitative Engine:
- Synchronized interval-return Pearson & Spearman rank correlation
- Unit-compatible Commodity Ratios (Gold/Silver, Brent/WTI, Copper/Gold)
- Transparent rule-based Cross-Market Regime classification with evidence & conflicts."""
import math
from typing import Any, Dict, List, Optional, Tuple


def _is_fin(x) -> bool:
    return isinstance(x, (int, float)) and math.isfinite(x)


def _ranks(xs: List[float]) -> List[float]:
    n = len(xs)
    idx = sorted(range(n), key=lambda i: xs[i])
    out = [0.0] * n
    i = 0
    while i < n:
        j = i
        while j + 1 < n and xs[idx[j + 1]] == xs[idx[i]]:
            j += 1
        avg_rank = (i + j) / 2.0 + 1.0
        for k in range(i, j + 1):
            out[idx[k]] = avg_rank
        i = j + 1
    return out


def pearson(xs: List[float], ys: List[float], min_n: int = 5) -> Dict[str, Any]:
    pairs = [(a, b) for a, b in zip(xs, ys) if _is_fin(a) and _is_fin(b)]
    n = len(pairs)
    if n < min_n:
        return {"r": None, "n": n, "reliable": False}
    ax = [p[0] for p in pairs]
    by = [p[1] for p in pairs]
    mx = sum(ax) / n
    my = sum(by) / n
    num = sum((a - mx) * (b - my) for a, b in pairs)
    da = sum((a - mx) ** 2 for a in ax)
    db = sum((b - my) ** 2 for b in by)
    den = math.sqrt(da * db)
    if den == 0 or not math.isfinite(den):
        return {"r": None, "n": n, "reliable": False}
    r = max(-1.0, min(1.0, num / den))
    return {"r": round(r, 4), "n": n, "reliable": n >= 15}


def spearman(xs: List[float], ys: List[float], min_n: int = 5) -> Dict[str, Any]:
    pairs = [(a, b) for a, b in zip(xs, ys) if _is_fin(a) and _is_fin(b)]
    if len(pairs) < min_n:
        return {"rho": None, "n": len(pairs), "reliable": False}
    rx = _ranks([p[0] for p in pairs])
    ry = _ranks([p[1] for p in pairs])
    res = pearson(rx, ry, min_n=min_n)
    return {"rho": res["r"], "n": res["n"], "reliable": res["reliable"]}


def aligned_log_returns(series_a: Dict[str, float], series_b: Dict[str, float], window: int = 60) -> Tuple[List[float], List[float]]:
    """Align two {date_or_ts: close_price} series on exact shared timestamps and compute log returns.
    Never forward-fills closed markets."""
    common = sorted(set(series_a.keys()) & set(series_b.keys()))
    if window and window > 0:
        common = common[-(window + 1):]
    ra, rb = [], []
    for i in range(1, len(common)):
        t0, t1 = common[i - 1], common[i]
        a0, a1 = series_a[t0], series_a[t1]
        b0, b1 = series_b[t0], series_b[t1]
        if a0 > 0 and a1 > 0 and b0 > 0 and b1 > 0:
            ra.append(math.log(a1 / a0))
            rb.append(math.log(b1 / b0))
    return ra, rb


def commodity_ratios(quotes_by_id: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Compute unit-compatible analytical ratios from live/delayed futures quotes."""
    def _px(iid: str) -> Optional[float]:
        q = quotes_by_id.get(iid)
        return q.get("ltp") if q else None

    g, s = _px("CMDFUT:GC=F"), _px("CMDFUT:SI=F")
    bz, cl = _px("CMDFUT:BZ=F"), _px("CMDFUT:CL=F")
    hg = _px("CMDFUT:HG=F")

    return [
        {
            "name": "Gold / Silver Ratio",
            "formula": "GC=F (USD/oz) ÷ SI=F (USD/oz)",
            "value": round(g / s, 2) if (g and s and s > 0) else None,
            "unit": "x (oz/oz)",
            "inputs": {"GC=F": g, "SI=F": s},
            "note": "COMEX continuous futures (not LBMA spot).",
        },
        {
            "name": "Brent / WTI Spread",
            "formula": "BZ=F (USD/bbl) − CL=F (USD/bbl)",
            "value": round(bz - cl, 2) if (bz is not None and cl is not None) else None,
            "unit": "USD/bbl",
            "inputs": {"BZ=F": bz, "CL=F": cl},
            "note": "Continuous futures spread; verify expiry alignment.",
        },
        {
            "name": "Copper / Gold Ratio (×1000)",
            "formula": "(HG=F USD/lb ÷ GC=F USD/oz) × 1000",
            "value": round((hg / g) * 1000.0, 3) if (hg and g and g > 0) else None,
            "unit": "lb/oz × 1000",
            "inputs": {"HG=F": hg, "GC=F": g},
            "note": "Cross-unit cyclical ratio (industrial lb vs precious oz).",
        },
    ]


def cross_market_regime(quotes_by_id: Dict[str, Dict[str, Any]]) -> Dict[str, Any]:
    """Transparent rule-based Cross-Market Regime classifier with supporting & conflicting evidence."""
    def _chg(iid: str) -> Optional[float]:
        q = quotes_by_id.get(iid)
        return q.get("change_pct") if q else None

    dxy = _chg("IDX:DXY")
    spx = _chg("GLB:SPX")
    gold = _chg("CMDFUT:GC=F")
    wti = _chg("CMDFUT:CL=F")
    vix = _chg("IDX:INDIAVIX")
    nifty = _chg("IDX:NIFTY")

    regimes = []
    evidence = []

    if dxy is not None:
        if dxy >= 0.3:
            regimes.append({"id": "usd_strong", "label": "Dollar Strength", "tone": "warn", "evidence": f"DXY {dxy:+.2f}% (≥ +0.30%)"})
        elif dxy <= -0.3:
            regimes.append({"id": "usd_weak", "label": "Dollar Weakness", "tone": "bull", "evidence": f"DXY {dxy:+.2f}% (≤ -0.30%)"})
        evidence.append(f"DXY: {dxy:+.2f}%")

    if gold is not None and wti is not None:
        if gold > 0.3 and wti > 0.5:
            regimes.append({"id": "cmd_strong", "label": "Commodity Strength", "tone": "bull", "evidence": f"Gold {gold:+.2f}%, WTI {wti:+.2f}%"})
        elif gold < -0.3 and wti < -0.5:
            regimes.append({"id": "cmd_weak", "label": "Commodity Weakness", "tone": "bear", "evidence": f"Gold {gold:+.2f}%, WTI {wti:+.2f}%"})
        evidence.append(f"Gold: {gold:+.2f}%, WTI: {wti:+.2f}%")

    eq_vals = [x for x in (spx, nifty) if x is not None]
    if eq_vals:
        avg_eq = sum(eq_vals) / len(eq_vals)
        if avg_eq >= 0.5 and (vix is None or vix <= 0):
            regimes.append({"id": "risk_on", "label": "Broad Risk Appetite", "tone": "bull", "evidence": f"Avg equity {avg_eq:+.2f}%"})
        elif avg_eq <= -0.5 and (vix is None or vix >= 0):
            regimes.append({"id": "risk_off", "label": "Broad Risk Aversion", "tone": "bear", "evidence": f"Avg equity {avg_eq:+.2f}%"})

    if not regimes:
        regimes.append({"id": "mixed", "label": "Mixed Cross-Market Conditions", "tone": "mut", "evidence": "No threshold regime triggered or insufficient live data"})

    return {
        "methodology": "Deterministic rule-based multi-asset thresholds. Not a forecast or probability.",
        "regimes": regimes,
        "inputs": {"DXY": dxy, "SPX": spx, "NIFTY": nifty, "GOLD": gold, "WTI": wti, "INDIAVIX": vix},
        "evidence": evidence,
    }
