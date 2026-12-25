"""Unified Multi-Asset Instrument Registry.
Strictly separates:
- Global OTC Forex spot vs Indian exchange-traded currency derivatives
- Spot precious metals (XAU/USD) vs COMEX futures (GC=F) vs MCX INR futures
- Verified free Yahoo Finance identifiers vs broker-required instruments."""
from typing import Dict, List, Optional
from .models import Instrument


def _fx(sym: str, name: str, ysym: str, sub: str, base: str, quote: str, pip: float = 0.0001, prec: int = 4, note: str = "") -> Instrument:
    return Instrument(
        id=f"FX:{sym.replace('/', '')}", symbol=sym, name=name,
        asset_class="FOREX_SPOT", category="forex", sub_category=sub,
        exchange="OTC/FX", country="GLOBAL", base_currency=base, quote_currency=quote, settlement_currency=quote,
        provider="yahoo", provider_symbol=ysym, timezone="America/New_York", session_profile="forex_24x5",
        tick_size=pip / 10, pip_size=pip, price_precision=prec, unit=f"{quote} per {base}",
        volume_type="UNAVAILABLE", note=note or "Yahoo indicative OTC FX spot (delayed; no centralized order book).",
    )


def _fx_deriv(sym: str, name: str, base: str, prec: int = 4) -> Instrument:
    return Instrument(
        id=f"CURFUT:{sym}", symbol=sym, name=name,
        asset_class="CURRENCY_FUTURES", category="forex", sub_category="fx_deriv",
        exchange="NSE CDS", country="IN", base_currency=base, quote_currency="INR", settlement_currency="INR",
        provider="broker_required", provider_symbol=None, timezone="Asia/Kolkata", session_profile="nse_equity",
        tick_size=0.0025, pip_size=None, price_precision=prec, lot_size=1000, unit=f"INR per {base}",
        volume_type="UNAVAILABLE", note="Requires authorized NSE CDS broker feed. Not substituted with OTC FX spot.",
    )


def _cmd(code: str, sym: str, name: str, ysym: str, sub: str, unit: str, tick: float, prec: int = 2, note: str = "") -> Instrument:
    ex = "ICE" if code == "BZ=F" else "NYMEX" if code in ("CL=F", "NG=F", "HO=F", "RB=F", "PL=F", "PA=F") else "CBOT" if code in ("ZW=F", "ZC=F", "ZS=F") else "COMEX" if code in ("GC=F", "SI=F", "HG=F") else "ICE"
    return Instrument(
        id=f"CMDFUT:{code}", symbol=sym, name=name,
        asset_class="COMMODITY_FUTURES", category="commodities", sub_category=sub,
        exchange=ex, country="US/GLOBAL", base_currency=sym, quote_currency="USD", settlement_currency="USD",
        provider="yahoo", provider_symbol=ysym, timezone="America/New_York", session_profile="cme_futures",
        tick_size=tick, pip_size=None, price_precision=prec, unit=unit, continuous=True,
        volume_type="EXCHANGE_REAL",
        note=note or "Yahoo front-month continuous futures (unadjusted; verify contract month separately).",
    )


def _spot_metal(sym: str, name: str, base: str, prec: int = 2) -> Instrument:
    return Instrument(
        id=f"CMDSPOT:{sym.replace('/', '')}", symbol=sym, name=name,
        asset_class="COMMODITY_SPOT", category="commodities", sub_category="spot_metal",
        exchange="OTC/LBMA", country="GLOBAL", base_currency=base, quote_currency="USD", settlement_currency="USD",
        provider="unavailable", provider_symbol=None, timezone="America/New_York", session_profile="forex_24x5",
        tick_size=0.01, pip_size=None, price_precision=prec, unit=f"USD/oz",
        volume_type="UNAVAILABLE",
        note="Spot metal feed unavailable on free public Yahoo endpoint. Never silently substituted with COMEX futures.",
    )


def _mcx(sym: str, name: str, unit: str, tick: float, prec: int = 2) -> Instrument:
    return Instrument(
        id=f"MCX:{sym}", symbol=sym, name=name,
        asset_class="MCX_FUTURES", category="commodities", sub_category="mcx",
        exchange="MCX", country="IN", base_currency=sym, quote_currency="INR", settlement_currency="INR",
        provider="broker_required", provider_symbol=None, timezone="Asia/Kolkata", session_profile="mcx",
        tick_size=tick, pip_size=None, price_precision=prec, unit=unit,
        volume_type="UNAVAILABLE",
        note="Requires authorized MCX broker market feed. Contract month/lot size/OI come from broker master.",
    )


REGISTRY_LIST: List[Instrument] = [
    # ---- Indian Equity Indices ----
    Instrument("IDX:NIFTY", "NIFTY 50", "NIFTY 50 Index", "INDIAN_INDEX", "indian", "index", "NSE", "IN", "NIFTY", "INR", "INR", "yahoo", "^NSEI", "Asia/Kolkata", "nse_equity", 0.05, None, 2, unit="pts", volume_type="UNAVAILABLE", note="Served by sm/feed.py."),
    Instrument("IDX:BANKNIFTY", "BANK NIFTY", "NIFTY Bank Index", "INDIAN_INDEX", "indian", "index", "NSE", "IN", "BANKNIFTY", "INR", "INR", "yahoo", "^NSEBANK", "Asia/Kolkata", "nse_equity", 0.05, None, 2, unit="pts", volume_type="UNAVAILABLE", note="Served by sm/feed.py."),
    Instrument("IDX:SENSEX", "SENSEX", "BSE SENSEX Index", "INDIAN_INDEX", "indian", "index", "BSE", "IN", "SENSEX", "INR", "INR", "yahoo", "^BSESN", "Asia/Kolkata", "nse_equity", 0.05, None, 2, unit="pts", volume_type="UNAVAILABLE", note="Served by sm/feed.py (delayed)."),
    Instrument("IDX:FINNIFTY", "FINNIFTY", "NIFTY Financial Services", "INDIAN_INDEX", "indian", "index", "NSE", "IN", "FINNIFTY", "INR", "INR", "yahoo", "NIFTY_FIN_SERVICE.NS", "Asia/Kolkata", "nse_equity", 0.05, None, 2, unit="pts", volume_type="UNAVAILABLE", note="Served by sm/feed.py."),
    Instrument("IDX:MIDCPNIFTY", "MIDCPNIFTY", "NIFTY Midcap Select", "INDIAN_INDEX", "indian", "index", "NSE", "IN", "MIDCPNIFTY", "INR", "INR", "yahoo", "NIFTY_MID_SELECT.NS", "Asia/Kolkata", "nse_equity", 0.05, None, 2, unit="pts", volume_type="UNAVAILABLE", note="Served by sm/feed.py."),
    Instrument("IDX:INDIAVIX", "INDIA VIX", "India Volatility Index", "INDIAN_INDEX", "indian", "index", "NSE", "IN", "VIX", "INR", "INR", "yahoo", "^INDIAVIX", "Asia/Kolkata", "nse_equity", 0.01, None, 2, unit="%", volume_type="UNAVAILABLE", note="Volatility index; no expiry."),

    # ---- Forex Spot: Majors ----
    _fx("EUR/USD", "Euro / US Dollar", "EURUSD=X", "major", "EUR", "USD", 0.0001, 5),
    _fx("GBP/USD", "British Pound / US Dollar", "GBPUSD=X", "major", "GBP", "USD", 0.0001, 5),
    _fx("USD/JPY", "US Dollar / Japanese Yen", "JPY=X", "major", "USD", "JPY", 0.01, 3),
    _fx("USD/CHF", "US Dollar / Swiss Franc", "CHF=X", "major", "USD", "CHF", 0.0001, 5),
    _fx("AUD/USD", "Australian Dollar / US Dollar", "AUDUSD=X", "major", "AUD", "USD", 0.0001, 5),
    _fx("NZD/USD", "New Zealand Dollar / US Dollar", "NZDUSD=X", "major", "NZD", "USD", 0.0001, 5),
    _fx("USD/CAD", "US Dollar / Canadian Dollar", "CAD=X", "major", "USD", "CAD", 0.0001, 5),

    # ---- Forex Spot: Crosses ----
    _fx("EUR/GBP", "Euro / British Pound", "EURGBP=X", "cross", "EUR", "GBP", 0.0001, 5),
    _fx("EUR/JPY", "Euro / Japanese Yen", "EURJPY=X", "cross", "EUR", "JPY", 0.01, 3),
    _fx("GBP/JPY", "British Pound / Japanese Yen", "GBPJPY=X", "cross", "GBP", "JPY", 0.01, 3),
    _fx("AUD/JPY", "Australian Dollar / Japanese Yen", "AUDJPY=X", "cross", "AUD", "JPY", 0.01, 3),
    _fx("EUR/CHF", "Euro / Swiss Franc", "EURCHF=X", "cross", "EUR", "CHF", 0.0001, 5),
    _fx("GBP/CHF", "British Pound / Swiss Franc", "GBPCHF=X", "cross", "GBP", "CHF", 0.0001, 5),
    _fx("EUR/AUD", "Euro / Australian Dollar", "EURAUD=X", "cross", "EUR", "AUD", 0.0001, 5),
    _fx("EUR/CAD", "Euro / Canadian Dollar", "EURCAD=X", "cross", "EUR", "CAD", 0.0001, 5),
    _fx("GBP/AUD", "British Pound / Australian Dollar", "GBPAUD=X", "cross", "GBP", "AUD", 0.0001, 5),
    _fx("NZD/JPY", "New Zealand Dollar / Japanese Yen", "NZDJPY=X", "cross", "NZD", "JPY", 0.01, 3),
    _fx("AUD/NZD", "Australian Dollar / NZ Dollar", "AUDNZD=X", "cross", "AUD", "NZD", 0.0001, 5),
    _fx("CAD/JPY", "Canadian Dollar / Japanese Yen", "CADJPY=X", "cross", "CAD", "JPY", 0.01, 3),

    # ---- Forex Spot: EM & Reference ----
    _fx("USD/INR", "US Dollar / Indian Rupee (Spot)", "INR=X", "em", "USD", "INR", 0.0025, 4),
    _fx("USD/CNH", "US Dollar / Offshore Yuan", "CNH=X", "em", "USD", "CNH", 0.0001, 4),
    _fx("USD/SGD", "US Dollar / Singapore Dollar", "SGD=X", "em", "USD", "SGD", 0.0001, 5),
    _fx("USD/HKD", "US Dollar / Hong Kong Dollar", "HKD=X", "em", "USD", "HKD", 0.0001, 5),
    _fx("USD/MXN", "US Dollar / Mexican Peso", "MXN=X", "em", "USD", "MXN", 0.0001, 4),
    _fx("USD/ZAR", "US Dollar / South African Rand", "ZAR=X", "em", "USD", "ZAR", 0.0001, 4),
    Instrument("IDX:DXY", "DXY", "US Dollar Index", "GLOBAL_INDEX", "forex", "reference", "ICE", "US", "USD", "IDX", "IDX", "yahoo", "DX-Y.NYB", "America/New_York", "forex_24x5", 0.005, None, 3, unit="pts", volume_type="UNAVAILABLE", note="US Dollar Index reference (delayed Yahoo)."),

    # ---- Indian Exchange-Traded Currency Derivatives (separate from OTC spot) ----
    _fx_deriv("USDINR", "USD/INR Currency Futures (NSE CDS)", "USD"),
    _fx_deriv("EURINR", "EUR/INR Currency Futures (NSE CDS)", "EUR"),
    _fx_deriv("GBPINR", "GBP/INR Currency Futures (NSE CDS)", "GBP"),
    _fx_deriv("JPYINR", "JPY/INR Currency Futures (NSE CDS)", "JPY", 4),

    # ---- Global Commodity Futures (Continuous front-month) ----
    _cmd("GC=F", "GOLD", "COMEX Gold Futures", "GC=F", "metals", "USD/oz", 0.1, 2),
    _cmd("SI=F", "SILVER", "COMEX Silver Futures", "SI=F", "metals", "USD/oz", 0.005, 3),
    _cmd("PL=F", "PLATINUM", "NYMEX Platinum Futures", "PL=F", "metals", "USD/oz", 0.1, 2),
    _cmd("PA=F", "PALLADIUM", "NYMEX Palladium Futures", "PA=F", "metals", "USD/oz", 0.5, 2),
    _cmd("CL=F", "WTI", "WTI Crude Oil Futures", "CL=F", "energy", "USD/bbl", 0.01, 2),
    _cmd("BZ=F", "BRENT", "Brent Crude Oil Futures", "BZ=F", "energy", "USD/bbl", 0.01, 2),
    _cmd("NG=F", "NATGAS", "Henry Hub Natural Gas Futures", "NG=F", "energy", "USD/MMBtu", 0.001, 3),
    _cmd("HO=F", "HEATINGOIL", "ULSD Heating Oil Futures", "HO=F", "energy", "USD/gal", 0.0001, 4),
    _cmd("RB=F", "GASOLINE", "RBOB Gasoline Futures", "RB=F", "energy", "USD/gal", 0.0001, 4),
    _cmd("HG=F", "COPPER", "COMEX Copper Futures", "HG=F", "industrial", "USD/lb", 0.0005, 4),
    _cmd("ZW=F", "WHEAT", "CBOT Wheat Futures", "ZW=F", "agri", "USc/bu", 0.25, 2),
    _cmd("ZC=F", "CORN", "CBOT Corn Futures", "ZC=F", "agri", "USc/bu", 0.25, 2),
    _cmd("ZS=F", "SOYBEANS", "CBOT Soybeans Futures", "ZS=F", "agri", "USc/bu", 0.25, 2),
    _cmd("KC=F", "COFFEE", "ICE Coffee Futures", "KC=F", "agri", "USc/lb", 0.05, 2),
    _cmd("SB=F", "SUGAR", "ICE Sugar #11 Futures", "SB=F", "agri", "USc/lb", 0.01, 2),
    _cmd("CT=F", "COTTON", "ICE Cotton #2 Futures", "CT=F", "agri", "USc/lb", 0.01, 2),
    _cmd("CC=F", "COCOA", "ICE Cocoa Futures", "CC=F", "agri", "USD/MT", 1.0, 0),

    # ---- Spot Precious Metals (explicitly separated from COMEX futures) ----
    _spot_metal("XAU/USD", "Spot Gold (LBMA/OTC)", "XAU"),
    _spot_metal("XAG/USD", "Spot Silver (LBMA/OTC)", "XAG", 3),
    _spot_metal("XPT/USD", "Spot Platinum (LBMA/OTC)", "XPT"),
    _spot_metal("XPD/USD", "Spot Palladium (LBMA/OTC)", "XPD"),

    # ---- Indian MCX Futures (require authorized broker MCX feed) ----
    _mcx("GOLD", "MCX Gold Futures", "INR/10g", 1.0, 0),
    _mcx("GOLDM", "MCX Gold Mini Futures", "INR/10g", 1.0, 0),
    _mcx("SILVER", "MCX Silver Futures", "INR/kg", 1.0, 0),
    _mcx("SILVERM", "MCX Silver Mini Futures", "INR/kg", 1.0, 0),
    _mcx("CRUDEOIL", "MCX Crude Oil Futures", "INR/bbl", 1.0, 0),
    _mcx("NATURALGAS", "MCX Natural Gas Futures", "INR/MMBtu", 0.1, 1),
    _mcx("COPPER", "MCX Copper Futures", "INR/kg", 0.05, 2),
    _mcx("ZINC", "MCX Zinc Futures", "INR/kg", 0.05, 2),
    _mcx("ALUMINIUM", "MCX Aluminium Futures", "INR/kg", 0.05, 2),
    _mcx("LEAD", "MCX Lead Futures", "INR/kg", 0.05, 2),

    # ---- Global Equity Indices & Treasury Yields (Cross-Market / Macro) ----
    Instrument("GLB:SPX", "S&P 500", "S&P 500 Index", "GLOBAL_INDEX", "cross_market", "index", "CME/SP", "US", "SPX", "USD", "USD", "yahoo", "^GSPC", "America/New_York", "us_equity", 0.01, None, 2, unit="pts", volume_type="EXCHANGE_REAL"),
    Instrument("GLB:NDX", "NASDAQ 100", "NASDAQ-100 Index", "GLOBAL_INDEX", "cross_market", "index", "NASDAQ", "US", "NDX", "USD", "USD", "yahoo", "^IXIC", "America/New_York", "us_equity", 0.01, None, 2, unit="pts", volume_type="EXCHANGE_REAL"),
    Instrument("GLB:NI225", "NIKKEI 225", "Nikkei 225 Index", "GLOBAL_INDEX", "cross_market", "index", "TSE", "JP", "N225", "JPY", "JPY", "yahoo", "^N225", "Asia/Tokyo", "us_equity", 0.01, None, 2, unit="pts", volume_type="EXCHANGE_REAL"),
    Instrument("MACRO:US3M", "US 3M Yield", "13-Week US Treasury Yield", "MACRO_INDICATOR", "macro", "yield", "US Treasury", "US", "YIELD", "%", "%", "yahoo", "^IRX", "America/New_York", "us_treasury", 0.001, None, 3, unit="%", volume_type="UNAVAILABLE", note="Annualized yield (%)."),
    Instrument("MACRO:US10Y", "US 10Y Yield", "10-Year US Treasury Yield", "MACRO_INDICATOR", "macro", "yield", "US Treasury", "US", "YIELD", "%", "%", "yahoo", "^TNX", "America/New_York", "us_treasury", 0.001, None, 3, unit="%", volume_type="UNAVAILABLE", note="Annualized yield (%)."),
    Instrument("MACRO:US30Y", "US 30Y Yield", "30-Year US Treasury Yield", "MACRO_INDICATOR", "macro", "yield", "US Treasury", "US", "YIELD", "%", "%", "yahoo", "^TYX", "America/New_York", "us_treasury", 0.001, None, 3, unit="%", volume_type="UNAVAILABLE", note="Annualized yield (%)."),
]

BY_ID: Dict[str, Instrument] = {x.id: x for x in REGISTRY_LIST}


def list_instruments(category: Optional[str] = None, asset_class: Optional[str] = None, provider: Optional[str] = None) -> List[Instrument]:
    out = REGISTRY_LIST
    if category:
        out = [x for x in out if x.category == category]
    if asset_class:
        out = [x for x in out if x.asset_class == asset_class]
    if provider:
        out = [x for x in out if x.provider == provider]
    return out


def get_instrument(iid: str) -> Optional[Instrument]:
    if not iid:
        return None
    if iid in BY_ID:
        return BY_ID[iid]
    up = iid.upper().strip()
    if up in BY_ID:
        return BY_ID[up]
    for x in REGISTRY_LIST:
        if x.symbol.upper() == up or (x.provider_symbol and x.provider_symbol.upper() == up):
            return x
    return None
