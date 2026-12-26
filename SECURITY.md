# Security Policy

## Supported Scope

Security reports apply to the latest commit on the `main` branch of `pl593433/Sierra-Stock-Market-Terminal`.

## Security & Safety Model

- **Localhost binding:** The Python HTTP server binds strictly to `127.0.0.1` (default port `8810`). It is not designed for direct public internet exposure.
- **Read-only financial design:** There are no order placement, modification, or cancellation endpoints.
- **Local credential storage:** Optional broker API credentials entered via the in-app `Data` modal are stored solely in `data/settings.json` (git-ignored) and are never returned to the browser, stored in `localStorage`, or printed to logs.
- **Local mutation guard:** State-changing `POST /api/rt/*` routes enforce `localhost` / `127.0.0.1` `Host`, `Origin`, and `X-Requested-With: marketlab` checks (`_local()` in `app.py`).
- **CSV export safety:** Scanner CSV exports escape RFC-4180 quotes and neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`).

## Reporting a Vulnerability

**Please do not open a public GitHub issue for security vulnerabilities or leaked credentials.**

Instead:
1. Use GitHub **Private Vulnerability Reporting** on this repository (`Security` tab → `Report a vulnerability`), if enabled by the maintainer.
2. Include the affected file/endpoint, reproduction steps, impact assessment, and any suggested fix.
3. **Never include real API keys, tokens, MPINs, TOTP secrets, or personal trading journals** in your report.

## Response Expectations

This is an independent open-source project maintained on a best-effort basis. Maintainers aim to acknowledge valid security reports within **7 days** and publish remediation notes after a fix is verified.
