"""Deterministic 8-Currency Strength Engine (USD, EUR, GBP, JPY, CHF, AUD, NZD, CAD).
Uses aligned log returns ln(P_t / P_0), normalized by base (+1) / quote (-1) direction,
with zero reciprocal double-counting and explicit basket coverage."""
import math
from typing import Any, Dict, List, Optional

CURRENCIES = ("USD", "EUR", "GBP", "JPY", "CHF", "AUD", "NZD", "CAD")

# Non-reciprocal canonical basket (each pair appears ONCE)
BASKET_IDS = (
    "FX:EURUSD", "FX:GBPUSD", "FX:USDJPY", "FX:USDCHF", "FX:AUDUSD", "FX:NZDUSD", "FX:USDCAD",
    "FX:EURGBP", "FX:EURJPY", "FX:GBPJPY", "FX:AUDJPY", "FX:EURCHF", "FX:GBPCHF",
    "FX:EURAUD", "FX:EURCAD", "FX:GBPAUD", "FX:NZDJPY", "FX:AUDNZD", "FX:CADJPY",
)


def compute_currency_strength(pair_returns: Dict[str, Optional[float]], pair_meta: Dict[str, tuple], timeframe: str = "1d", timestamp: Optional[str] = None) -> Dict[str, Any]:
    """Compute normalized equal-weight log-return currency strength.
    pair_returns: {instrument_id: simple_return_pct_or_ratio} — expects simple pct return (e.g. +0.5 means +0.5%).
    pair_meta: {instrument_id: (base_ccy, quote_ccy)}."""
    sums = {c: 0.0 for c in CURRENCIES}
    counts = {c: 0 for c in CURRENCIES}
    contrib: Dict[str, List[str]] = {c: [] for c in CURRENCIES}
    used_pairs = 0

    for pid in BASKET_IDS:
        pct = pair_returns.get(pid)
        meta = pair_meta.get(pid)
        if pct is None or meta is None or not math.isfinite(pct):
            continue
        ratio = 1.0 + pct / 100.0
        if ratio <= 0:
            continue
        lr = math.log(ratio) * 100.0  # log return in %
        base, quote = meta
        if base in sums:
            sums[base] += lr
            counts[base] += 1
            contrib[base].append(pid)
        if quote in sums:
            sums[quote] -= lr
            counts[quote] += 1
            contrib[quote].append(pid)
        used_pairs += 1

    rows = []
    for c in CURRENCIES:
        n = counts[c]
        score = round(sums[c] / n, 4) if n > 0 else None
        rows.append({
            "currency": c,
            "strength_log_pct": score,
            "pairs_count": n,
            "basket": contrib[c],
        })
    rows.sort(key=lambda r: (r["strength_log_pct"] is not None, r["strength_log_pct"] if r["strength_log_pct"] is not None else -999), reverse=True)
    for i, r in enumerate(rows):
        r["rank"] = i + 1 if r["strength_log_pct"] is not None else None

    return {
        "timeframe": timeframe,
        "timestamp": timestamp,
        "methodology": "Equal-weight mean log return across non-reciprocal G8 basket (+base, -quote). Not a probability.",
        "basket_pairs_available": used_pairs,
        "basket_pairs_total": len(BASKET_IDS),
        "rankings": rows,
        "strongest": rows[0]["currency"] if rows and rows[0]["strength_log_pct"] is not None else None,
        "weakest": rows[-1]["currency"] if rows and rows[-1]["strength_log_pct"] is not None else None,
    }
