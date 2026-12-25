/* ============================================================================
   SIERRA MULTI-ASSET INTELLIGENCE MODULE
   Adds Global Forex, Commodities / MCX, Cross-Market Quant, and Global Macro
   workspaces to the existing monochrome Sierra terminal without altering any
   Indian Market workspace or calculation engine.
   ============================================================================ */
(() => {
  "use strict";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (x, d = 2) => x == null || !isFinite(x) ? "N/A" : Number(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = x => x == null || !isFinite(x) ? "N/A" : `${x > 0 ? "+" : ""}${Number(x).toFixed(2)}%`;
  const pips = x => x == null || !isFinite(x) ? "N/A" : `${x > 0 ? "+" : ""}${Number(x).toFixed(1)}`;
  const ageTxt = sec => sec == null ? "N/A" : sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.round(sec / 60)}m` : `${(sec / 3600).toFixed(1)}h`;
  const freshTag = f => {
    const cls = f === "LIVE" ? "bull" : f === "DELAYED" ? "warn" : f === "STALE" || f === "DISCONNECTED" ? "bear" : "na";
    return `<span class="tag ${cls}">${esc((f || "UNAVAILABLE").replace("_", " "))}</span>`;
  };
  const cssVar = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();

  async function jget(url) {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  let CORR_MODE = "pearson";
  let CORR_WIN = 30;
  let FX_FILTER = "all";
  let CMD_FILTER = "all";

  // ---------- FOREX WORKSPACE ----------
  async function renderForex(el) {
    if (!el) return;
    el.innerHTML = '<div class="empty-state">Loading Global Forex quotes, sessions &amp; G8 currency strength...</div>';
    try {
      const [qRes, sRes, stRes] = await Promise.all([
        jget("/api/v1/quotes?category=forex"),
        jget("/api/v1/forex/sessions"),
        jget("/api/v1/forex/strength"),
      ]);
      const quotes = qRes.quotes || [];
      const spot = quotes.filter(q => q.asset_class === "FOREX_SPOT" || q.asset_class === "GLOBAL_INDEX");
      const deriv = quotes.filter(q => q.asset_class === "CURRENCY_FUTURES");
      const dxy = spot.find(q => q.id === "IDX:DXY");
      const filtered = spot.filter(q => {
        if (FX_FILTER === "major") return ["EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "AUD/USD", "NZD/USD", "USD/CAD"].includes(q.symbol);
        if (FX_FILTER === "jpy") return q.symbol.includes("JPY");
        if (FX_FILTER === "em") return ["USD/INR", "USD/CNH", "USD/SGD", "USD/HKD", "USD/MXN", "USD/ZAR"].includes(q.symbol);
        return true;
      });
      const ranks = stRes.rankings || [];
      const maxAbs = Math.max(0.1, ...ranks.map(r => Math.abs(r.strength_log_pct || 0)));

      el.innerHTML = `
        <div class="dq-strip">
          <span>FOREX MARKET <b>${esc(sRes.status)}</b></span>
          <span>UTC <b>${esc((sRes.utc_time || "").slice(11, 19))}</b></span>
          <span>IST <b>${esc((sRes.ist_time || "").slice(11, 19))}</b></span>
          <span>DXY <b>${dxy && dxy.ltp != null ? fmt(dxy.ltp, 3) : "N/A"}</b> <span class="${(dxy && dxy.change_pct || 0) >= 0 ? "up" : "dn"}">${dxy ? pct(dxy.change_pct) : ""}</span></span>
          <span>OVERLAPS <b>${sRes.overlaps && sRes.overlaps.length ? esc(sRes.overlaps.join(" · ")) : "None active"}</b></span>
          <span class="mut" style="margin-left:auto">Indicative OTC Yahoo feed · delayed</span>
        </div>

        <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
          ${(sRes.sessions || []).map(s => `<div class="kpi" style="${s.active ? "border-color:var(--bull-bd)" : ""}">
            <div class="k" style="display:flex;justify-content:space-between"><span>${esc(s.name)}</span><span class="tag ${s.active ? "bull" : "na"}">${s.active ? "ACTIVE" : "CLOSED"}</span></div>
            <div class="v" style="font-size:15px">${esc(s.local_time)} <span class="mut" style="font-size:10px">${esc(s.timezone.split("/")[1])}</span></div>
            <div class="s">IST ${esc(s.open_ist)}–${esc(s.close_ist)} · UTC ${esc(s.open_utc)}–${esc(s.close_utc)}</div>
          </div>`).join("")}
        </div>

        <div class="grid-2" style="margin-bottom:8px">
          <div class="panel">
            <div class="panel-hd"><div class="panel-title"><strong>G8 Currency Strength</strong> <span class="mut">· Equal-weight log return (${stRes.basket_pairs_available}/${stRes.basket_pairs_total} pairs)</span></div></div>
            <div class="panel-bd">${ranks.map(r => {
              const v = r.strength_log_pct;
              const w = v != null ? Math.min(100, Math.abs(v) / maxAbs * 100) : 0;
              return `<div style="display:grid;grid-template-columns:42px 1fr 68px;gap:8px;align-items:center;padding:4px 0;font:500 11px var(--font-mono)">
                <b>${esc(r.currency)}</b>
                <div style="height:8px;background:var(--bg-0);border:1px solid var(--border);position:relative"><div style="height:100%;width:${w.toFixed(1)}%;background:${(v || 0) >= 0 ? "var(--bull)" : "var(--bear)"}"></div></div>
                <span class="num ${(v || 0) >= 0 ? "up" : "dn"}">${v != null ? (v > 0 ? "+" : "") + v.toFixed(3) + "%" : "N/A"}</span>
              </div>`;
            }).join("")}</div>
            <div class="formula-note">Mean log return across non-reciprocal G8 basket (+base, −quote). Not a probability.</div>
          </div>

          <div class="panel">
            <div class="panel-hd"><div class="panel-title"><strong>Indian Currency Derivatives (NSE CDS)</strong></div><span class="tag na">BROKER REQUIRED</span></div>
            <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Contract</th><th>Exchange</th><th class="r">Lot</th><th>Status</th></tr></thead>
              <tbody>${deriv.map(d => `<tr><td class="mono"><b>${esc(d.symbol)}</b></td><td class="mut">NSE CDS</td><td class="num mut">1,000</td><td>${freshTag(d.freshness)}</td></tr>`).join("")}</tbody></table></div>
            <div class="formula-note">Strictly separated from OTC spot FX. Requires authorized NSE CDS broker feed; never substituted with Yahoo INR=X.</div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-hd">
            <div class="panel-title"><strong>Global Forex Pairs (${filtered.length})</strong></div>
            <div class="seg" id="fx-flt">
              ${[["all", "All"], ["major", "Majors"], ["jpy", "JPY Crosses"], ["em", "EM"]].map(([k, l]) => `<button data-f="${k}" class="${FX_FILTER === k ? "on" : ""}">${l}</button>`).join("")}
            </div>
          </div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Pair</th><th class="r">LTP</th><th class="r">Day Chg %</th><th class="r">Pips</th><th class="r">Prev Close</th><th class="r">Exch Age</th><th>Status</th></tr></thead>
            <tbody>${filtered.map(q => `<tr data-ma-id="${esc(q.id)}" style="cursor:pointer">
              <td class="mono"><b>${esc(q.symbol)}</b></td>
              <td class="num">${fmt(q.ltp, q.price_precision)}</td>
              <td class="num ${(q.change_pct || 0) >= 0 ? "up" : "dn"}">${pct(q.change_pct)}</td>
              <td class="num ${(q.change_pips || 0) >= 0 ? "up" : "dn"}">${pips(q.change_pips)}</td>
              <td class="num mut">${fmt(q.prev_close, q.price_precision)}</td>
              <td class="num mut">${ageTxt(q.exchange_age_sec)}</td>
              <td>${freshTag(q.freshness)}</td>
            </tr>`).join("")}</tbody></table></div>
        </div>
        <div id="ma-smc-panel" style="margin-top:8px"></div>`;
      el.querySelectorAll("#fx-flt button").forEach(b => b.addEventListener("click", () => { FX_FILTER = b.dataset.f; renderForex(el); }));
      el.querySelectorAll("tr[data-ma-id]").forEach(r => r.addEventListener("click", () => loadStructurePanel(r.dataset.maId)));
    } catch (e) {
      el.innerHTML = `<div class="panel"><div class="panel-bd dn mono">Forex API unavailable: ${esc(e.message)}. Restart server (./run.sh) if /api/v1/* was just added.</div></div>`;
    }
  }

  // ---------- COMMODITIES WORKSPACE ----------
  async function renderCommodities(el) {
    if (!el) return;
    el.innerHTML = '<div class="empty-state">Loading Global Commodities, ratios &amp; MCX separation...</div>';
    try {
      const d = await jget("/api/v1/commodities/overview");
      const all = d.quotes || [];
      const futs = all.filter(q => q.asset_class === "COMMODITY_FUTURES");
      const spots = all.filter(q => q.asset_class === "COMMODITY_SPOT");
      const mcx = all.filter(q => q.asset_class === "MCX_FUTURES");
      const ratios = d.ratios || [];

      el.innerHTML = `
        <div class="dq-strip">
          <span>COMEX / NYMEX FUTURES <b>${futs.filter(q => q.ltp != null).length}/${futs.length} live/delayed</b></span>
          <span>LBMA SPOT METALS <b class="wn">UNAVAILABLE ON FREE FEED</b></span>
          <span>MCX (INR) <b class="wn">BROKER REQUIRED</b></span>
        </div>
        <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          ${ratios.map(r => `<div class="kpi">
            <div class="k">${esc(r.name)}</div>
            <div class="v">${r.value != null ? esc(r.value) : "N/A"} <span class="mut" style="font-size:10px">${esc(r.unit)}</span></div>
            <div class="s">${esc(r.formula)}</div>
          </div>`).join("")}
        </div>
        <div class="panel" style="margin-bottom:8px">
          <div class="panel-hd"><div class="panel-title"><strong>Global Commodity Futures (Continuous Front-Month, USD)</strong></div></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Commodity</th><th>Unit</th><th class="r">LTP</th><th class="r">Day Chg %</th><th class="r">Volume</th><th class="r">Exch Age</th><th>Status</th></tr></thead>
            <tbody>${futs.map(q => `<tr data-ma-id="${esc(q.id)}" style="cursor:pointer">
              <td class="mono"><b>${esc(q.symbol)}</b></td>
              <td class="mut mono">${esc(q.unit)}</td>
              <td class="num">${fmt(q.ltp, q.price_precision)}</td>
              <td class="num ${(q.change_pct || 0) >= 0 ? "up" : "dn"}">${pct(q.change_pct)}</td>
              <td class="num mut">${q.volume != null ? fmt(q.volume, 0) : "N/A"}</td>
              <td class="num mut">${ageTxt(q.exchange_age_sec)}</td>
              <td>${freshTag(q.freshness)}</td>
            </tr>`).join("")}</tbody></table></div>
          <div class="formula-note">Unadjusted continuous front-month Yahoo futures. Never substituted for LBMA spot or MCX INR contracts.</div>
        </div>
        <div class="grid-2">
          <div class="panel"><div class="panel-hd"><div class="panel-title"><strong>Spot Precious Metals (LBMA/OTC)</strong></div><span class="tag na">UNAVAILABLE</span></div>
            <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Metal</th><th>Unit</th><th>Status</th></tr></thead>
              <tbody>${spots.map(q => `<tr><td class="mono"><b>${esc(q.symbol)}</b></td><td class="mut">${esc(q.unit)}</td><td>${freshTag(q.freshness)}</td></tr>`).join("")}</tbody></table></div>
          </div>
          <div class="panel"><div class="panel-hd"><div class="panel-title"><strong>Indian MCX Futures (INR)</strong></div><span class="tag na">BROKER REQUIRED</span></div>
            <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Contract</th><th>Unit</th><th>Status</th></tr></thead>
              <tbody>${mcx.map(q => `<tr><td class="mono"><b>${esc(q.symbol)}</b></td><td class="mut">${esc(q.unit)}</td><td>${freshTag(q.freshness)}</td></tr>`).join("")}</tbody></table></div>
          </div>
        </div>
        <div id="ma-smc-panel" style="margin-top:8px"></div>`;
      el.querySelectorAll("tr[data-ma-id]").forEach(r => r.addEventListener("click", () => loadStructurePanel(r.dataset.maId)));
    } catch (e) {
      el.innerHTML = `<div class="panel"><div class="panel-bd dn mono">Commodities API unavailable: ${esc(e.message)}.</div></div>`;
    }
  }

  // ---------- CROSS-MARKET INTELLIGENCE ----------
  async function renderCrossMarket(el) {
    if (!el) return;
    el.innerHTML = '<div class="empty-state">Loading Cross-Market references, regime &amp; correlation matrices...</div>';
    try {
      const [ov, co] = await Promise.all([
        jget("/api/v1/cross-market/overview"),
        jget(`/api/v1/cross-market/correlation?window=${CORR_WIN}`),
      ]);
      const rg = ov.regime || { regimes: [] };
      const labels = co.labels || [];
      const mat = CORR_MODE === "spearman" ? co.spearman : co.pearson;
      const cellBg = v => {
        if (v == null) return "transparent";
        const a = Math.min(0.55, Math.abs(v) * 0.55);
        return v >= 0 ? `rgba(${cssVar("--bull-rgb")},${a.toFixed(2)})` : `rgba(${cssVar("--bear-rgb")},${a.toFixed(2)})`;
      };
      el.innerHTML = `
        <div class="regime-bar">
          <span class="regime-lbl">Cross-Market Regime</span>
          ${rg.regimes.map(t => `<span class="tag ${t.tone === "bull" ? "bull" : t.tone === "bear" ? "bear" : t.tone === "warn" ? "warn" : ""}" title="${esc(t.evidence)}">${esc(t.label)}</span>`).join("")}
          <span class="mut mono" style="margin-left:auto;font-size:9.5px">${esc((rg.evidence || []).join(" · "))}</span>
        </div>
        <div class="panel" style="margin-bottom:8px">
          <div class="panel-hd"><div class="panel-title"><strong>Cross-Asset Reference Board</strong></div></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Instrument</th><th>Class</th><th class="r">LTP</th><th class="r">Day Chg %</th><th class="r">Exch Age</th><th>Status</th></tr></thead>
            <tbody>${(ov.quotes || []).map(q => `<tr>
              <td class="mono"><b>${esc(q.symbol)}</b></td>
              <td class="mut mono">${esc(q.asset_class)}</td>
              <td class="num">${fmt(q.ltp, q.price_precision)}</td>
              <td class="num ${(q.change_pct || 0) >= 0 ? "up" : "dn"}">${pct(q.change_pct)}</td>
              <td class="num mut">${ageTxt(q.exchange_age_sec)}</td>
              <td>${freshTag(q.freshness)}</td>
            </tr>`).join("")}</tbody></table></div>
        </div>
        <div class="panel">
          <div class="panel-hd">
            <div class="panel-title"><strong>Cross-Asset ${CORR_MODE === "spearman" ? "Spearman" : "Pearson"} Return Correlation</strong> <span class="mut">· ${CORR_WIN} shared daily dates</span></div>
            <div class="panel-acts">
              <div class="seg" id="xm-cmode">
                <button data-m="pearson" class="${CORR_MODE === "pearson" ? "on" : ""}">Pearson</button>
                <button data-m="spearman" class="${CORR_MODE === "spearman" ? "on" : ""}">Spearman</button>
              </div>
              <select class="sel" id="xm-cwin">
                <option value="15" ${CORR_WIN === 15 ? "selected" : ""}>15d</option>
                <option value="30" ${CORR_WIN === 30 ? "selected" : ""}>30d</option>
                <option value="60" ${CORR_WIN === 60 ? "selected" : ""}>60d</option>
                <option value="90" ${CORR_WIN === 90 ? "selected" : ""}>90d</option>
              </select>
            </div>
          </div>
          <div class="panel-bd corr-wrap">
            <table class="corr-tbl"><thead><tr><th></th>${labels.map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead>
              <tbody>${labels.map((l, i) => `<tr><th>${esc(l)}</th>${(mat[i] || []).map(c => {
                const val = CORR_MODE === "spearman" ? c.rho : c.r;
                return `<td style="background:${cellBg(val)}" title="n=${c.n} shared dates">${val != null ? val.toFixed(2) : "N/A"}</td>`;
              }).join("")}</tr>`).join("")}</tbody></table>
          </div>
          <div class="formula-note">Aligned daily log returns on exact shared trading dates (no forward-fill of closed markets). Undefined returns N/A.</div>
        </div>`;
      el.querySelectorAll("#xm-cmode button").forEach(b => b.addEventListener("click", () => { CORR_MODE = b.dataset.m; renderCrossMarket(el); }));
      el.querySelector("#xm-cwin")?.addEventListener("change", e => { CORR_WIN = +e.target.value; renderCrossMarket(el); });
    } catch (e) {
      el.innerHTML = `<div class="panel"><div class="panel-bd dn mono">Cross-Market API unavailable: ${esc(e.message)}.</div></div>`;
    }
  }

  // ---------- GLOBAL MACRO WORKSPACE ----------
  async function renderMacro(el) {
    if (!el) return;
    el.innerHTML = '<div class="empty-state">Loading US Treasury yields &amp; official macro calendar references...</div>';
    try {
      const m = await jget("/api/v1/macro/overview");
      const c = m.curves || {};
      const cal = m.calendar || {};
      el.innerHTML = `
        <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
          <div class="kpi"><div class="k">10Y − 3M Yield Spread</div><div class="v ${(c["10Y_minus_3M_pct"] || 0) < 0 ? "dn" : "up"}">${c["10Y_minus_3M_pct"] != null ? c["10Y_minus_3M_pct"].toFixed(3) + "%" : "N/A"}</div><div class="s">${c.inversion_10Y_3M === true ? "Inverted" : c.inversion_10Y_3M === false ? "Normal slope" : "Unavailable"}</div></div>
          <div class="kpi"><div class="k">30Y − 10Y Yield Spread</div><div class="v">${c["30Y_minus_10Y_pct"] != null ? c["30Y_minus_10Y_pct"].toFixed(3) + "%" : "N/A"}</div><div class="s">Long-end curve slope</div></div>
          <div class="kpi"><div class="k">Live Consensus Calendar</div><div class="v mut" style="font-size:14px">N/A</div><div class="s">No fabricated forecasts</div></div>
        </div>
        <div class="panel" style="margin-bottom:8px">
          <div class="panel-hd"><div class="panel-title"><strong>US Treasury Yields</strong></div></div>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tenor</th><th class="r">Yield %</th><th class="r">Day Chg %</th><th class="r">Exch Age</th><th>Status</th></tr></thead>
            <tbody>${(m.yields || []).map(q => `<tr>
              <td class="mono"><b>${esc(q.symbol)}</b></td>
              <td class="num">${q.ltp != null ? fmt(q.ltp, 3) + "%" : "N/A"}</td>
              <td class="num ${(q.change_pct || 0) >= 0 ? "up" : "dn"}">${pct(q.change_pct)}</td>
              <td class="num mut">${ageTxt(q.exchange_age_sec)}</td>
              <td>${freshTag(q.freshness)}</td>
            </tr>`).join("")}</tbody></table></div>
        </div>
        <div class="panel">
          <div class="panel-hd"><div class="panel-title"><strong>Official Macroeconomic Release Sources</strong></div></div>
          <div class="panel-bd">
            <p class="mut" style="margin:0 0 8px">${esc(cal.note || "")}</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${(cal.official_sources || []).map(s => `<a class="btn sm" href="${esc(s.url)}" target="_blank" rel="noopener" style="text-decoration:none">${esc(s.name)} ↗</a>`).join("")}
            </div>
          </div>
        </div>`;
    } catch (e) {
      el.innerHTML = `<div class="panel"><div class="panel-bd dn mono">Macro API unavailable: ${esc(e.message)}.</div></div>`;
    }
  }

  // ---------- Reusable SMC Inspector for any Forex / Commodity symbol ----------
  async function loadStructurePanel(id) {
    const box = document.getElementById("ma-smc-panel"); if (!box) return;
    box.innerHTML = `<div class="panel"><div class="panel-bd mut mono">Running Smart Money structure engine on ${esc(id)} (15m)...</div></div>`;
    try {
      const d = await jget(`/api/v1/structure?id=${encodeURIComponent(id)}&tf=15m`);
      const r = d.read;
      if (!r) { box.innerHTML = `<div class="panel"><div class="panel-bd mut mono">${esc(d.note || "Insufficient bars for SMC structure.")}</div></div>`; return; }
      const st = r.structure && r.structure.last;
      const lq = r.liquidity || {};
      box.innerHTML = `<div class="panel">
        <div class="panel-hd"><div class="panel-title"><strong>SMC Structure · ${esc(d.symbol)} (15m)</strong></div><span class="tag na">OHLC TECHNICAL PATTERN</span></div>
        <div class="panel-bd mono" style="font-size:11px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
          <div><div class="mut">STRUCTURE</div><b class="${st && st.dir === "bull" ? "up" : "dn"}">${st ? `${st.type} ${st.dir.toUpperCase()} (${st.time})` : "None"}</b></div>
          <div><div class="mut">PDH / PDL</div><b>${fmt(lq.pdh, 4)} / ${fmt(lq.pdl, 4)}</b></div>
          <div><div class="mut">OPEN OBs</div><b>${(r.order_blocks || []).length}</b></div>
          <div><div class="mut">OPEN FVGs</div><b>${(r.fvgs || []).length}</b></div>
          <div><div class="mut">SWEPT</div><b>${lq.swept && lq.swept.length ? esc(lq.swept.join(", ")) : "Unswept"}</b></div>
        </div>
        <div class="formula-note">${esc(d.disclaimer || "")}</div>
      </div>`;
    } catch (e) {
      box.innerHTML = `<div class="panel"><div class="panel-bd dn mono">SMC structure failed: ${esc(e.message)}</div></div>`;
    }
  }

  window.MultiAsset = { renderForex, renderCommodities, renderCrossMarket, renderMacro };

  // Wire nav rail clicks cleanly alongside terminal.js
  document.addEventListener("DOMContentLoaded", () => {
    const map = { forex: renderForex, commodities: renderCommodities, crossmarket: renderCrossMarket, macro: renderMacro };
    document.querySelectorAll("#rail .nav-item[data-ws]").forEach(btn => {
      const ws = btn.dataset.ws;
      if (!map[ws]) return;
      btn.addEventListener("click", () => {
        const el = document.getElementById(`ws-${ws}`);
        if (el) map[ws](el);
      });
    });
  });
})();
