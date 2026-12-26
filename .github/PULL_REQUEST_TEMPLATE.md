## Summary
<!-- Briefly describe what this PR changes and why. -->

## Related Issue
<!-- Closes #... (if applicable) -->

## Type of Change
- [ ] Bug fix (non-breaking change fixing an issue)
- [ ] New feature (read-only, deterministic)
- [ ] Documentation / OSS infrastructure
- [ ] Test / CI improvement
- [ ] Performance or accessibility improvement

## Safety & Preservation Checklist
- [ ] Strictly **read-only** (no order placement, modification, or cancellation added)
- [ ] No mandatory paid APIs or unnecessary LLM calls introduced
- [ ] No secrets, tokens, `data/`, backups, or personal paths included
- [ ] Preserves upstream attribution to `heysanjeevv/market-lab`
- [ ] Preserves existing classic modules (`smart.html`, `sector.html`, `lab.html`) and existing API contracts (or notes breaking changes clearly)
- [ ] Unavailable market values remain explicitly labeled (never silently converted to `0`)

## Verification Performed
<!-- List exact commands run and actual results. Do not claim live-market verification unless actually tested during market hours. -->
- [ ] `.venv/bin/python -B -m unittest tests/test_multi_asset.py -v`
- [ ] `node tests/test_quant_engine.mjs`
- [ ] Python syntax check (`py_compile`) / JS syntax check (`node --check`)
- [ ] Manual browser check (note viewports / themes checked, or state `Not applicable`)

## Screenshots (if UI changed)
<!-- Attach redacted dark/light screenshots if applicable. -->
