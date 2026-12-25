"""DST-aware Multi-Asset Session Engine.
All internal timestamps are canonical UTC. User-facing times include IST + exchange-local."""
from datetime import datetime, time as dtime, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

UTC = timezone.utc
IST = ZoneInfo("Asia/Kolkata")
NY = ZoneInfo("America/New_York")
LDN = ZoneInfo("Europe/London")
TYO = ZoneInfo("Asia/Tokyo")
SYD = ZoneInfo("Australia/Sydney")


# Standard institutional Forex session conventions (local exchange wall-clock time; DST handled by ZoneInfo)
FX_SESSIONS = (
    {"id": "sydney", "name": "Sydney", "tz": SYD, "open": (7, 0), "close": (16, 0)},
    {"id": "tokyo", "name": "Tokyo", "tz": TYO, "open": (9, 0), "close": (18, 0)},
    {"id": "london", "name": "London", "tz": LDN, "open": (8, 0), "close": (17, 0)},
    {"id": "new_york", "name": "New York", "tz": NY, "open": (8, 0), "close": (17, 0)},
)


def _in_window(local_dt: datetime, op: tuple, cl: tuple) -> bool:
    if local_dt.weekday() >= 5:  # Sat/Sun
        return False
    t = local_dt.time()
    return dtime(op[0], op[1]) <= t < dtime(cl[0], cl[1])


def forex_sessions(now_utc: Optional[datetime] = None) -> Dict[str, Any]:
    """Return DST-aware active Forex sessions, overlaps, and UTC/IST clocks."""
    now = (now_utc or datetime.now(UTC)).astimezone(UTC)
    ny_now = now.astimezone(NY)
    # Forex weekday market roughly Sun 17:00 ET -> Fri 17:00 ET
    wd = ny_now.weekday()
    fx_open = not (wd == 5 or (wd == 6 and ny_now.time() < dtime(17, 0)) or (wd == 4 and ny_now.time() >= dtime(17, 0)))

    sessions: List[Dict[str, Any]] = []
    active_ids: List[str] = []
    for s in FX_SESSIONS:
        loc = now.astimezone(s["tz"])
        is_on = fx_open and _in_window(loc, s["open"], s["close"])
        if is_on:
            active_ids.append(s["id"])
        op_loc = loc.replace(hour=s["open"][0], minute=s["open"][1], second=0, microsecond=0)
        cl_loc = loc.replace(hour=s["close"][0], minute=s["close"][1], second=0, microsecond=0)
        sessions.append({
            "id": s["id"],
            "name": s["name"],
            "timezone": s["tz"].key,
            "local_time": loc.strftime("%H:%M"),
            "open_ist": op_loc.astimezone(IST).strftime("%H:%M"),
            "close_ist": cl_loc.astimezone(IST).strftime("%H:%M"),
            "open_utc": op_loc.astimezone(UTC).strftime("%H:%M"),
            "close_utc": cl_loc.astimezone(UTC).strftime("%H:%M"),
            "active": is_on,
        })

    overlaps = []
    if "london" in active_ids and "new_york" in active_ids:
        overlaps.append("London / New York Overlap (peak liquidity convention)")
    if "tokyo" in active_ids and "london" in active_ids:
        overlaps.append("Tokyo / London Overlap")
    if "sydney" in active_ids and "tokyo" in active_ids:
        overlaps.append("Sydney / Tokyo Overlap")

    return {
        "utc_time": now.isoformat(timespec="seconds"),
        "ist_time": now.astimezone(IST).strftime("%Y-%m-%d %H:%M:%S IST"),
        "fx_market_open": fx_open,
        "status": "OPEN" if fx_open else "WEEKEND_CLOSED",
        "active_sessions": active_ids,
        "overlaps": overlaps,
        "sessions": sessions,
        "note": "Analytical session conventions (DST-aware via IANA ZoneInfo). Actual provider quotes may observe holiday or rollover pauses.",
    }


def session_status(profile: str, now_utc: Optional[datetime] = None) -> Dict[str, Any]:
    """Return status ('OPEN', 'BREAK', 'CLOSED') for any asset session profile."""
    now = (now_utc or datetime.now(UTC)).astimezone(UTC)
    if profile == "nse_equity":
        loc = now.astimezone(IST)
        if loc.weekday() >= 5:
            return {"status": "CLOSED", "reason": "weekend", "local_time": loc.strftime("%H:%M IST")}
        t = loc.time()
        if dtime(9, 15) <= t < dtime(15, 30):
            return {"status": "OPEN", "reason": "regular", "local_time": loc.strftime("%H:%M IST")}
        return {"status": "CLOSED", "reason": "outside_hours", "local_time": loc.strftime("%H:%M IST")}

    if profile == "forex_24x5":
        fx = forex_sessions(now)
        return {"status": "OPEN" if fx["fx_market_open"] else "CLOSED", "reason": "weekday_24h" if fx["fx_market_open"] else "weekend", "local_time": fx["ist_time"]}

    if profile == "cme_futures":
        loc = now.astimezone(NY)
        wd, t = loc.weekday(), loc.time()
        if wd == 5 or (wd == 6 and t < dtime(18, 0)) or (wd == 4 and t >= dtime(17, 0)):
            return {"status": "CLOSED", "reason": "weekend", "local_time": loc.strftime("%H:%M ET")}
        if dtime(17, 0) <= t < dtime(18, 0):
            return {"status": "BREAK", "reason": "daily_maintenance", "local_time": loc.strftime("%H:%M ET")}
        return {"status": "OPEN", "reason": "globex", "local_time": loc.strftime("%H:%M ET")}

    if profile == "mcx":
        loc = now.astimezone(IST)
        if loc.weekday() >= 5:
            return {"status": "CLOSED", "reason": "weekend", "local_time": loc.strftime("%H:%M IST")}
        ny_dst = bool(now.astimezone(NY).dst())
        close_t = dtime(23, 30) if ny_dst else dtime(23, 55)
        if dtime(9, 0) <= loc.time() < close_t:
            return {"status": "OPEN", "reason": "mcx_session", "local_time": loc.strftime("%H:%M IST")}
        return {"status": "CLOSED", "reason": "outside_hours", "local_time": loc.strftime("%H:%M IST")}

    if profile in ("us_equity", "us_treasury"):
        loc = now.astimezone(NY)
        if loc.weekday() >= 5:
            return {"status": "CLOSED", "reason": "weekend", "local_time": loc.strftime("%H:%M ET")}
        op = dtime(9, 30) if profile == "us_equity" else dtime(8, 0)
        cl = dtime(16, 0) if profile == "us_equity" else dtime(17, 0)
        if op <= loc.time() < cl:
            return {"status": "OPEN", "reason": "regular", "local_time": loc.strftime("%H:%M ET")}
        return {"status": "CLOSED", "reason": "outside_hours", "local_time": loc.strftime("%H:%M ET")}

    return {"status": "UNKNOWN", "reason": "unknown_profile", "local_time": now.strftime("%H:%M UTC")}
