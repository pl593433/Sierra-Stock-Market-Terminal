# Roadmap

Planned improvements are tracked below. Items are **not yet implemented** unless explicitly marked complete.

## Near-Term (v0.9.x)
- [ ] Improve Sector Rotation matrix label spacing when 4+ sectors sit at `breadth = 0%`.
- [ ] Add custom workspace preset create / rename / delete UI inside Settings.
- [ ] Expose Z-score, Relative Strength, and OB/FVG lifecycle filter dropdowns inside the Smart Money Scanner toolbar.
- [ ] Expand deterministic unit tests for `sm/smc.py`, `markets/sessions.py` DST edge cases, and `app.py` request validation.
- [ ] Run and publish results of a full 30-minute continuous live-session soak test.

## Medium-Term (v1.0)
- [ ] Add optional read-only NSE CDS / MCX adapters using already-supported broker APIs (strictly separated from OTC FX and COMEX futures).
- [ ] Add rolling historical correlation time-series charts per selected asset pair.
- [ ] Add optional authorized FRED / official macroeconomic calendar integration (preserving explicit `N/A` where consensus data is unavailable).
- [ ] Add keyboard focus-trap and full screen-reader ARIA audit across all drawers and modals.

## Explicitly Out of Scope
- Automatic order execution, order modification, or cancellation.
- Mandatory paid APIs or mandatory LLM subscriptions.
- Fabricated signals, forecasts, probabilities, or simulated order-book depth.
