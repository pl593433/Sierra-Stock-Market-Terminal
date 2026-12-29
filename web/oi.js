/* ============================================================================
   SIERRA TOTAL OI MODULE — Call vs Put Open Interest (Green / Red Line View)
   Uses /api/sm/oi (NSE India Option Chain v3, read-only, delayed public data).
   Zero fabrication: missing/blocked responses show explicit UNAVAILABLE state.
   ============================================================================ */
(() => {
  "use strict";

  const QUICK_SYMS = ["NIFTY", "BANKNIFTY", "FINNIFTY", "MIDCPNIFTY", "SENSEX"];
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const cssVar = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();

  function fmtOI(v) {
    if (v == null || !isFinite(v)) return "N/A";
    const abs = Math.abs(v), sgn = v < 0 ? "-" : "";
    if (abs >= 1e7) return `${sgn}${(abs / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${sgn}${(abs / 1e5).toFixed(2)} L`;
    return `${sgn}${Math.round(abs).toLocaleString("en-IN")}`;
  }
  function fmtSignedOI(v) {
    if (v == null || !isFinite(v)) return "N/A";
    return `${v > 0 ? "+" : ""}${fmtOI(v)}`;
  }
  function fmtPx(v) {
    if (v == null || !isFinite(v)) return "N/A";
    return Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtStrike(v) {
    if (v == null || !isFinite(v)) return "N/A";
    return Number.isInteger(v) ? Number(v).toLocaleString("en-IN") : Number(v).toFixed(2);
  }

  // Persistent small UI state
  let STATE = {
    sym: "NIFTY",
    expiry: "",
    mode: "oi",          // "oi" | "chg" | "total" | "pcr"
    strikeMode: "oi",    // "oi" | "chg"
    strikeSpan: 15,      // +/- strikes around ATM
    auto: true,
    flipColors: false,   // false = Standard India (Put=Green Support, Call=Red Resistance); true = Call=Green, Put=Red
  };
  let DATA = null;
  let TIMER = 0;
  let LINE_CHART = null;
  let LINE_RO = null;
  let STRIKE_RO = null;
  let LOADING = false;

  function colors() {
    const g = cssVar("--bull") || "#22A06B";
    const r = cssVar("--bear") || "#D94C59";
    // Standard Indian OI convention: Put OI = Green (Support), Call OI = Red (Resistance)
    return STATE.flipColors
      ? { call: g, put: r, callLabel: "CALL OI (Green)", putLabel: "PUT OI (Red)" }
      : { call: r, put: g, callLabel: "CALL OI (Red · Resistance)", putLabel: "PUT OI (Green · Support)" };
  }

  function destroyCharts() {
    if (LINE_RO) { try { LINE_RO.disconnect(); } catch (e) {} LINE_RO = null; }
    if (STRIKE_RO) { try { STRIKE_RO.disconnect(); } catch (e) {} STRIKE_RO = null; }
    if (LINE_CHART) { try { LINE_CHART.remove(); } catch (e) {} LINE_CHART = null; }
  }

  function stopTimer() {
    if (TIMER) { clearInterval(TIMER); TIMER = 0; }
  }

  function startTimer() {
    stopTimer();
    if (!STATE.auto) return;
    TIMER = setInterval(() => {
      const ws = document.getElementById("ws-oi");
      if (ws && ws.classList.contains("on")) loadOI(false);
    }, 30000);
  }

  function updateBadge(d) {
    const b = document.getElementById("cnt-oi-pcr");
    if (!b) return;
    if (d && d.ok && d.sym === "NIFTY" && d.pcr_oi != null) b.textContent = d.pcr_oi.toFixed(2);
    else if (d && d.ok && d.pcr_oi != null && b.textContent === "—") b.textContent = d.pcr_oi.toFixed(2);
  }

  async function loadOI(force = false) {
    const el = document.getElementById("ws-oi");
    if (!el || LOADING) return;
    LOADING = true;
    if (!DATA || DATA.sym !== STATE.sym) {
      el.innerHTML = `<div class="empty-state">Loading live Total OI for ${esc(STATE.sym)} from NSE Option Chain v3...</div>`;
    }
    try {
      const params = new URLSearchParams({ sym: STATE.sym });
      if (STATE.expiry) params.set("expiry", STATE.expiry);
      if (force) params.set("fresh", "1");
      const r = await fetch(`/api/sm/oi?${params.toString()}`, { cache: "no-store" });
      const d = await r.json();
      DATA = d;
      if (d && d.expiry && !STATE.expiry) STATE.expiry = d.expiry;
      updateBadge(d);
      render(el);
    } catch (e) {
      DATA = { ok: false, sym: STATE.sym, freshness: "UNAVAILABLE", error: e.message };
      render(el);
    } finally {
      LOADING = false;
    }
  }

  function sliceStrikes(strikes, atm, span) {
    if (!strikes || !strikes.length) return [];
    if (!span || span >= 999 || atm == null) return strikes;
    let idx = 0, best = Infinity;
    strikes.forEach((s, i) => {
      const d = Math.abs(s.strike - atm);
      if (d < best) { best = d; idx = i; }
    });
    return strikes.slice(Math.max(0, idx - span), Math.min(strikes.length, idx + span + 1));
  }

  function freshTag(f) {
    const cls = f === "LIVE" ? "bull" : f === "DELAYED" ? "warn" : f === "MARKET CLOSED" ? "na" : f === "STALE" || f === "UNAVAILABLE" ? "bear" : "na";
    return `<span class="tag ${cls}">${esc(f || "UNAVAILABLE")}</span>`;
  }

  function renderTimelineChart(wrap, d) {
    if (LINE_RO) { try { LINE_RO.disconnect(); } catch (e) {} LINE_RO = null; }
    if (LINE_CHART) { try { LINE_CHART.remove(); } catch (e) {} LINE_CHART = null; }
    wrap.innerHTML = "";
    const hist = (d.history || []).filter(p => p && p.ts);
    if (!window.LightweightCharts || !hist.length) {
      wrap.innerHTML = `<div class="empty-state">No intraday OI timeline points yet.</div>`;
      return;
    }

    const col = colors();
    const bg = cssVar("--bg-2") || "#191b20";
    const tx = cssVar("--tx-1") || "#a1a1aa";
    const bd = cssVar("--border") || "#2c2e34";
    const warn = cssVar("--warn") || "#d4a64a";
    const istOffsetSec = 19800; // Lightweight Charts renders UTC labels; shift to IST wall time

    const chart = LightweightCharts.createChart(wrap, {
      width: wrap.clientWidth || 600,
      height: wrap.clientHeight || 290,
      layout: { background: { color: bg }, textColor: tx, fontFamily: "IBM Plex Mono, monospace", fontSize: 10 },
      grid: { vertLines: { color: bd + "55" }, horzLines: { color: bd + "55" } },
      crosshair: { mode: LightweightCharts.CrosshairMode.Normal },
      rightPriceScale: { borderColor: bd },
      timeScale: { borderColor: bd, timeVisible: true, secondsVisible: true },
      localization: {
        priceFormatter: p => STATE.mode === "pcr" ? Number(p).toFixed(2) : fmtOI(p),
      },
    });
    LINE_CHART = chart;

    const toSeries = (pts, key) => pts.map(p => ({ time: p.ts + istOffsetSec, value: Number(p[key] ?? 0) }));

    // If only 1 point exists, duplicate visually across +/- 30s so a crisp flat green/red reference line renders
    let plotPts = hist;
    if (hist.length === 1) {
      const p0 = hist[0];
      plotPts = [{ ...p0, ts: p0.ts - 60 }, { ...p0, ts: p0.ts }];
    }

    if (STATE.mode === "oi") {
      const ceS = chart.addLineSeries({ color: col.call, lineWidth: 2, title: "CALL OI", priceLineVisible: true, lastValueVisible: true });
      const peS = chart.addLineSeries({ color: col.put, lineWidth: 2, title: "PUT OI", priceLineVisible: true, lastValueVisible: true });
      ceS.setData(toSeries(plotPts, "call_oi"));
      peS.setData(toSeries(plotPts, "put_oi"));
    } else if (STATE.mode === "chg") {
      const ceS = chart.addLineSeries({ color: col.call, lineWidth: 2, title: "CALL ΔOI", priceLineVisible: true, lastValueVisible: true });
      const peS = chart.addLineSeries({ color: col.put, lineWidth: 2, title: "PUT ΔOI", priceLineVisible: true, lastValueVisible: true });
      ceS.setData(toSeries(plotPts, "call_chg_oi"));
      peS.setData(toSeries(plotPts, "put_chg_oi"));
    } else if (STATE.mode === "total") {
      const totS = chart.addLineSeries({ color: warn, lineWidth: 2, title: "TOTAL (CE+PE)", priceLineVisible: true, lastValueVisible: true });
      const netS = chart.addLineSeries({
        color: d.net_oi >= 0 ? col.put : col.call,
        lineWidth: 2,
        lineStyle: LightweightCharts.LineStyle.Dashed,
        title: "NET (PE−CE)",
        priceLineVisible: true,
        lastValueVisible: true,
      });
      totS.setData(toSeries(plotPts, "total_oi"));
      netS.setData(toSeries(plotPts, "net_oi"));
    } else if (STATE.mode === "pcr") {
      const pcrPts = plotPts.filter(p => p.pcr != null);
      const pcrS = chart.addLineSeries({ color: (d.pcr_oi ?? 1) >= 1 ? col.put : col.call, lineWidth: 2, title: "PCR (PE/CE)" });
      pcrS.setData(toSeries(pcrPts, "pcr"));
      pcrS.createPriceLine({ price: 1.0, color: tx, lineWidth: 1, lineStyle: LightweightCharts.LineStyle.Dashed, axisLabelVisible: true, title: "1.00" });
    }

    chart.timeScale().fitContent();

    LINE_RO = new ResizeObserver(() => {
      if (LINE_CHART && wrap.clientWidth > 0 && wrap.clientHeight > 0) {
        LINE_CHART.applyOptions({ width: wrap.clientWidth, height: wrap.clientHeight });
      }
    });
    LINE_RO.observe(wrap);
  }

  function renderStrikeCanvas(wrap, d) {
    if (STRIKE_RO) { try { STRIKE_RO.disconnect(); } catch (e) {} STRIKE_RO = null; }
    wrap.innerHTML = "";
    const rows = sliceStrikes(d.strikes, d.atm_strike, STATE.strikeSpan);
    if (!rows.length) {
      wrap.innerHTML = `<div class="empty-state">No strike data available.</div>`;
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.style.cssText = "width:100%;height:100%;display:block;cursor:crosshair";
    const tip = document.createElement("div");
    tip.className = "oi-tip";
    wrap.appendChild(canvas);
    wrap.appendChild(tip);

    const isChg = STATE.strikeMode === "chg";
    let hoverIdx = -1;

    function draw() {
      const rect = wrap.getBoundingClientRect();
      const W = Math.max(300, Math.floor(rect.width));
      const H = Math.max(220, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      const ctx = canvas.getContext("2d");
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const col = colors();
      const bg = cssVar("--bg-2") || "#191b20";
      const bd = cssVar("--border") || "#2c2e34";
      const tx = cssVar("--tx-1") || "#a1a1aa";
      const tx1 = cssVar("--tx-0") || "#e4e4e7";
      const warn = cssVar("--warn") || "#d4a64a";

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const pad = { l: 54, r: 14, t: 18, b: 38 };
      const pw = W - pad.l - pad.r;
      const ph = H - pad.t - pad.b;

      const vals = rows.flatMap(r => isChg ? [r.ce_chg_oi, r.pe_chg_oi] : [r.ce_oi, r.pe_oi]);
      const maxV = Math.max(1, ...vals.map(v => Math.abs(v || 0)));
      const minV = isChg ? Math.min(0, ...vals) : 0;
      const topV = isChg ? Math.max(0, ...vals) : maxV;
      const span = Math.max(1, topV - minV);
      const yOf = v => pad.t + (topV - v) / span * ph;
      const zeroY = yOf(0);

      // Horizontal grid lines
      ctx.strokeStyle = bd + "88";
      ctx.lineWidth = 1;
      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.fillStyle = tx;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const ticks = 4;
      for (let i = 0; i <= ticks; i++) {
        const val = minV + (span * i) / ticks;
        const y = Math.round(yOf(val)) + 0.5;
        ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
        ctx.fillText(fmtOI(val), pad.l - 6, y);
      }

      // Zero baseline stronger
      ctx.strokeStyle = tx + "88";
      ctx.beginPath(); ctx.moveTo(pad.l, zeroY + 0.5); ctx.lineTo(W - pad.r, zeroY + 0.5); ctx.stroke();

      const step = pw / rows.length;
      const barW = Math.max(2, Math.min(18, step * 0.36));

      // Draw bars
      rows.forEach((r, i) => {
        const cx = pad.l + step * i + step / 2;
        if (i === hoverIdx) {
          ctx.fillStyle = tx1 + "12";
          ctx.fillRect(pad.l + step * i, pad.t, step, ph);
        }
        if (r.strike === d.atm_strike) {
          ctx.save();
          ctx.strokeStyle = warn;
          ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(cx, pad.t); ctx.lineTo(cx, H - pad.b); ctx.stroke();
          ctx.restore();
          ctx.fillStyle = warn;
          ctx.textAlign = "center";
          ctx.textBaseline = "bottom";
          ctx.fillText("ATM", cx, pad.t - 2);
        }

        const cv = isChg ? (r.ce_chg_oi || 0) : (r.ce_oi || 0);
        const pv = isChg ? (r.pe_chg_oi || 0) : (r.pe_oi || 0);

        const cy = yOf(cv);
        ctx.fillStyle = col.call + (i === hoverIdx ? "FF" : "CC");
        ctx.fillRect(cx - barW - 0.5, Math.min(cy, zeroY), barW, Math.max(1, Math.abs(zeroY - cy)));

        const py = yOf(pv);
        ctx.fillStyle = col.put + (i === hoverIdx ? "FF" : "CC");
        ctx.fillRect(cx + 0.5, Math.min(py, zeroY), barW, Math.max(1, Math.abs(zeroY - py)));
      });

      // Overlay crisp Call (red) & Put (green) trend lines linking bar peaks
      if (rows.length > 1) {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = col.call;
        ctx.beginPath();
        rows.forEach((r, i) => {
          const cx = pad.l + step * i + step / 2 - barW / 2 - 0.5;
          const y = yOf(isChg ? (r.ce_chg_oi || 0) : (r.ce_oi || 0));
          if (i === 0) ctx.moveTo(cx, y); else ctx.lineTo(cx, y);
        });
        ctx.stroke();

        ctx.strokeStyle = col.put;
        ctx.beginPath();
        rows.forEach((r, i) => {
          const cx = pad.l + step * i + step / 2 + barW / 2 + 0.5;
          const y = yOf(isChg ? (r.pe_chg_oi || 0) : (r.pe_oi || 0));
          if (i === 0) ctx.moveTo(cx, y); else ctx.lineTo(cx, y);
        });
        ctx.stroke();
      }

      // X-axis strike labels (adaptive stride + ATM clearance so zero overlap)
      const atmIdx = rows.findIndex(r => r.strike === d.atm_strike);
      const labelEvery = Math.max(1, Math.ceil(rows.length / Math.max(4, Math.floor(pw / 60))));
      ctx.fillStyle = tx;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      rows.forEach((r, i) => {
        const isAtm = r.strike === d.atm_strike;
        if (!isAtm) {
          if (i % labelEvery !== 0) return;
          if (atmIdx >= 0 && Math.abs(i - atmIdx) <= 1) return;
        }
        const cx = pad.l + step * i + step / 2;
        ctx.fillStyle = isAtm ? warn : tx;
        ctx.fillText(String(r.strike), cx, H - pad.b + 6);
      });
    }

    canvas.addEventListener("mousemove", e => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const padL = 54, padR = 14;
      const pw = rect.width - padL - padR;
      const idx = Math.floor(((x - padL) / pw) * rows.length);
      if (idx >= 0 && idx < rows.length) {
        hoverIdx = idx;
        draw();
        const r = rows[idx];
        const col = colors();
        tip.style.display = "block";
        tip.innerHTML = `<div class="mono"><b>Strike ${fmtStrike(r.strike)}</b>${r.strike === d.atm_strike ? ' <span class="tag warn">ATM</span>' : ""}</div>
          <div class="mono" style="color:${col.call}">CE OI: <b>${fmtOI(r.ce_oi)}</b> (${fmtSignedOI(r.ce_chg_oi)}) · LTP ${fmtPx(r.ce_ltp)}</div>
          <div class="mono" style="color:${col.put}">PE OI: <b>${fmtOI(r.pe_oi)}</b> (${fmtSignedOI(r.pe_chg_oi)}) · LTP ${fmtPx(r.pe_ltp)}</div>
          <div class="mono mut">PCR: ${r.pcr != null ? r.pcr.toFixed(2) : "N/A"} · CE IV ${r.ce_iv ?? "—"}% / PE IV ${r.pe_iv ?? "—"}%</div>`;
        const left = Math.min(rect.width - 255, Math.max(8, x + 12));
        tip.style.left = `${left}px`;
        tip.style.top = `10px`;
      } else {
        hoverIdx = -1;
        tip.style.display = "none";
        draw();
      }
    });
    canvas.addEventListener("mouseleave", () => { hoverIdx = -1; tip.style.display = "none"; draw(); });

    draw();
    STRIKE_RO = new ResizeObserver(draw);
    STRIKE_RO.observe(wrap);
  }

  function render(el) {
    if (!el) return;
    destroyCharts();

    const col = colors();
    const toolbar = `
      <div class="oi-bar">
        <div class="oi-grp">
          ${QUICK_SYMS.map(s => `<button class="btn sm ${STATE.sym === s ? "primary" : ""}" data-oi-sym="${s}" type="button">${s}</button>`).join("")}
          <form class="oi-sym-form" id="oi-sym-form">
            <input class="inp oi-sym-inp" id="oi-sym-inp" type="text" value="${esc(STATE.sym)}" placeholder="F&O Symbol..." spellcheck="false" autocomplete="off">
            <button class="btn sm" type="submit">Go</button>
          </form>
        </div>
        <div class="oi-grp">
          <select class="sel" id="oi-expiry" aria-label="Expiry Date">
            ${((DATA && DATA.expiries) || []).map(x => `<option value="${esc(x)}" ${x === (DATA && DATA.expiry) ? "selected" : ""}>${esc(x)}</option>`).join("")}
          </select>
          <button class="btn sm" id="oi-flip" type="button" title="Swap Call/Put green-red colors">${STATE.flipColors ? "Call=G / Put=R" : "Put=G / Call=R"}</button>
          <button class="btn sm ${STATE.auto ? "on" : ""}" id="oi-auto" type="button" title="Auto-refresh every 30s">Auto 30s</button>
          <button class="btn sm" id="oi-refresh" type="button">Refresh</button>
        </div>
      </div>`;

    if (!DATA || !DATA.ok) {
      el.innerHTML = `${toolbar}
        <div class="panel"><div class="panel-bd">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
            <h3 style="margin:0">Total OI — ${esc(STATE.sym)}</h3>
            ${freshTag(DATA ? DATA.freshness : "UNAVAILABLE")}
          </div>
          <p class="mut mono" style="margin:0">${esc((DATA && DATA.error) || "Unable to fetch option chain data from NSE India.")}</p>
          <p class="mut" style="font-size:11px;margin-top:8px">Check internet access or verify that <code>${esc(STATE.sym)}</code> is an active NSE F&amp;O symbol. No placeholder or fabricated OI values are displayed.</p>
        </div></div>`;
      bindToolbar(el);
      return;
    }

    const d = DATA;
    const cePct = d.call_pct != null ? d.call_pct : 50;
    const pePct = d.put_pct != null ? d.put_pct : 50;
    const netColor = d.net_oi > 0 ? col.put : d.net_oi < 0 ? col.call : cssVar("--tx-1");
    const biasTxt = d.net_oi > 0 ? "PUT HEAVY · Support" : d.net_oi < 0 ? "CALL HEAVY · Resistance" : "BALANCED";

    const chgPosTotal = Math.max(0, d.call_total_chg_oi) + Math.max(0, d.put_total_chg_oi);
    const ceChgPct = chgPosTotal > 0 ? (Math.max(0, d.call_total_chg_oi) / chgPosTotal) * 100 : 50;
    const peChgPct = chgPosTotal > 0 ? (Math.max(0, d.put_total_chg_oi) / chgPosTotal) * 100 : 50;
    const netChgColor = d.net_chg_oi > 0 ? col.put : d.net_chg_oi < 0 ? col.call : cssVar("--tx-1");

    const tableRows = sliceStrikes(d.strikes, d.atm_strike, 12);
    const maxRowCe = Math.max(1, ...tableRows.map(r => r.ce_oi || 0));
    const maxRowPe = Math.max(1, ...tableRows.map(r => r.pe_oi || 0));
    const histCount = (d.history || []).length;

    el.innerHTML = `${toolbar}
      <div class="oi-meta">
        <span>SOURCE <b>${esc(d.source)}</b></span>
        ${freshTag(d.freshness)}
        <span>UNIT <b>${esc((d.oi_unit || "contracts").toUpperCase())}</b></span>
        <span>EXPIRY <b>${esc(d.expiry)}</b></span>
        <span>EXCHANGE TS <b>${esc(d.exchange_ts || "N/A")}</b></span>
        <span>AGE <b>${d.age_sec != null ? d.age_sec + "s" : "N/A"}</b></span>
        <span>STRIKES <b>${d.strike_count}</b></span>
        <span>SAMPLES TODAY <b>${histCount}</b></span>
        ${d.warning ? `<span class="tag warn">${esc(d.warning)}</span>` : ""}
      </div>

      <div class="oi-kpis">
        <div class="oi-kpi">
          <div class="oi-kl">Spot (${esc(d.sym)})</div>
          <div class="oi-kv">${fmtPx(d.underlying)}</div>
          <div class="oi-ks">ATM ${fmtStrike(d.atm_strike)}</div>
        </div>
        <div class="oi-kpi" style="border-left:3px solid ${col.call}">
          <div class="oi-kl">Call Total OI (CE)</div>
          <div class="oi-kv" style="color:${col.call}">${fmtOI(d.call_total_oi)}</div>
          <div class="oi-ks">ΔOI ${fmtSignedOI(d.call_total_chg_oi)} · ${cePct.toFixed(1)}%</div>
        </div>
        <div class="oi-kpi" style="border-left:3px solid ${col.put}">
          <div class="oi-kl">Put Total OI (PE)</div>
          <div class="oi-kv" style="color:${col.put}">${fmtOI(d.put_total_oi)}</div>
          <div class="oi-ks">ΔOI ${fmtSignedOI(d.put_total_chg_oi)} · ${pePct.toFixed(1)}%</div>
        </div>
        <div class="oi-kpi">
          <div class="oi-kl">Total OI (CE + PE)</div>
          <div class="oi-kv">${fmtOI(d.total_oi)}</div>
          <div class="oi-ks" style="color:${netColor}">Net PE−CE ${fmtSignedOI(d.net_oi)}</div>
        </div>
        <div class="oi-kpi">
          <div class="oi-kl">PCR (OI / ΔOI)</div>
          <div class="oi-kv" style="color:${netColor}">${d.pcr_oi != null ? d.pcr_oi.toFixed(2) : "N/A"}</div>
          <div class="oi-ks">ΔOI ${d.pcr_chg_oi != null ? d.pcr_chg_oi.toFixed(2) : "N/A"} · ${esc(d.bias)}</div>
        </div>
        <div class="oi-kpi">
          <div class="oi-kl">Key OI Levels</div>
          <div class="oi-kv">MP ${fmtStrike(d.max_pain)}</div>
          <div class="oi-ks"><span style="color:${col.call}">Res ${fmtStrike(d.max_ce_strike)}</span> · <span style="color:${col.put}">Sup ${fmtStrike(d.max_pe_strike)}</span></div>
        </div>
      </div>

      <!-- Prominent Green / Red Line Balance Bars -->
      <div class="panel oi-balance-panel">
        <div class="panel-bd oi-balance-grid">
          <div>
            <div class="oi-bal-hd">
              <span style="color:${col.call}">● ${esc(col.callLabel)}: <b>${fmtOI(d.call_total_oi)}</b> (${cePct.toFixed(1)}%)</span>
              <span class="mono" style="color:${netColor};font-weight:600">${biasTxt} · Net ${fmtSignedOI(d.net_oi)}</span>
              <span style="color:${col.put}">● ${esc(col.putLabel)}: <b>${fmtOI(d.put_total_oi)}</b> (${pePct.toFixed(1)}%)</span>
            </div>
            <div class="oi-line-bar">
              <div class="oi-seg" style="width:${cePct}%;background:${col.call}"></div>
              <div class="oi-seg" style="width:${pePct}%;background:${col.put}"></div>
            </div>
          </div>
          <div>
            <div class="oi-bal-hd">
              <span style="color:${col.call}">CE ΔOI: <b>${fmtSignedOI(d.call_total_chg_oi)}</b></span>
              <span class="mono" style="color:${netChgColor}">Intraday Net ΔOI: <b>${fmtSignedOI(d.net_chg_oi)}</b></span>
              <span style="color:${col.put}">PE ΔOI: <b>${fmtSignedOI(d.put_total_chg_oi)}</b></span>
            </div>
            <div class="oi-line-bar thin">
              <div class="oi-seg" style="width:${ceChgPct}%;background:${col.call}"></div>
              <div class="oi-seg" style="width:${peChgPct}%;background:${col.put}"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Dual Analytical Charts -->
      <div class="oi-charts-grid">
        <div class="panel">
          <div class="panel-hd">
            <h3>Total OI Green / Red Line Timeline</h3>
            <div class="oi-tabs">
              ${[["oi", "Total OI"], ["chg", "Change in OI"], ["total", "Combined & Net"], ["pcr", "PCR"]].map(([k, lbl]) =>
                `<button class="btn sm ${STATE.mode === k ? "primary" : ""}" data-oi-mode="${k}" type="button">${lbl}</button>`
              ).join("")}
            </div>
          </div>
          <div class="panel-bd p0">
            <div id="oi-line-wrap" class="oi-chart-box"></div>
            <div class="oi-chart-foot">
              <span><i class="oi-dot" style="background:${col.call}"></i>${esc(col.callLabel)}</span>
              <span><i class="oi-dot" style="background:${col.put}"></i>${esc(col.putLabel)}</span>
              <span class="mut">${histCount <= 1 ? "First snapshot recorded today — timeline builds live every 30–60s during market hours." : `${histCount} recorded IST snapshots today (saved locally in data/oi_history/).`}</span>
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-hd">
            <h3>Strike-wise Call vs Put Profile</h3>
            <div class="oi-tabs">
              <button class="btn sm ${STATE.strikeMode === "oi" ? "primary" : ""}" data-oi-smode="oi" type="button">OI</button>
              <button class="btn sm ${STATE.strikeMode === "chg" ? "primary" : ""}" data-oi-smode="chg" type="button">ΔOI</button>
              <select class="sel oi-span-sel" id="oi-span" aria-label="Strike range">
                <option value="10" ${STATE.strikeSpan === 10 ? "selected" : ""}>±10</option>
                <option value="15" ${STATE.strikeSpan === 15 ? "selected" : ""}>±15</option>
                <option value="25" ${STATE.strikeSpan === 25 ? "selected" : ""}>±25</option>
                <option value="999" ${STATE.strikeSpan === 999 ? "selected" : ""}>All</option>
              </select>
            </div>
          </div>
          <div class="panel-bd p0">
            <div id="oi-strike-wrap" class="oi-chart-box"></div>
            <div class="oi-chart-foot">
              <span>Max CE Strike: <b style="color:${col.call}">${fmtStrike(d.max_ce_strike)}</b> (${fmtOI(d.max_ce_oi)})</span>
              <span>Max PE Strike: <b style="color:${col.put}">${fmtStrike(d.max_pe_strike)}</b> (${fmtOI(d.max_pe_oi)})</span>
              <span class="mut">Vol CE ${fmtOI(d.call_total_vol)} · PE ${fmtOI(d.put_total_vol)}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Compact Option Chain Summary Table (ATM ± 12) -->
      <div class="panel">
        <div class="panel-hd">
          <h3>Option Chain Snapshot (ATM ± 12 Strikes)</h3>
          <span class="mut mono" style="font-size:10px">Read-only · ${d.source_id === "fyers" ? "Live broker feed (FYERS v3)" : "Public delayed NSE data"} · Unit: ${esc(d.oi_unit || "contracts")} · Not investment advice</span>
        </div>
        <div class="panel-bd p0 oi-tbl-wrap">
          <table class="tbl oi-tbl">
            <thead>
              <tr>
                <th>CE ΔOI</th><th>CE Vol</th><th>CE IV</th><th>CE LTP</th><th class="oi-bar-col">CE OI</th>
                <th class="oi-strike-col">STRIKE</th>
                <th class="oi-bar-col" style="text-align:left">PE OI</th><th>PE LTP</th><th>PE IV</th><th>PE Vol</th><th>PE ΔOI</th><th>PCR</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows.map(r => {
                const isAtm = r.strike === d.atm_strike;
                const ceW = ((r.ce_oi || 0) / maxRowCe * 100).toFixed(1);
                const peW = ((r.pe_oi || 0) / maxRowPe * 100).toFixed(1);
                const ceMax = r.strike === d.max_ce_strike;
                const peMax = r.strike === d.max_pe_strike;
                return `<tr class="${isAtm ? "oi-atm-row" : ""}">
                  <td class="num" style="color:${r.ce_chg_oi > 0 ? col.call : r.ce_chg_oi < 0 ? col.put : ""}">${fmtSignedOI(r.ce_chg_oi)}</td>
                  <td class="num mut">${fmtOI(r.ce_vol)}</td>
                  <td class="num mut">${r.ce_iv != null ? r.ce_iv.toFixed(1) : "—"}</td>
                  <td class="num">${fmtPx(r.ce_ltp)}</td>
                  <td class="num oi-cell-bar ce">
                    <div class="oi-mini-bg" style="width:${ceW}%;background:${col.call}40"></div>
                    <span>${ceMax ? "★ " : ""}${fmtOI(r.ce_oi)}</span>
                  </td>
                  <td class="num oi-strike-col">${fmtStrike(r.strike)}${isAtm ? ' <span class="tag warn">ATM</span>' : ""}</td>
                  <td class="num oi-cell-bar pe" style="text-align:left">
                    <div class="oi-mini-bg" style="width:${peW}%;background:${col.put}40"></div>
                    <span>${fmtOI(r.pe_oi)}${peMax ? " ★" : ""}</span>
                  </td>
                  <td class="num">${fmtPx(r.pe_ltp)}</td>
                  <td class="num mut">${r.pe_iv != null ? r.pe_iv.toFixed(1) : "—"}</td>
                  <td class="num mut">${fmtOI(r.pe_vol)}</td>
                  <td class="num" style="color:${r.pe_chg_oi > 0 ? col.put : r.pe_chg_oi < 0 ? col.call : ""}">${fmtSignedOI(r.pe_chg_oi)}</td>
                  <td class="num">${r.pcr != null ? r.pcr.toFixed(2) : "—"}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    bindToolbar(el);
    renderTimelineChart(el.querySelector("#oi-line-wrap"), d);
    renderStrikeCanvas(el.querySelector("#oi-strike-wrap"), d);
  }

  function bindToolbar(el) {
    el.querySelectorAll("[data-oi-sym]").forEach(btn => {
      btn.addEventListener("click", () => {
        STATE.sym = btn.dataset.oiSym;
        STATE.expiry = "";
        loadOI(false);
      });
    });
    const form = el.querySelector("#oi-sym-form");
    if (form) {
      form.addEventListener("submit", e => {
        e.preventDefault();
        const v = (el.querySelector("#oi-sym-inp").value || "").trim().toUpperCase();
        if (!v) return;
        STATE.sym = v;
        STATE.expiry = "";
        loadOI(false);
      });
    }
    const exp = el.querySelector("#oi-expiry");
    if (exp) exp.addEventListener("change", () => { STATE.expiry = exp.value; loadOI(false); });
    const flip = el.querySelector("#oi-flip");
    if (flip) flip.addEventListener("click", () => { STATE.flipColors = !STATE.flipColors; render(el); });
    const auto = el.querySelector("#oi-auto");
    if (auto) auto.addEventListener("click", () => {
      STATE.auto = !STATE.auto;
      auto.classList.toggle("on", STATE.auto);
      if (STATE.auto) startTimer(); else stopTimer();
    });
    const ref = el.querySelector("#oi-refresh");
    if (ref) ref.addEventListener("click", () => loadOI(true));

    el.querySelectorAll("[data-oi-mode]").forEach(b => b.addEventListener("click", () => {
      STATE.mode = b.dataset.oiMode;
      render(el);
    }));
    el.querySelectorAll("[data-oi-smode]").forEach(b => b.addEventListener("click", () => {
      STATE.strikeMode = b.dataset.oiSmode;
      render(el);
    }));
    const span = el.querySelector("#oi-span");
    if (span) span.addEventListener("change", () => { STATE.strikeSpan = Number(span.value); render(el); });
  }

  window.TotalOI = { loadOI, render };

  document.addEventListener("DOMContentLoaded", () => {
    // Background badge fetch for NIFTY PCR once after load (non-blocking)
    setTimeout(async () => {
      try {
        const r = await fetch("/api/sm/oi?sym=NIFTY", { cache: "no-store" });
        const d = await r.json();
        updateBadge(d);
      } catch (e) {}
    }, 2500);

    document.querySelectorAll("#rail .nav-item[data-ws]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.dataset.ws === "oi") {
          loadOI(false);
          startTimer();
        } else {
          stopTimer();
          destroyCharts();
        }
      });
    });

    // Also react if user presses keyboard shortcut "O" (hash changes or class changes)
    const wsEl = document.getElementById("ws-oi");
    if (wsEl) {
      const mo = new MutationObserver(() => {
        if (wsEl.classList.contains("on") && !DATA) { loadOI(false); startTimer(); }
        else if (wsEl.classList.contains("on") && !TIMER) { startTimer(); }
        else if (!wsEl.classList.contains("on")) { stopTimer(); }
      });
      mo.observe(wsEl, { attributes: true, attributeFilter: ["class"] });
    }

    // Re-render OI charts cleanly when dark/light theme toggles
    const themeMo = new MutationObserver(() => {
      if (wsEl && wsEl.classList.contains("on") && DATA && DATA.ok) render(wsEl);
    });
    themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  });
})();
