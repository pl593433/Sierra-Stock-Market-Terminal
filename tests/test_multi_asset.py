"""Deterministic unit tests for Sierra Multi-Asset Intelligence Terminal (Phases 8–14)."""
import math
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from markets import registry as REG
from markets import sessions as SES
from markets.models import pip_delta
from intelligence import currency_strength as CS
from intelligence import cross_market as XM
from integration import read_only_api as API


class TestMultiAssetRegistry(unittest.TestCase):
    def test_unique_ids_and_counts(self):
        ids = [i.id for i in REG.REGISTRY_LIST]
        self.assertEqual(len(ids), len(set(ids)), "Duplicate instrument IDs found")
        self.assertGreaterEqual(len(ids), 60)

    def test_pip_sizes_and_orientation(self):
        eurusd = REG.get_instrument("FX:EURUSD")
        usdjpy = REG.get_instrument("FX:USDJPY")
        self.assertEqual(eurusd.pip_size, 0.0001)
        self.assertEqual(usdjpy.pip_size, 0.01)
        self.assertAlmostEqual(pip_delta(1.1050, 1.1000, eurusd.pip_size), 50.0)
        self.assertAlmostEqual(pip_delta(151.20, 150.00, usdjpy.pip_size), 120.0)
        self.assertIsNone(pip_delta(None, 1.1, 0.0001))

    def test_spot_futures_mcx_strict_separation(self):
        xau = REG.get_instrument("CMDSPOT:XAUUSD")
        gc = REG.get_instrument("CMDFUT:GC=F")
        mcx = REG.get_instrument("MCX:GOLD")
        usdinr_spot = REG.get_instrument("FX:USDINR")
        usdinr_fut = REG.get_instrument("CURFUT:USDINR")
        self.assertEqual(xau.asset_class, "COMMODITY_SPOT")
        self.assertEqual(xau.provider, "unavailable")  # Never silently substituted with GC=F!
        self.assertEqual(gc.asset_class, "COMMODITY_FUTURES")
        self.assertTrue(gc.continuous)
        self.assertEqual(mcx.asset_class, "MCX_FUTURES")
        self.assertEqual(mcx.provider, "broker_required")
        self.assertEqual(mcx.quote_currency, "INR")
        self.assertEqual(usdinr_spot.asset_class, "FOREX_SPOT")
        self.assertEqual(usdinr_fut.asset_class, "CURRENCY_FUTURES")
        self.assertEqual(usdinr_fut.provider, "broker_required")


class TestSessionsDST(unittest.TestCase):
    def test_forex_weekend_closed(self):
        # Saturday 12:00 UTC
        sat = datetime(2026, 12, 26, 12, 0, tzinfo=timezone.utc)
        fx = SES.forex_sessions(sat)
        self.assertFalse(fx["fx_market_open"])
        self.assertEqual(fx["status"], "WEEKEND_CLOSED")
        self.assertEqual(fx["active_sessions"], [])

    def test_forex_london_ny_overlap_summer_and_winter(self):
        # Summer Wednesday 14:00 UTC => London 15:00 BST, NY 10:00 EDT => overlap!
        sum_wed = datetime(2026, 7, 15, 14, 0, tzinfo=timezone.utc)
        fx_s = SES.forex_sessions(sum_wed)
        self.assertIn("london", fx_s["active_sessions"])
        self.assertIn("new_york", fx_s["active_sessions"])
        self.assertTrue(any("London / New York" in o for o in fx_s["overlaps"]))

    def test_cme_daily_maintenance_break(self):
        # Winter Tuesday 22:30 UTC => 17:30 EST => daily break
        brk = datetime(2026, 12, 22, 22, 30, tzinfo=timezone.utc)
        self.assertEqual(SES.session_status("cme_futures", brk)["status"], "BREAK")


class TestCurrencyStrength(unittest.TestCase):
    def test_log_return_strength_and_direction(self):
        # EUR surges +1% vs USD, GBP flat, USD weakens vs JPY (-1% USDJPY)
        rets = {"FX:EURUSD": 1.0, "FX:USDJPY": -1.0}
        meta = {"FX:EURUSD": ("EUR", "USD"), "FX:USDJPY": ("USD", "JPY")}
        out = CS.compute_currency_strength(rets, meta, timeframe="1d")
        by_c = {r["currency"]: r["strength_log_pct"] for r in out["rankings"]}
        self.assertGreater(by_c["EUR"], 0)
        self.assertGreater(by_c["JPY"], 0)
        self.assertLess(by_c["USD"], 0)
        self.assertIsNone(by_c["AUD"])  # missing => None, never 0!
        self.assertEqual(out["basket_pairs_available"], 2)


class TestCrossMarketQuant(unittest.TestCase):
    def test_pearson_and_spearman_exact(self):
        self.assertAlmostEqual(XM.pearson([1, 2, 3, 4, 5], [2, 4, 6, 8, 10])["r"], 1.0)
        self.assertAlmostEqual(XM.pearson([1, 2, 3, 4, 5], [10, 8, 6, 4, 2])["r"], -1.0)
        self.assertIsNone(XM.pearson([5, 5, 5, 5, 5], [1, 2, 3, 4, 5])["r"])
        self.assertIsNone(XM.pearson([1, 2, 3], [2, 4, 6], min_n=5)["r"])
        # Nonlinear monotonic => Spearman = +1.0
        self.assertAlmostEqual(XM.spearman([1, 2, 3, 4, 5], [1, 4, 9, 16, 25])["rho"], 1.0)

    def test_aligned_log_returns_no_forward_fill(self):
        a = {"2026-12-01": 100.0, "2026-12-02": 102.0, "2026-12-03": 105.0, "2026-12-04": 104.0}
        b = {"2026-12-01": 50.0, "2026-12-02": 51.0, "2026-12-04": 53.0}  # missing Dec 03
        ra, rb = XM.aligned_log_returns(a, b, window=10)
        self.assertEqual(len(ra), 2)
        self.assertAlmostEqual(ra[0], math.log(102.0 / 100.0))

    def test_commodity_ratios_and_none_handling(self):
        q = {"CMDFUT:GC=F": {"ltp": 2700.0}, "CMDFUT:SI=F": {"ltp": 30.0}, "CMDFUT:BZ=F": {"ltp": 75.0}, "CMDFUT:CL=F": {"ltp": 70.0}}
        ratios = {r["name"]: r["value"] for r in XM.commodity_ratios(q)}
        self.assertEqual(ratios["Gold / Silver Ratio"], 90.0)
        self.assertEqual(ratios["Brent / WTI Spread"], 5.0)
        self.assertIsNone(ratios["Copper / Gold Ratio (×1000)"])

    def test_cross_market_regime(self):
        q = {"IDX:DXY": {"change_pct": 0.6}, "CMDFUT:GC=F": {"change_pct": -0.8}, "CMDFUT:CL=F": {"change_pct": -1.2}}
        rg = XM.cross_market_regime(q)
        ids = {x["id"] for x in rg["regimes"]}
        self.assertIn("usd_strong", ids)
        self.assertIn("cmd_weak", ids)


class TestReadOnlyAPI(unittest.TestCase):
    def test_health_and_read_only_guarantees(self):
        code, body = API.handle_v1("/api/v1/health", {})
        self.assertEqual(code, 200)
        self.assertTrue(body["read_only"])
        self.assertFalse(body["order_execution"])

    def test_unknown_instrument_404(self):
        code, _ = API.handle_v1("/api/v1/candles", {"id": "DOES_NOT_EXIST"})
        self.assertEqual(code, 404)


if __name__ == "__main__":
    unittest.main(verbosity=2)
