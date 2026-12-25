"""Canonical multi-asset data models, enums, and normalized market data contracts.
All timestamps are canonical UTC ISO-8601 strings; unavailable fields remain None (never 0)."""
from dataclasses import asdict, dataclass, field
from typing import Any, Dict, List, Optional


ASSET_CLASSES = (
    "INDIAN_EQUITY",
    "INDIAN_INDEX",
    "EQUITY_FUTURES",
    "EQUITY_OPTIONS",
    "FOREX_SPOT",
    "CURRENCY_FUTURES",
    "COMMODITY_SPOT",
    "COMMODITY_FUTURES",
    "MCX_FUTURES",
    "GLOBAL_INDEX",
    "MACRO_INDICATOR",
)

VOLUME_TYPES = (
    "EXCHANGE_REAL",
    "BROKER_REPORTED",
    "TICK_VOLUME",
    "ESTIMATED",
    "UNAVAILABLE",
)

FRESHNESS_STATES = (
    "LIVE",
    "DELAYED",
    "STALE",
    "MARKET_CLOSED",
    "DISCONNECTED",
    "REPLAY",
    "HISTORICAL_ONLY",
    "UNAVAILABLE",
)


@dataclass(frozen=True)
class Instrument:
    id: str                         # Canonical ID, e.g. FX:EURUSD, CMD:GC=F, IDX:NIFTY
    symbol: str                     # Display symbol, e.g. EUR/USD, GOLD (COMEX)
    name: str
    asset_class: str
    category: str                   # indian | forex | commodities | cross_market | macro
    sub_category: str               # major | cross | em | metals | energy | agri | mcx | fx_deriv | spot_metal | yield | index
    exchange: str
    country: str
    base_currency: str
    quote_currency: str
    settlement_currency: str
    provider: str                   # yahoo | nse | broker_required | unavailable
    provider_symbol: Optional[str]
    timezone: str                   # IANA timezone, e.g. Asia/Kolkata, America/New_York
    session_profile: str            # nse_equity | forex_24x5 | cme_futures | mcx | us_equity | us_treasury
    tick_size: float
    pip_size: Optional[float]       # Forex pip size (0.01 JPY, 0.0001 non-JPY)
    price_precision: int
    contract_size: Optional[str] = None
    lot_size: Optional[int] = None
    unit: Optional[str] = None      # e.g. USD/oz, USD/bbl, USD/lb, INR/10g
    continuous: bool = False        # True for Yahoo front-month continuous futures (=F)
    volume_type: str = "UNAVAILABLE"
    note: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class NormalizedQuote:
    id: str
    symbol: str
    asset_class: str
    provider: str
    exchange_time: Optional[str] = None     # Canonical UTC ISO-8601
    receipt_time: Optional[str] = None      # Canonical UTC ISO-8601
    exchange_age_sec: Optional[int] = None
    receipt_age_sec: Optional[int] = None
    open: Optional[float] = None
    high: Optional[float] = None
    low: Optional[float] = None
    close: Optional[float] = None
    ltp: Optional[float] = None
    prev_close: Optional[float] = None
    change_abs: Optional[float] = None
    change_pct: Optional[float] = None
    change_pips: Optional[float] = None
    bid: Optional[float] = None
    ask: Optional[float] = None
    spread: Optional[float] = None
    volume: Optional[float] = None
    volume_type: str = "UNAVAILABLE"
    open_interest: Optional[float] = None
    freshness: str = "UNAVAILABLE"
    market_status: str = "UNKNOWN"
    unit: Optional[str] = None
    quote_currency: str = ""
    price_precision: int = 2
    error: Optional[str] = None
    extra: Dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        if not d["extra"]:
            d.pop("extra", None)
        return d


def pip_delta(ltp: Optional[float], prev_close: Optional[float], pip_size: Optional[float]) -> Optional[float]:
    if ltp is None or prev_close is None or pip_size is None or pip_size <= 0:
        return None
    return round((ltp - prev_close) / pip_size, 1)
