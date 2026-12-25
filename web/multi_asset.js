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

        <div class="ma-smc-slot" style="margin-bottom:8px"></div>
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
`;
      el.querySelectorAll("#fx-flt button").forEach(b => b.addEventListener("click", () => { FX_FILTER = b.dataset.f; renderForex(el); }));
      el.querySelectorAll("tr[data-ma-id]").forEach(r => r.addEventListener("click", () => openMAChart(r.dataset.maId, "15m")));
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
        <div class="ma-smc-slot" style="margin-bottom:8px"></div>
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
`;
      el.querySelectorAll("tr[data-ma-id]").forEach(r => r.addEventListener("click", () => openMAChart(r.dataset.maId, "15m")));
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
            <tbody>${(ov.quotes || []).map(q => `<tr data-ma-id="${esc(q.id)}" style="cursor:pointer">
              <td class="mono"><b>${esc(q.symbol)}</b></td>
              <td class="mut mono">${esc(q.asset_class)}</td>
              <td class="num">${fmt(q.ltp, q.price_precision)}</td>
              <td class="num ${(q.change_pct || 0) >= 0 ? "up" : "dn"}">${pct(q.change_pct)}</td>
              <td class="num mut">${ageTxt(q.exchange_age_sec)}</td>
              <td>${freshTag(q.freshness)}</td>
            </tr>`).join("")}</tbody></table></div>
        </div>
        <div class="ma-smc-slot" style="margin-bottom:8px"></div>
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
      el.querySelectorAll("tr[data-ma-id]").forEach(r => r.addEventListener("click", () => openMAChart(r.dataset.maId, "15m")));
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

  // ---------- Interactive TradingView Lightweight Chart + SMC Overlays (Forex / Commodities / Cross-Market) ----------
  let MA_CHART = null, MA_SERIES = null, MA_VWAP = null, MA_PL = [], MA_RO = null, MA_RAF = 0;
  let MA_ID = null, MA_TF = "15m", MA_DATA = null, MA_PREC = 4, MA_BOX = null;
  const MA_LAY = { ob: true, fvg: true, structure: true, liquidity: true, vwap: true };

  function destroyMAChart() {
    if (MA_RAF) { cancelAnimationFrame(MA_RAF); MA_RAF = 0; }
    if (MA_RO) { MA_RO.disconnect(); MA_RO = null; }
    if (MA_CHART) { try { MA_CHART.remove(); } catch (e) {} MA_CHART = null; MA_SERIES = null; MA_VWAP = null; MA_PL = []; }
  }

  function clearAllMASlots() {
    destroyMAChart();
    MA_BOX = null;
    document.querySelectorAll(".ma-smc-slot").forEach(el => { el.innerHTML = ""; });
  }

  function applyMALayers() {
    if (!MA_DATA || !MA_SERIES || !MA_VWAP) return;
    const r = MA_DATA.read || {}, ch = r.chart || {};
    MA_VWAP.setData(MA_LAY.vwap ? (ch.vwap || []) : []);
    const marks = MA_LAY.structure ? (ch.events || []).map(e => ({
      time: e.time,
      position: e.dir === "bull" ? "belowBar" : "aboveBar",
      color: e.dir === "bull" ? cssVar("--bull") : cssVar("--bear"),
      shape: e.dir === "bull" ? "arrowUp" : "arrowDown",
      text: e.type,
    })) : [];
    MA_SERIES.setMarkers(marks.sort((a, b) => a.time - b.time));
    MA_PL.forEach(p => MA_SERIES.removePriceLine(p));
    MA_PL = [];
    const lq = r.liquidity || {};
    if (MA_LAY.liquidity) {
      [["pdh", "PDH", cssVar("--warn")], ["pdl", "PDL", cssVar("--warn")], ["or_hi", "OR HI", cssVar("--tx-2")], ["or_lo", "OR LO", cssVar("--tx-2")]].forEach(([k, t, col]) => {
        if (lq[k] != null) MA_PL.push(MA_SERIES.createPriceLine({ price: lq[k], color: col, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: t }));
      });
    }
  }

  function drawMAOverlay() {
    if (!MA_BOX) return;
    const cv = MA_BOX.querySelector(".ma-overlay"), wrap = MA_BOX.querySelector(".ma-chart-wrap");
    if (!cv || !wrap || !MA_CHART || !MA_SERIES || !MA_DATA) return;
    const dpr = devicePixelRatio || 1, W = wrap.clientWidth, H = wrap.clientHeight;
    if (!W || !H) { MA_RAF = requestAnimationFrame(drawMAOverlay); return; }
    if (cv.width !== W * dpr || cv.height !== H * dpr) {
      cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + "px"; cv.style.height = H + "px";
    }
    const ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const ch = (MA_DATA.read || {}).chart || {}, pw = MA_CHART.timeScale().width();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, Math.max(0, H - 26)); ctx.clip();
    const zone = (z, fill, stroke, lbl) => {
      let a = MA_CHART.timeScale().timeToCoordinate(z.time); if (a == null) a = 0;
      const y1 = MA_SERIES.priceToCoordinate(z.hi), y2 = MA_SERIES.priceToCoordinate(z.lo);
      if (y1 == null || y2 == null) return;
      ctx.fillStyle = fill; ctx.fillRect(a, y1, pw - a, y2 - y1);
      ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.strokeRect(a + 0.5, y1 + 0.5, pw - a, y2 - y1);
      ctx.fillStyle = stroke; ctx.font = "600 9.5px IBM Plex Mono"; ctx.fillText(lbl, Math.max(4, a + 4), y1 - 3);
    };
    if (MA_LAY.ob) (ch.obs || []).forEach(z => zone(z, z.dir > 0 ? `rgba(${cssVar("--bull-rgb")},0.14)` : `rgba(${cssVar("--bear-rgb")},0.14)`, z.dir > 0 ? cssVar("--bull") : cssVar("--bear"), `OB ${fmt(z.lo, MA_PREC)}–${fmt(z.hi, MA_PREC)}`));
    if (MA_LAY.fvg) (ch.fvgs || []).forEach(z => zone(z, `rgba(${cssVar("--warn-rgb")},0.11)`, cssVar("--warn"), `FVG ${fmt(z.lo, MA_PREC)}–${fmt(z.hi, MA_PREC)}`));
    ctx.restore();
    MA_RAF = requestAnimationFrame(drawMAOverlay);
  }

  async function openMAChart(id, tf) {
    // Always target the currently VISIBLE workspace's .ma-smc-slot (prevents hidden Forex slot collision!)
    const box = document.querySelector(".ws-view.on .ma-smc-slot");
    if (!box) return;
    if (id) MA_ID = id;
    if (tf) MA_TF = tf;
    clearAllMASlots();
    MA_BOX = box;
    box.innerHTML = `<div class="panel"><div class="panel-bd mut mono">Loading TradingView chart &amp; SMC overlays for ${esc(MA_ID)} (${esc(MA_TF)})...</div></div>`;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    try {
      const [cRes, sRes] = await Promise.all([
        jget(`/api/v1/candles?id=${encodeURIComponent(MA_ID)}&tf=${encodeURIComponent(MA_TF)}`),
        jget(`/api/v1/structure?id=${encodeURIComponent(MA_ID)}&tf=${encodeURIComponent(MA_TF)}`),
      ]);
      if (MA_BOX !== box) return; // user switched tab while loading
      const candles = cRes.candles || [];
      if (!candles.length) {
        box.innerHTML = `<div class="panel"><div class="panel-bd dn mono">${esc(cRes.error || "No candle data available.")}</div></div>`;
        return;
      }
      MA_PREC = sRes.price_precision ?? 4;
      const minMove = sRes.tick_size || Math.pow(10, -MA_PREC);
      MA_DATA = { candles, read: sRes.read };
      const r = sRes.read || {};
      const st = r.structure && r.structure.last;
      const lq = r.liquidity || {};
      const zRow = zs => zs && zs.length ? zs.map(z => `<div style="padding:3px 0;border-bottom:1px solid var(--border);font:500 10.5px var(--font-mono)">
        <span class="${z.dir > 0 ? "up" : "dn"}">${z.dir > 0 ? "BULL" : "BEAR"}</span> ${fmt(z.lo, MA_PREC)} – ${fmt(z.hi, MA_PREC)} <span class="mut">(${Math.abs(z.dist_pct)}% ${z.dist_pct < 0 ? "below" : "above"})</span>
      </div>`).join("") : '<div class="mut mono" style="font-size:10px">None open</div>';

      box.innerHTML = `
        <div class="panel">
          <div class="panel-hd">
            <div class="panel-title">
              <strong style="font-size:13px">${esc(sRes.symbol || MA_ID)}</strong>
              <span class="mut">${esc(sRes.asset_class || "")} · ${esc(sRes.unit || "")}</span>
              <span class="mono" style="color:var(--tx-0);margin-left:8px">${fmt(cRes.ltp, MA_PREC)}</span>
            </div>
            <div class="panel-acts">
              <div class="seg ma-tfs">
                ${[["1m", "1m"], ["5m", "5m"], ["15m", "15m"], ["30m", "30m"], ["60m", "1H"], ["1d", "1D"]].map(([k, l]) => `<button data-tf="${k}" class="${MA_TF === k ? "on" : ""}">${l}</button>`).join("")}
              </div>
              <button class="btn sm ${MA_LAY.ob ? "on" : ""}" data-ma-lay="ob" type="button">OB</button>
              <button class="btn sm ${MA_LAY.fvg ? "on" : ""}" data-ma-lay="fvg" type="button">FVG</button>
              <button class="btn sm ${MA_LAY.structure ? "on" : ""}" data-ma-lay="structure" type="button">Struct</button>
              <button class="btn sm ${MA_LAY.liquidity ? "on" : ""}" data-ma-lay="liquidity" type="button">Liq</button>
              <button class="btn sm ${MA_LAY.vwap ? "on" : ""}" data-ma-lay="vwap" type="button">VWAP</button>
              <button class="btn sm ma-close" type="button">✕</button>
            </div>
          </div>
          <div class="stk-grid" style="padding:8px">
            <div style="min-width:0">
              <div class="ma-chart-wrap" style="position:relative;height:440px;background:var(--bg-0);border:1px solid var(--border)">
                <div class="ma-chart" style="position:absolute;inset:0"></div>
                <canvas class="ma-overlay" style="position:absolute;inset:0;pointer-events:none;z-index:3"></canvas>
              </div>
              <div class="panel-bd" style="display:flex;gap:5px;flex-wrap:wrap;padding:6px 0 0">
                <span class="mut mono" style="font-size:9.5px">EVENTS</span>
                ${(r.events || []).length ? r.events.map(e => `<span class="tag">${esc(e.time)} ${esc(e.text)}</span>`).join("") : '<span class="mut" style="font-size:10px">No events in current session</span>'}
              </div>
            </div>
            <div class="panel" style="height:fit-content">
              <div class="panel-hd"><div class="panel-title"><strong>SMC Levels &amp; Context</strong></div></div>
              <div class="panel-bd">
                <div style="margin-bottom:10px"><div class="panel-title" style="margin-bottom:4px">Market Structure</div>
                  ${st ? `<div class="${st.dir === "bull" ? "up" : "dn"} mono" style="font-weight:700">${st.type} ${st.dir === "bull" ? "BULLISH ↑" : "BEARISH ↓"} · ${esc(st.time)}</div><div class="mut" style="font-size:10.5px">Break: ${fmt(st.level, MA_PREC)} · ${r.structure.breaks_today} today</div>` : '<div class="mut mono">No break yet</div>'}
                </div>
                <div style="margin-bottom:10px"><div class="panel-title" style="margin-bottom:4px">Order Blocks (${(r.order_blocks || []).length})</div>${zRow(r.order_blocks)}</div>
                <div style="margin-bottom:10px"><div class="panel-title" style="margin-bottom:4px">Fair Value Gaps (${(r.fvgs || []).length})</div>${zRow(r.fvgs)}</div>
                <div style="margin-bottom:10px"><div class="panel-title" style="margin-bottom:4px">Liquidity Reference</div>
                  <div class="mono" style="font-size:10.5px">PDH: ${fmt(lq.pdh, MA_PREC)} · PDL: ${fmt(lq.pdl, MA_PREC)}</div>
                  <div class="mono" style="font-size:10.5px">OR: ${fmt(lq.or_lo, MA_PREC)} – ${fmt(lq.or_hi, MA_PREC)}</div>
                  <div class="mut" style="font-size:10px">${lq.swept && lq.swept.length ? "Swept: " + esc(lq.swept.join(", ")) : "Unswept today"}</div>
                </div>
                <div class="mut mono" style="font-size:9.5px">Source: Yahoo Finance (${esc(cRes.provider_symbol)}) · Vol: ${esc(sRes.volume_type)}</div>
              </div>
            </div>
          </div>
          <div class="formula-note">${esc(sRes.disclaimer || "")}</div>
        </div>`;

      const wrap = box.querySelector(".ma-chart");
      MA_CHART = LightweightCharts.createChart(wrap, {
        width: wrap.clientWidth, height: wrap.clientHeight,
        layout: { background: { color: cssVar("--bg-0") }, textColor: cssVar("--tx-1"), fontFamily: "IBM Plex Mono", fontSize: 10.5 },
        grid: { vertLines: { color: cssVar("--border") }, horzLines: { color: cssVar("--border") } },
        timeScale: { timeVisible: true, borderColor: cssVar("--border-strong"), rightOffset: 6 },
        rightPriceScale: { borderColor: cssVar("--border-strong") },
        localization: { timeFormatter: t => new Date(t * 1000).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) },
      });
      MA_SERIES = MA_CHART.addCandlestickSeries({
        upColor: cssVar("--bull"), downColor: cssVar("--bear"), borderVisible: false,
        wickUpColor: cssVar("--bull"), wickDownColor: cssVar("--bear"),
        priceFormat: { type: "price", precision: MA_PREC, minMove },
      });
      MA_VWAP = MA_CHART.addLineSeries({ color: cssVar("--warn"), lineWidth: 1.2, lineStyle: 2, priceLineVisible: false, lastValueVisible: false });
      MA_SERIES.setData(candles.map(({ volume, ...c }) => c));
      const n = candles.length;
      MA_CHART.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - ({ "1m": 180, "5m": 140, "15m": 120, "30m": 120, "60m": 120, "1d": 180 }[MA_TF] || 120)), to: n + 6 });
      MA_RO = new ResizeObserver(() => { if (MA_CHART && wrap.clientWidth) MA_CHART.applyOptions({ width: wrap.clientWidth, height: wrap.clientHeight }); });
      MA_RO.observe(wrap);
      applyMALayers();
      MA_RAF = requestAnimationFrame(drawMAOverlay);

      box.querySelectorAll(".ma-tfs button").forEach(b => b.addEventListener("click", () => openMAChart(MA_ID, b.dataset.tf)));
      box.querySelectorAll("[data-ma-lay]").forEach(b => b.addEventListener("click", () => {
        const k = b.dataset.maLay; MA_LAY[k] = !MA_LAY[k]; b.classList.toggle("on", MA_LAY[k]); applyMALayers();
      }));
      box.querySelector(".ma-close")?.addEventListener("click", clearAllMASlots);
    } catch (e) {
      box.innerHTML = `<div class="panel"><div class="panel-bd dn mono">Chart load failed: ${esc(e.message)}</div></div>`;
    }
  }

  window.MultiAsset = { renderForex, renderCommodities, renderCrossMarket, renderMacro, openMAChart };

  // Wire nav rail clicks cleanly alongside terminal.js
  document.addEventListener("DOMContentLoaded", () => {
    const map = { forex: renderForex, commodities: renderCommodities, crossmarket: renderCrossMarket, macro: renderMacro };
    document.querySelectorAll("#rail .nav-item[data-ws]").forEach(btn => {
      const ws = btn.dataset.ws;
      btn.addEventListener("click", () => {
        clearAllMASlots();
        if (!map[ws]) return;
        const el = document.getElementById(`ws-${ws}`);
        if (el) map[ws](el);
      });
    });
  });
})();
