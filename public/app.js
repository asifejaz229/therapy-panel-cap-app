// Pages for the Forecast free therapy hours panel-cap replay app. Hash routes: #/overview, #/providers, #/methods, #/provider/<id>, #/config, #/sessions, #/definitions
let D, R, AGREED, sortKey = "blocked", sortDir = -1, step = 3, filt = { q: "", panelOn: true, closedNow: false, pilots: false, elig: false, co: false, nr: false, clinic: "" };
const $ = s => document.querySelector(s);
const n0 = x => x == null || isNaN(x) ? "–" : Math.round(x).toLocaleString("en-US");
const n1 = x => x == null || isNaN(x) ? "–" : (Math.round(x * 10) / 10).toLocaleString("en-US");
const pc = (a, b) => b ? `${(100 * a / b).toFixed(1)}%` : "–";
const usd = x => x == null ? "–" : x >= 1e6 ? `$${(x / 1e6).toFixed(2)}M` : x >= 1e4 ? `$${Math.round(x / 1e3)}k` : `$${Math.round(x).toLocaleString("en-US")}`;
const rng = (a, b, f = n0) => `${f(a)}–${f(b)}`;
const fd = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { day: "numeric", month: "short", timeZone: "UTC" });
const fdy = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const addDays = (d, k) => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
const mondayOf = d => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
const KIND = { p: "Panel patient seen (seen by this therapist before)", n: "First visit with this therapist (seen)", l: "Booked but lost: no-show or change under 24 h",
  b: "Booked, status not closed", f: "Free template hour: nobody booked it", x: "Not bookable: time off or blocked" };
const SW = { p: "#36B37E", n: "#4C9AFF", l: "#FF991F", b: "#8993A4", f: "#FFFFFF", x: "#C1C7D0" };
const DAYN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function loadAgreed() {
  try { return { ...ENGINE.DEFAULTS, kept: D.meta.newKept, ...JSON.parse(localStorage.getItem("ffhcfg") || localStorage.getItem("v3cfg") || "{}") }; }
  catch { return { ...ENGINE.DEFAULTS, kept: D.meta.newKept }; }
}
function cfgLine() {
  const c = R.cfg;
  return `<p class="cfgline">Agreed config: over-opened target <b>${c.target}%</b> · decay ${c.decay} · template ×${c.tf} · window from ${fd(R.D.meta.weeks[R.start])} · data through ${fd(D.meta.dataThrough)}</p>`;
}

// ---------- shared pieces ----------
function legend(withRules = true) {
  return `<div class="legend">${Object.entries(KIND).map(([k, l]) => `<span><i class="sw" style="background:${SW[k]};border-color:${k === "f" ? "#A5ADBA" : SW[k]}"></i>${l}</span>`).join("")}
  ${withRules ? `<span><i class="sw" style="background:repeating-linear-gradient(45deg,#fff 0 3px,#FFBDAD 3px 6px);border-color:#DE350B"></i>Free but closed to new patients today</span>
  <span><i class="sw" style="background:#B3F5FF;border-color:#00A3BF"></i>Free and open under a checked-out count</span>
  <span><i class="sw" style="background:#00A3BF"></i>Booking the forecast offers a new patient (1 booking = 1 h)</span>` : ""}</div>`;
}


// ---------- KPI strip: two rows of five. Row 1 = capacity to blocked hours; row 2 = what the forecast would recover (overview = all providers, provider page = one provider) ----------
function kpiStrip(s, scope, o = {}) {
  const k = R.cfg.kept, d = R.cfg.dollars, months = Math.max(0.01, o.months || 1);
  const c = (cls, v, l, p) => `<div class="kpi ${cls}"><div class="v">${v}</div><div class="l">${l}</div><div class="pct">${p}</div></div>`;
  const okRate = s.openC ? 100 * s.trueC / s.openC : null;
  const rate = okRate == null ? "–" : `<span class="ok">${okRate.toFixed(1)}% correct</span> · <span class="err">${(100 - okRate).toFixed(1)}% error rate: ${n0(s.overC)} over-opened hours</span>`;
  return `<div class="kpis kpis5">
   ${c("", n0(s.tpl) + " h", "Total capacity: template hours", scope)}
   ${c("", n0(s.filled) + " h", "Booked hours", `${pc(s.filled, s.tpl)} of capacity · ${n0(s.bk)} visits`)}
   ${c("green", n0(s.used) + " h", "Completed hours (checked out)", `${pc(s.used, s.tpl)} of capacity · ${pc(s.used, s.filled)} of booked · ${n0(s.nc)} visits`)}
   ${c("", n0(s.free) + " h", "Unfilled hours", `${pc(s.free, s.tpl)} of capacity`)}
   ${c("red", n0(s.blocked) + " h", "Unfilled and blocked by the head count", `${n0(s.freeBlocked)} h including partial free time (${pc(s.freeBlocked, s.free)} of unfilled)`)}
  </div>
  <div class="kpis kpis5">
   ${c("hl", n0(s.openC), `Bookings the forecast would have offered at those calendars${o.weeks != null ? ", " + n0(o.weeks) + " weeks" + (o.provs != null ? " at " + o.provs + " therapists" : "") : ""}`, `${pc(s.openC, s.blocked)} of the blocked hours`)}
   ${c("green", n0(s.trueC), "Of those, hours that really stayed free. The rest would have competed with panel patients", rate)}
   ${c("hl", rng(s.refLo, s.refHi), "New-patient bookings that would have filled them (estimated range)", `refill ${s.trueC ? (100 * s.refLo / s.trueC).toFixed(0) : 0}–${s.trueC ? (100 * s.refHi / s.trueC).toFixed(0) : 0}% of the really free hours`)}
   ${c("hl", rng(s.compLo, s.compHi), `Completed visits at ${(100 * k).toFixed(0)}% kept`, `conversion: ${(100 * k).toFixed(0)}% of booked hours complete`)}
   ${c("green", `${usd(s.usdLo)}–${usd(s.usdHi)}`, `Revenue at $${d} per completed visit (${usd(s.usdLo / months)}–${usd(s.usdHi / months)} a month)`, `+${pc(s.compLo, s.nc)} to +${pc(s.compHi, s.nc)} on completed visits`)}
  </div>`;
}

// ---------- Interactive charts (drawn at the container's real width, so text never scales) ----------
// spec: { x: labels, xPrefix, series: [{ name, color, values (null = gap), kind: "line" | "bar", dash }], h, yFmt, zero, min0, ref: { value, label } }
// Bars stack. Hover shows a crosshair and a tooltip; legend pills hide or show a series; "Show table" lists the values.
const CHARTS = [];
function chart(spec) {
  CHARTS.push({ h: 260, yFmt: n0, hidden: new Set(), table: false, ...spec });
  return `<div class="lc2" data-i="${CHARTS.length - 1}"></div>`;
}
function lineChart(spec) { return chart(spec); }
function weeklyChart(rows, { h = 240, keys, colors, labels, line, lineLabel }) {
  const series = keys.map((k, j) => ({ name: labels[j], color: colors[j], kind: "bar", values: rows.map(r => r[k] || 0) }));
  if (line) series.push({ name: lineLabel || "Line", color: "#172B4D", kind: "line", values: rows.map(r => r[line] || 0) });
  return chart({ x: rows.map(r => fd(r.w)), xPrefix: "Week of ", series, h, min0: true });
}
function niceStep(range, n) {
  const raw = range / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
}
function chartLinePaths(values, sx, sy) {
  let d = "", previous = -1;
  const gaps = [];
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) return;
    const point = `${sx(i).toFixed(1)} ${sy(v).toFixed(1)}`;
    if (previous >= 0 && i > previous + 1) {
      gaps.push(`M${sx(previous).toFixed(1)} ${sy(values[previous]).toFixed(1)} L${point}`);
    }
    d += `${previous >= 0 && previous === i - 1 ? "L" : "M"}${point} `;
    previous = i;
  });
  return { d, gaps };
}
function drawChart(el) {
  const sp = CHARTS[+el.dataset.i]; if (!sp) return;
  const fmt = (s, v, i) => !Number.isFinite(v) ? (sp.missingLabels?.[i] || "No value") : (s.fmt || sp.yFmt)(v);
  const sw = s => s.kind === "bar" ? `background:${s.color}` : s.dash ? `background:repeating-linear-gradient(90deg,${s.color} 0 5px,transparent 5px 8px)` : `background:${s.color}`;
  const pills = sp.series.map((s, j) => `<button type="button" data-j="${j}" class="${sp.hidden.has(s.name) ? "off" : ""}"><i class="${s.kind === "bar" ? "bar" : ""}" style="${sw(s)}"></i>${s.name}</button>`).join("");
  const tbl = `<table><tr><th class="l">${sp.xPrefix ? "Week" : "Month"}</th>${sp.series.map(s => `<th>${s.name}</th>`).join("")}</tr>${sp.x.map((l, i) => `<tr><td class="l">${l}</td>${sp.series.map(s => `<td>${fmt(s, s.values[i], i)}</td>`).join("")}</tr>`).join("")}</table>`;
  el.innerHTML = `<div class="lc2-top"><div class="lc2-leg">${pills}</div><button type="button" class="tbtn">${sp.table ? "Hide table" : "Show table"}</button></div><div class="lc2-plot"></div><p class="lc2-note small sub" hidden></p><div class="lc2-tbl" ${sp.table ? "" : "hidden"}>${tbl}</div>`;
  el.querySelectorAll(".lc2-leg button").forEach(b => b.onclick = () => { const nm = sp.series[+b.dataset.j].name; if (sp.hidden.has(nm)) sp.hidden.delete(nm); else sp.hidden.add(nm); drawChart(el); });
  el.querySelector(".tbtn").onclick = () => { sp.table = !sp.table; drawChart(el); };

  const plot = el.querySelector(".lc2-plot");
  const W = Math.max(300, Math.floor(plot.clientWidth) || 600), H = sp.h, pl = 56, pr = 14, pt = 10, pb = 28, w = W - pl - pr, ht = H - pt - pb;
  const vis = sp.series.filter(s => !sp.hidden.has(s.name)), bars = vis.filter(s => s.kind === "bar"), lines = vis.filter(s => s.kind !== "bar");
  const n = sp.x.length, stack = i => bars.reduce((a, s) => a + (s.values[i] || 0), 0);
  const vals = [...lines.flatMap(s => s.values), ...(bars.length ? sp.x.map((_, i) => stack(i)) : [])].filter(v => v != null && isFinite(v));
  if (!vals.length) { plot.innerHTML = `<p class="sub small" style="padding:24px 0">Nothing to show: every series is hidden or has no data.</p>`; return; }
  let lo = Math.min(...vals, sp.ref ? sp.ref.value : Infinity, sp.zero ? 0 : Infinity, bars.length ? 0 : Infinity), hi = Math.max(...vals, sp.ref ? sp.ref.value : -Infinity, sp.zero ? 0 : -Infinity);
  if (sp.min0) lo = Math.min(0, lo);
  if (lo === hi) hi = lo + 1;
  const step = niceStep(hi - lo, 4); lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step;
  const sy = v => pt + ht * (1 - (v - lo) / (hi - lo));
  const sx = i => pl + w * (i + 0.5) / n;   // half-step inset at both ends keeps edge labels and markers inside the plot
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img">`;
  for (let v = lo; v <= hi + step / 2; v += step) s += `<line x1="${pl}" x2="${W - pr}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}" stroke="#EBECF0"/><text x="${pl - 8}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end" class="ax">${(sp.tickFmt || sp.yFmt)(v)}</text>`;
  if (sp.zero) s += `<line x1="${pl}" x2="${W - pr}" y1="${sy(0).toFixed(1)}" y2="${sy(0).toFixed(1)}" stroke="#97A0AF" stroke-width="1.5"/>`;
  if (sp.ref) s += `<line x1="${pl}" x2="${W - pr}" y1="${sy(sp.ref.value).toFixed(1)}" y2="${sy(sp.ref.value).toFixed(1)}" stroke="#DE350B" stroke-dasharray="6 4"/><text x="${W - pr}" y="${(sy(sp.ref.value) - 5).toFixed(1)}" text-anchor="end" class="ax" fill="#DE350B">${sp.ref.label}</text>`;
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(w / 64))));
  sp.x.forEach((l, i) => { if (i % every === 0) s += `<text x="${sx(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="ax">${l}</text>`; });
  s += `<rect class="hband" y="${pt}" height="${ht}" fill="#DEEBFF" opacity="0.7" style="display:none"/>`;
  if (bars.length) {
    const bw = Math.max(2, Math.min(34, w / n * 0.72));
    for (let i = 0; i < n; i++) { let base = 0; bars.forEach(b => { const v = b.values[i] || 0; if (v > 0) { s += `<rect x="${(sx(i) - bw / 2).toFixed(1)}" y="${sy(base + v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0.5, sy(base) - sy(base + v)).toFixed(1)}" fill="${b.color}" rx="1.5"/>`; } base += v; }); }
  }
  let hasGaps = false;
  lines.forEach(se => {
    const { d, gaps } = chartLinePaths(se.values, sx, sy);
    if (gaps.length) hasGaps = true;
    gaps.forEach(gap => {
      s += `<path class="lc2-gap" d="${gap}" fill="none" stroke="${se.color}" stroke-width="1.5" stroke-dasharray="2 6" opacity="0.5"><title>Visual connector only: no values are estimated between these observations.</title></path>`;
    });
    s += `<path class="lc2-line" d="${d}" fill="none" stroke="${se.color}" stroke-width="2.25" ${se.dash ? 'stroke-dasharray="6 4"' : ""} stroke-linejoin="round" stroke-linecap="round"/>`;
    se.values.forEach((v, i) => { if (v == null || !isFinite(v)) return; const lone = (i === 0 || se.values[i - 1] == null) && (i === n - 1 || se.values[i + 1] == null); if (n <= 14 || lone) s += `<circle cx="${sx(i).toFixed(1)}" cy="${sy(v).toFixed(1)}" r="3.5" fill="${se.color}" stroke="#fff" stroke-width="1.5"/>`; });
  });
  const note = el.querySelector(".lc2-note");
  if (hasGaps) {
    note.hidden = false;
    note.textContent = "Faint dotted connectors span missing observations for visual continuity only, not predictions. Hover or show the table for excluded-week reasons.";
  }
  s += `<line class="hline" y1="${pt}" y2="${pt + ht}" stroke="#97A0AF" stroke-dasharray="3 3" style="display:none"/>` + lines.map((se, k) => `<circle class="hdot" data-k="${k}" r="5" fill="${se.color}" stroke="#fff" stroke-width="2" style="display:none"/>`).join("") + "</svg>";
  plot.innerHTML = s + `<div class="lc2-tip"></div>`;
  const svg = plot.querySelector("svg"), tip = plot.querySelector(".lc2-tip"), hb = svg.querySelector(".hband"), hl = svg.querySelector(".hline"), dots = svg.querySelectorAll(".hdot");
  const hide = () => { tip.style.display = "none"; hb.style.display = "none"; hl.style.display = "none"; dots.forEach(d => d.style.display = "none"); };
  plot.onmouseleave = hide;
  plot.onmousemove = e => {
    const r = svg.getBoundingClientRect(), mx = (e.clientX - r.left) * W / r.width;
    if (mx < pl - 4 || mx > W - pr + 4) { hide(); return; }
    const i = Math.max(0, Math.min(n - 1, Math.floor((mx - pl) / w * n)));
    const x = sx(i);
    if (bars.length) { const cw = w / n; hb.setAttribute("x", (x - cw / 2).toFixed(1)); hb.setAttribute("width", cw.toFixed(1)); hb.style.display = ""; }
    hl.setAttribute("x1", x.toFixed(1)); hl.setAttribute("x2", x.toFixed(1)); hl.style.display = "";
    lines.forEach((se, k) => { const v = se.values[i], d = dots[k]; if (v == null || !isFinite(v)) d.style.display = "none"; else { d.setAttribute("cx", x.toFixed(1)); d.setAttribute("cy", sy(v).toFixed(1)); d.style.display = ""; } });
    const rows = vis.map(se => `<div class="r"><span><i style="background:${se.color}"></i>${se.name}</span><b>${fmt(se, se.values[i], i)}</b></div>`).join("");
    tip.innerHTML = `<div class="th">${(sp.xPrefix || "") + sp.x[i]}</div>${rows}${bars.length > 1 ? `<div class="r tot"><span>Total</span><b>${(sp.yFmt)(stack(i))}</b></div>` : ""}`;
    tip.style.display = "block";
    const tw = tip.offsetWidth, px = x * r.width / W; let tx = px + 14; if (tx + tw > r.width) tx = px - tw - 14; tip.style.left = Math.max(0, tx) + "px"; tip.style.top = pt + 6 + "px";
  };
}
function drawCharts() { document.querySelectorAll(".lc2").forEach(drawChart); }
const monthLabel = m => new Date(m + "-15T12:00:00Z").toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });


// All providers, replay window: only provider-weeks where the forecast made a prediction (holiday, short and new-calendar weeks are skipped by the guardrails).
function accuracy() {
  const W = D.meta.weeks, wk = [];
  for (let i = R.start; i < R.NW; i++) {
    const r = { w: W[i], n: 0, act: 0, fc: 0, whole: 0, open: 0, over: 0, tpl: 0, ae: 0 };
    D.providers.forEach((p, pi) => { const q = R.P[pi]; if (q.fc[i] == null) return; r.n++; r.act += p.free[i]; r.fc += q.fc[i]; r.whole += p.fw[i]; r.open += q.open[i]; r.over += q.over[i]; r.tpl += p.tpl[i]; r.ae += Math.abs(q.fc[i] - p.free[i]); });
    wk.push(r);
  }
  const mo = {}; wk.forEach(r => { const m = r.w.slice(0, 7), t = mo[m] || (mo[m] = { n: 0, act: 0, fc: 0, whole: 0, open: 0, over: 0, tpl: 0, ae: 0 }); Object.keys(t).forEach(k => t[k] += r[k]); });
  const ms = Object.keys(mo).sort(), M = k => ms.map(m => mo[m].n ? k(mo[m]) : null);
  const T = wk.reduce((a, r) => { Object.keys(r).forEach(k => { if (k !== "w") a[k] = (a[k] || 0) + r[k]; }); return a; }, {});
  const lab = wk.map(r => fd(r.w)), nz = f => wk.map(r => r.n ? f(r) : null);
  const drift = 100 * (T.fc - T.act) / Math.max(1, T.tpl);
  return `<h2>Real vs predicted free hours</h2>
  <p class="sub">Every chart uses the same provider-weeks: the ones where the forecast made a prediction (${n0(T.n)} provider-weeks; holiday, short-week and new-calendar weeks are skipped by the guardrails).
   Over the replay window the forecast ran <b>${Math.abs(drift).toFixed(1)}%</b> of template hours ${drift >= 0 ? "above" : "below"} the real free hours, and missed by <b>${(T.ae / Math.max(1, T.n)).toFixed(2)} h</b> per provider-week on average.</p>
  <div class="card"><h3>Free hours each week, all providers: real vs predicted</h3>
   <p class="small sub">Real free hours are the hours left unbooked at week end. The forecast is made on Monday from the previous ${R.cfg.hist} weeks. The lower lines show what the rule then offers: bookings after the safety margin, against the whole hours that really stayed free.</p>
   ${lineChart({ x: lab, xPrefix: "Week of ", min0: true, h: 300,
     missingLabels: wk.map(r => `Not evaluated: ${D.meta.holidays[r.w] ? "holiday week (" + D.meta.holidays[r.w] + ")" : "no eligible provider-weeks"}`), series: [
     { name: "Real free hours", color: "#172B4D", values: nz(r => r.act) },
     { name: "Predicted free hours", color: "#00A3BF", values: nz(r => r.fc), dash: true },
     { name: "Whole hours that really stayed free", color: "#36B37E", values: nz(r => r.whole) },
     { name: "Bookings offered (after margin)", color: "#FF991F", values: nz(r => r.open) }] })}</div>
  <div class="cols">
   <div class="card"><h3>Forecast bias by month</h3><p class="small sub">Predicted minus real free hours, as a % of template hours. Zero is perfect; below zero hides free time.</p>
    ${lineChart({ x: ms.map(monthLabel), zero: true, yFmt: v => v.toFixed(1) + "%", xLabels: 12, series: [{ name: "Predicted − real, % of template", color: "#6554C0", values: M(t => 100 * (t.fc - t.act) / Math.max(1, t.tpl)) }] })}</div>
   <div class="card"><h3>Average miss by month</h3><p class="small sub">Average of |predicted − real| free hours per provider-week. Lower is better.</p>
    ${lineChart({ x: ms.map(monthLabel), min0: true, yFmt: v => v.toFixed(1) + " h", xLabels: 12, series: [{ name: "Average miss, hours per provider-week", color: "#DE350B", values: M(t => t.ae / t.n) }] })}</div>
  </div>
  <div class="cols">
   <div class="card"><h3>Over-opened share by month</h3><p class="small sub">Share of offered bookings that were not really free by week end. The margin is re-fitted every week to hold the target.</p>
    ${lineChart({ x: ms.map(monthLabel), min0: true, yFmt: v => v.toFixed(1) + "%", xLabels: 12, ref: { value: R.cfg.target, label: `target ${R.cfg.target}%` }, series: [{ name: "Over-opened, % of offered", color: "#DE350B", values: M(t => t.open ? 100 * t.over / t.open : null) }] })}</div>
   <div class="card"><h3>How much of the free time the rule opens</h3><p class="small sub">Bookings offered as a % of the whole hours that really stayed free: the price of the safety margin.</p>
    ${lineChart({ x: ms.map(monthLabel), min0: true, yFmt: v => v.toFixed(0) + "%", xLabels: 12, series: [{ name: "Offered, % of whole free hours", color: "#FF991F", values: M(t => t.whole ? 100 * t.open / t.whole : null) }] })}</div>
  </div>`;
}

// One provider, weeks since the panel started.
function providerCharts(p, q, from) {
  const W = D.meta.weeks, ix = []; for (let i = from; i < R.NW; i++) ix.push(i);
  const lab = ix.map(i => fd(W[i])), g = (f) => ix.map(i => q.fc[i] == null ? null : f(i));
  const missingLabels = ix.map(i => `Not evaluated: ${q.guard[i] || "no prediction"}`);
  const err = g(i => q.fc[i] - p.free[i]), valid = err.filter(v => v != null);
  const mean = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0, mae = valid.length ? valid.reduce((a, b) => a + Math.abs(b), 0) / valid.length : 0;
  return `<h2>Real vs predicted free hours</h2>
  <p class="sub">${valid.length} of ${ix.length} weeks had a prediction (the others are guardrail weeks: holiday, short week or too little history).
   ${valid.length ? `On average the forecast was ${mean >= 0 ? "+" : ""}${mean.toFixed(1)} h from the real free hours and missed by ${mae.toFixed(1)} h a week.` : ""}</p>
  <div class="cols">
   <div class="card"><h3>Free hours each week: real vs predicted</h3>
    ${lineChart({ x: lab, xPrefix: "Week of ", min0: true, missingLabels, series: [
      { name: "Real free hours", color: "#172B4D", values: ix.map(i => p.free[i]) },
      { name: "Predicted free hours", color: "#00A3BF", values: g(i => q.fc[i]), dash: true },
      { name: "Whole hours that really stayed free", color: "#36B37E", values: ix.map(i => p.fw[i]) },
      { name: "Bookings offered (after margin)", color: "#FF991F", values: g(i => q.open[i]) }] })}</div>
   <div class="card"><h3>Error each week</h3><p class="small sub">Predicted minus real free hours (above zero = predicted more than stayed free), and offered bookings that were not really free.</p>
    ${lineChart({ x: lab, xPrefix: "Week of ", zero: true, missingLabels, yFmt: v => v.toFixed(0) + " h", series: [
      { name: "Predicted − real free hours", color: "#6554C0", values: err },
      { name: "Over-opened bookings", color: "#DE350B", values: g(i => q.over[i]) }] })}</div>
  </div>`;
}

// ---------- Overview ----------
function overview() {
  const o = ENGINE.org(R), W = D.meta.weeks, months = o.weeksInWindow / 4.345;
  const rows = [];
  for (let i = R.start; i < R.NW; i++) {
    const r = { w: W[i], blocked: 0, trueC: 0, overC: 0 };
    D.providers.forEach((p, pi) => { const q = R.P[pi]; if (q.closed[i]) { r.blocked += p.fw[i]; r.trueC += Math.min(q.open[i], p.fw[i]); r.overC += q.over[i]; } });
    r.rest = Math.max(0, r.blocked - r.trueC); rows.push(r);
  }
  return `<h1>Opening blocked therapy hours with forecast free therapy hours</h1>
  <p class="sub">Replay window ${fdy(W[R.start])} to ${fdy(addDays(D.meta.lastWeek, 6))} (${o.weeksInWindow} weeks, ${o.providers} therapists with the panel cap on).
  1 booking = 1 hour. Lakehouse staging data, synced from production.</p>
  <h2>Capacity to dollars (replay window)</h2>
  ${kpiStrip(o, `${o.providers} providers with the cap on or evaluated`, { months, weeks: o.openWC, provs: o.provOpenC })}
  <div>
   <div class="card"><h3>Weekly: free hours blocked by head count, and what the forecast recovers</h3>
    ${weeklyChart(rows, { keys: ["trueC", "rest"], colors: ["#00A3BF", "#FFBDAD"], labels: ["Recovered by the forecast (really free)", "Still blocked (the forecast kept it back)"], line: null })}
    <p class="small sub">Over-opened bookings at closed calendars (not shown as bars): ${n0(o.overC)} in the window.</p></div>
  </div>
  ${accuracy()}`;
}

// ---------- Shared helpers: cap method today, clinics ----------
// From the nightly table: open = Active rows below the threshold; checkedout = closed by Active rows but open when only
// patients already seen (checked out) count; newrule = closed under both, so only the forecast rule can open it.
function methodOf(p) {
  const n = p.now;
  if (!n.en || !(n.thr > 0) || n.hc == null) return "off";
  if (n.hc < n.thr) return "open";
  return n.seen < n.thr ? "checkedout" : "newrule";
}
const MLAB = { off: "Panel off", open: "Open today", checkedout: "Unblocked by checked-out cap", newrule: "Needs new rule" };
const MTAG = { off: "grey", open: "o", checkedout: "co", newrule: "nr" };
const mTag = m => `<span class="tag ${MTAG[m]}">${MLAB[m]}</span>`;
const clName = e => D.clinics[e.c].name;
const clNames = p => p.clinics.map(clName);
const arrOf = (p, e, k) => (e && e[k]) || p[k];
const sumTo = (a, from, to) => { let s = 0; for (let i = Math.max(0, from); i < Math.min(to, a.length); i++) s += a[i] || 0; return s; };

// ---------- Cap methods ----------
function methods() {
  const g = { open: [], checkedout: [], newrule: [] };
  let off = 0;
  D.providers.forEach((p, pi) => { const m = methodOf(p); if (m === "off") off++; else g[m].push({ p, pi, q: R.P[pi] }); });
  const closed = g.checkedout.length + g.newrule.length, capped = closed + g.open.length;
  const hrs = a => a.reduce((s, x) => s + Math.floor(x.p.next.free || 0), 0);
  const offer = a => a.reduce((s, x) => s + x.q.next.open, 0), offerN = a => a.filter(x => x.q.next.open > 0).length;
  const rows = [];
  for (let i = R.start; i < R.NW; i++) {
    const r = { w: D.meta.weeks[i], co: 0, nr: 0 };
    D.providers.forEach((p, pi) => { const q = R.P[pi]; if (q.closed[i]) { if (q.seenClosed[i]) r.nr++; else r.co++; } });
    rows.push(r);
  }
  const list = (a, title) => `<div class="card"><h3>${title} (${a.length})</h3>
   <div class="tablewrap short"><table><thead><tr><th class="l">Provider id</th><th class="l">Clinics</th><th class="l">State</th><th>Threshold</th><th>Active rows</th><th>Seen</th><th>Free h next week</th><th>Forecast offers next week</th><th>Weeks closed (replay)</th></tr></thead><tbody>
   ${a.slice().sort((x, y) => (y.p.next.free || 0) - (x.p.next.free || 0)).map(({ p, pi, q }) => { const s = ENGINE.summ(R, pi, R.start, R.NW);
     return `<tr class="click" data-id="${p.id}"><td class="l">${p.id}${p.pilot ? '<span class="tag pilot">PILOT</span>' : ""}</td><td class="l">${clNames(p).join(", ") || "–"}</td><td class="l">${p.state || ""}</td>
     <td>${p.now.thr}</td><td>${p.now.hc}</td><td>${p.now.seen}</td><td>${n0(Math.floor(p.next.free || 0))}</td><td>${n0(q.next.open)}</td><td>${s.closedWeeks} / ${s.capWeeks}</td></tr>`; }).join("")}
   </tbody></table></div></div>`;
  return `<h1>Which providers each cap method opens</h1>
  <p class="sub">Today's state from the nightly table of ${fd(D.meta.goldNight)}, ${capped} providers with the panel on and a threshold above 0 (${off} more have the panel off).
  Next-week hours are the whole free hours on the live calendar for the week of ${fd(D.meta.nextWeek)}.
  <a href="#/compare">Compare the three rules: KPIs, pros and cons →</a></p>
  <div class="kpis">
   <div class="kpi"><div class="v">${capped}</div><div class="l">Providers with the cap on</div></div>
   <div class="kpi green"><div class="v">${g.open.length}</div><div class="l">Open today under the head count of Active rows</div></div>
   <div class="kpi red"><div class="v">${closed}</div><div class="l">Closed today by the head count of Active rows (${n0(hrs([...g.checkedout, ...g.newrule]))} free h next week)</div></div>
   <div class="kpi hl"><div class="v">${g.checkedout.length}</div><div class="l"><b>Unblocked by the checked-out cap</b>: closed by Active rows, open when only patients already seen count. ${n0(hrs(g.checkedout))} free h next week</div></div>
   <div class="kpi" style="border-left:4px solid #C25100"><div class="v">${g.newrule.length}</div><div class="l"><b>Need the new rule</b>: still closed when only seen patients count. ${n0(hrs(g.newrule))} free h next week</div></div>
   <div class="kpi hl"><div class="v">${offerN(g.newrule)} / ${n0(offer(g.newrule))}</div><div class="l">Of the providers who need the new rule, how many the forecast would open next week, and its bookings</div></div>
  </div>
  <div class="box info"><b>Checked-out cap</b>: the same threshold, but only Active panel patients the provider has already seen (a checked-out visit) count toward it. Patients who are only booked do not.
  <b>Needs new rule</b>: seen patients alone reach the threshold, so this method cannot open the calendar. The forecast rule decides it by free hours.
  The checked-out cap opens every free hour with no limit on how many new patients join; the forecast rule offers a number of bookings.</div>
  <div class="card"><h3>Week by week: providers closed by the head count of Active rows, and which method opens them</h3>
   ${weeklyChart(rows, { keys: ["co", "nr"], colors: ["#0747A6", "#C25100"], labels: ["Unblocked by the checked-out cap", "Still closed: need the new rule"], line: null, h: 200 })}
   <p class="small sub">Providers per replay week. Weeks before the nightly table use head counts rebuilt from Galaxy's panel history (marked "estimated" on the provider page).</p></div>
  <div class="cols">${list(g.checkedout, "Unblocked by the checked-out cap")}${list(g.newrule, "Need the new rule")}</div>`;
}

// ---------- Compare caps ----------
// All three rules over the same provider-weeks: cap on and head counts known.
function compareStats(D, R) {
  const z = () => ({ openW: 0, hours: 0, noSpare: 0, recovered: 0, provs: 0, lastOpen: 0, lastHours: 0, usdLo: 0, usdHi: 0 });
  let last = R.NW - 1;
  while (last > R.start && D.meta.holidays[D.meta.weeks[last]]) last--;
  const t = { last, weeks: 0, closedWeeks: 0, blocked: 0, head: z(), seen: z(), fc: z(), fcOver: 0, fcOfferedClosed: 0, unseen: 0, reopenedW: 0, weekly: [] };
  for (let i = R.start; i < R.NW; i++) t.weekly.push({ w: D.meta.weeks[i], blocked: 0, seen: 0, fc: 0 });
  D.providers.forEach((p, pi) => {
    const q = R.P[pi], [lo, hi] = R.rates[pi], rec = { seen: 0, fc: 0 };
    for (let i = R.start; i < R.NW; i++) {
      if (!q.capped[i] || q.closed[i] == null) continue;
      const fw = p.fw[i], wk = t.weekly[i - R.start];
      t.weeks++; t.fcOver += q.over[i];
      [["head", !q.closed[i], fw], ["seen", !q.seenClosed[i], fw], ["fc", q.open[i] > 0, q.open[i]]].forEach(([k, open, h]) => {
        if (!open) return;
        t[k].openW++; t[k].hours += h; if (fw === 0) t[k].noSpare++;
        if (i === last) { t[k].lastOpen++; t[k].lastHours += h; }
      });
      if (!q.closed[i]) continue;
      const got = Math.min(q.open[i], fw);
      t.closedWeeks++; t.blocked += fw; wk.blocked += fw;
      t.fcOfferedClosed += q.open[i]; rec.fc += got; wk.fc += got;
      if (!q.seenClosed[i]) { rec.seen += fw; wk.seen += fw; t.reopenedW++; t.unseen += Math.max(0, p.hc[i] - p.seen[i]); }
    }
    ["seen", "fc"].forEach(k => {
      t[k].recovered += rec[k]; if (rec[k] > 0) t[k].provs++;
      t[k].usdLo += rec[k] * lo * R.cfg.kept * R.cfg.dollars; t[k].usdHi += rec[k] * hi * R.cfg.kept * R.cfg.dollars;
    });
  });
  return t;
}
function compare() {
  const t = compareStats(D, R), { head, seen, fc } = t;
  const now = { head: 0, seen: 0, fc: 0 };
  D.providers.forEach((p, pi) => { const m = methodOf(p); if (m === "off") return; if (m === "open") now.head++; if (m !== "newrule") now.seen++; if (R.P[pi].next.open > 0) now.fc++; });
  const holNext = D.meta.holidays[D.meta.nextWeek], lw = fd(D.meta.weeks[t.last]);
  const unseen = t.reopenedW ? t.unseen / t.reopenedW : 0;
  const card = (cls, name, how, x) => `<div class="kpi ${cls}"><div class="l"><b>${name}</b><br>${how}</div>
    <div class="v">${n0(x.recovered)} h</div><div class="pct">recovered at closed calendars (${pc(x.recovered, t.blocked)} of ${n0(t.blocked)} blocked h)</div></div>`;
  const row = (label, a, b, c, note) => `<tr><td class="l">${label}${note ? `<div class="small sub">${note}</div>` : ""}</td><td>${a}</td><td>${b}</td><td>${c}</td></tr>`;
  const sec = label => `<tr><th class="l" colspan="4">${label}</th></tr>`;
  const money = x => `${usd(x.usdLo)}–${usd(x.usdHi)}`;
  const pc1 = [
    ["How it decides", "Active panel rows (booked or seen) ≥ threshold → closed to new patients.", "Only Active rows already seen (a checked-out visit) count toward the same threshold.", "Predicts next week's free hours from the calendar's history, keeps a safety margin and offers the rest."],
    ["Pros", ["Already live; easy to explain", "Counts booked patients the provider has not seen yet", "Nothing to build"],
      ["Same threshold and settings; only the count changes", "Patients who never came stop blocking", "Recovers the most hours in the replay"],
      ["Works on hours, the thing that actually runs out", "Limits intake: a number of new bookings per week", "Tunable safety target, with holiday, short-week and new-calendar guardrails", "Accuracy can be measured every week"]],
    ["Cons", ["Counts heads, not hours: blocks free time", "No-shows and never-seen rows keep a calendar closed", "No limit on intake while open"],
      ["Booked but not yet seen patients do not count, so a burst of bookings is invisible to it", "No limit on intake once open", "Still counts heads; calendars where seen patients reach the threshold stay closed"],
      ["Harder to explain (a forecast and a margin)", "Needs a scheduled job and a Galaxy change to use its number", "Recovers fewer hours: the margin holds some back", "Can be wrong: some offered hours do not stay free", "Offers nothing to very new calendars"]],
  ];
  const cell = v => Array.isArray(v) ? `<ul>${v.map(x => `<li>${x}</li>`).join("")}</ul>` : v;
  return `<h1>Compare the three cap rules</h1>
  <p class="sub">The same ${n0(t.weeks)} provider-weeks (cap on, ${fd(D.meta.weeks[R.start])} to ${fd(addDays(D.meta.lastWeek, 6))}). ${n0(t.closedWeeks)} of them were closed by today's head count with ${n0(t.blocked)} whole free hours.
   <a href="#/methods">Which providers each rule opens today →</a></p>
  <div class="kpis cmp">
   ${card("red", "Booking based (today)", "Head count of Active rows", head)}
   ${card("hl", "Checked-out based", "Head count of seen patients", seen)}
   ${card("green", "Forecast based", "Free therapy hours forecast", fc)}
  </div>
  <div class="card"><h3>KPIs side by side</h3><table class="cmpt">
   <tr><th class="l">Measure</th><th>Booking based</th><th>Checked-out based</th><th>Forecast based</th></tr>
   ${sec("Access: what new patients get")}
   ${row("Provider-weeks open to new patients", `${n0(head.openW)} (${pc(head.openW, t.weeks)})`, `${n0(seen.openW)} (${pc(seen.openW, t.weeks)})`, `${n0(fc.openW)} (${pc(fc.openW, t.weeks)})`)}
   ${row("Hours open to new patients, all calendars", n0(head.hours), n0(seen.hours), n0(fc.hours), "Head counts open every free hour; the forecast offers a number of bookings")}
   ${row("Blocked hours recovered", "0", n0(seen.recovered), n0(fc.recovered), "Hours that really stayed free at calendars closed today")}
   ${row("Providers who get blocked hours back", "0", n0(seen.provs), n0(fc.provs))}
   ${row(`Providers open, week of ${lw}`, n0(head.lastOpen), n0(seen.lastOpen), n0(fc.lastOpen), "Latest non-holiday week")}
   ${row(`Hours open, week of ${lw}`, n0(head.lastHours), n0(seen.lastHours), n0(fc.lastHours))}
   ${row("Providers open next week", n0(now.head), n0(now.seen), n0(now.fc), holNext ? `Week of ${fd(D.meta.nextWeek)} is a ${holNext} week: the forecast's holiday guardrail offers nothing` : `Week of ${fd(D.meta.nextWeek)}`)}
   ${sec("Safety for panel patients")}
   ${row("Limit on how many new patients can book", "None while open, zero while closed", "None while open", "A set number of hours a week")}
   ${row("Open weeks where the calendar ended with no free hour", `${n0(head.noSpare)} (${pc(head.noSpare, head.openW)})`, `${n0(seen.noSpare)} (${pc(seen.noSpare, seen.openW)})`, `${n0(fc.noSpare)} (${pc(fc.noSpare, fc.openW)})`, "New patients could be booking into a calendar the panel filled")}
   ${row("Offered hours that did not stay free, all calendars", "no limit set", "no limit set", `${n0(t.fcOver)} (${pc(t.fcOver, fc.hours)})`)}
   ${row("Active rows never seen, left out of the count", "0", `${unseen.toFixed(0)} a reopened week`, "not used: it looks at booked hours", "Patients booked ahead or who never came. Average over the weeks the checked-out count reopens; older weeks are estimated")}
   ${sec("Estimated value of the recovered hours (window total)")}
   ${row(`Revenue at $${R.cfg.dollars} per completed visit`, "$0", money(seen), money(fc), `Same refill range and ${(100 * R.cfg.kept).toFixed(0)}% kept for both`)}
  </table></div>
  <div class="card"><h3>Blocked hours recovered, week by week</h3>
   ${lineChart({ x: t.weekly.map(r => fd(r.w)), xPrefix: "Week of ", min0: true, h: 280, series: [
     { name: "Blocked by the head count", color: "#DE350B", values: t.weekly.map(r => r.blocked), dash: true },
     { name: "Checked-out based", color: "#0747A6", values: t.weekly.map(r => r.seen) },
     { name: "Forecast based", color: "#36B37E", values: t.weekly.map(r => r.fc) }] })}</div>
  <div class="card"><h3>Pros and cons</h3><table class="cmpt procon">
   <tr><th class="l"></th><th class="l">Booking based</th><th class="l">Checked-out based</th><th class="l">Forecast based</th></tr>
   ${pc1.map(([l, ...v]) => `<tr><td class="l"><b>${l}</b></td>${v.map(x => `<td class="l">${cell(x)}</td>`).join("")}</tr>`).join("")}</table></div>
  <div class="box warn"><b>Read with care.</b> "Recovered" means hours that were still free in the final calendar, not bookings that would certainly have happened. The checked-out figure assumes every such hour is offered with no intake limit, so it is an upper bound and not like for like with the forecast.
   Older head counts are rebuilt from Galaxy's panel history; "allow at threshold" settings and admin overrides are not simulated.</div>`;
}

// ---------- Providers ----------
let ROWS = null, CROWS = null, view = "provider";
function buildRows() {
  const NW = R.NW, q13 = NW - 13;
  ROWS = []; CROWS = [];
  D.providers.forEach((p, pi) => {
    const s = ENGINE.summ(R, pi, R.start, NW), r13 = ENGINE.summ(R, pi, q13, NW), r4 = ENGINE.summ(R, pi, NW - 4, NW), e = ENGINE.eligible(R, pi), m = methodOf(p);
    const base = { pi, id: p.id, state: p.state || "", cred: p.cred || "", pilot: p.pilot, elig: e.ok, panelStart: p.panelStart || "",
      thr: p.now.thr, hc: p.now.hc, seen: p.now.seen, en: p.now.en, method: m, closedNow: m === "checkedout" || m === "newrule" };
    ROWS.push({ ...base, clinic: clNames(p).join(", "), clinics: p.clinics.map(x => x.c),
      tplWk: r13.tpl / 13, tplMo: r4.tpl, tplQ: r13.tpl, free13: sumTo(p.free, q13, NW), nc: r13.nc, nl: r13.nl, oB13: sumTo(p.oB, q13, NW), oC13: sumTo(p.oC, q13, NW),
      blocked: s.blocked, closedWeeks: s.closedWeeks, capWeeks: s.capWeeks, openC: s.openC, trueC: s.trueC, over: s.over, safe: s.evalW ? 100 * s.safeW / s.evalW : null,
      refLo: s.refLo, refHi: s.refHi, usdLo: s.usdLo, usdHi: s.usdHi });
    p.clinics.forEach(ce => { const t = arrOf(p, ce, "tpl");
      CROWS.push({ ...base, clinic: clName(ce), cid: ce.c, tplWk: sumTo(t, q13, NW) / 13, tplMo: sumTo(t, NW - 4, NW), tplQ: sumTo(t, q13, NW), free13: sumTo(arrOf(p, ce, "free"), q13, NW),
        nc: sumTo(arrOf(p, ce, "nc"), q13, NW), nl: sumTo(arrOf(p, ce, "nl"), q13, NW), oB13: sumTo(arrOf(p, ce, "oB"), q13, NW), oC13: sumTo(arrOf(p, ce, "oC"), q13, NW) });
    });
  });
}
const PCOLS = [["id", "Provider id", "l"], ["clinic", "Clinics", "l"], ["state", "State", "l"], ["panelStart", "Panel since", "l"], ["thr", "Threshold"], ["hc", "Active rows now"], ["seen", "Seen now"],
  ["closedNow", "Now"], ["method", "Cap method", "l"], ["tplWk", "Template h/week"], ["tplMo", "Template h, 4 wk"], ["tplQ", "Template h, 13 wk"], ["nc", "Completed, 13 wk"], ["nl", "Lost, 13 wk"],
  ["oB13", "Out-of-schedule booked, 13 wk"], ["oC13", "Out-of-schedule completed, 13 wk"],
  ["closedWeeks", "Weeks closed"], ["blocked", "Blocked free h"], ["openC", "Forecast offers there"], ["trueC", "Really free"], ["over", "Over-opened"], ["safe", "Safe weeks"],
  ["refLo", "New patients (est.)"], ["usdLo", "Revenue (est.)"]];
const CCOLS = [["id", "Provider id", "l"], ["clinic", "Clinic", "l"], ["state", "State", "l"], ["thr", "Threshold"], ["hc", "Active rows now"], ["seen", "Seen now"], ["closedNow", "Now"],
  ["method", "Cap method", "l"], ["tplWk", "Template h/week"], ["tplMo", "Template h, 4 wk"], ["tplQ", "Template h, 13 wk"], ["free13", "Free h, 13 wk"], ["nc", "Completed, 13 wk"], ["nl", "Lost, 13 wk"],
  ["oB13", "Out-of-schedule booked, 13 wk"], ["oC13", "Out-of-schedule completed, 13 wk"]];
function cellOf(r, k) {
  switch (k) {
    case "id": return `<td class="l"><b>${r.id}</b>${r.pilot ? '<span class="tag pilot">PILOT</span>' : ""}${r.elig ? '<span class="tag elig">ELIGIBLE</span>' : ""}<div class="small sub">${r.cred}</div></td>`;
    case "clinic": case "state": return `<td class="l">${r[k]}</td>`;
    case "panelStart": return `<td class="l">${r.panelStart ? fd(r.panelStart) : "–"}</td>`;
    case "thr": case "hc": case "seen": return `<td>${r[k] ?? "–"}</td>`;
    case "closedNow": return `<td>${!r.en ? '<span class="tag grey">OFF</span>' : r.closedNow ? '<span class="tag c">CLOSED</span>' : '<span class="tag o">OPEN</span>'}</td>`;
    case "method": return `<td class="l">${r.method === "off" || r.method === "open" ? '<span class="sub">–</span>' : mTag(r.method)}</td>`;
    case "tplWk": return `<td>${n1(r.tplWk)}</td>`;
    case "closedWeeks": return `<td>${r.closedWeeks} / ${r.capWeeks}</td>`;
    case "blocked": return `<td><b>${n0(r.blocked)}</b></td>`;
    case "safe": return `<td>${r.safe == null ? "–" : r.safe.toFixed(0) + "%"}</td>`;
    case "refLo": return `<td>${rng(r.refLo, r.refHi, n1)}</td>`;
    case "usdLo": return `<td>${usd(r.usdLo)}–${usd(r.usdHi)}</td>`;
    default: return `<td>${n0(r[k])}</td>`;
  }
}
function providers() {
  if (!ROWS) buildRows();
  const byClinic = view === "clinic", cols = byClinic ? CCOLS : PCOLS, q = filt.q.toLowerCase();
  if (!cols.some(c => c[0] === sortKey)) { sortKey = byClinic ? "tplQ" : "blocked"; sortDir = -1; }
  let rows = (byClinic ? CROWS : ROWS).filter(r => (!filt.panelOn || r.en) && (!filt.closedNow || r.closedNow) && (!filt.pilots || r.pilot) && (!filt.elig || r.elig)
    && (!filt.co || r.method === "checkedout") && (!filt.nr || r.method === "newrule")
    && (!filt.clinic || (byClinic ? String(r.cid) === filt.clinic : r.clinics.includes(+filt.clinic)))
    && (!q || String(r.id).includes(q) || r.state.toLowerCase().includes(q) || r.clinic.toLowerCase().includes(q)));
  rows.sort((a, b) => { const x = a[sortKey], y = b[sortKey]; return (x == null) - (y == null) || (x < y ? -1 : x > y ? 1 : 0) * sortDir; });
  const tot = k => rows.reduce((a, r) => a + (r[k] || 0), 0), cnt = m => new Set(rows.filter(r => r.method === m).map(r => r.id)).size;
  const clinicOpts = D.clinics.map((c, i) => [i, c.name]).filter(([i]) => CROWS.some(r => r.cid === i)).sort((a, b) => a[1].localeCompare(b[1]));
  return `<h1>Panel providers</h1>
  <p class="sub">Providers are shown by id; the id-to-name sheet is kept separately. Template, completed, lost and out-of-schedule: last 13 complete weeks (4 weeks for the month column).
  ${byClinic ? "One row per provider and clinic. The cap (threshold, Active rows, Seen, Now, Cap method) is set per provider, so it repeats on each of the provider's clinic rows." : `Blocked hours and forecast columns: replay window from ${fd(D.meta.weeks[R.start])}, weeks the cap was on.`}
  Click a column to sort, a row to open the provider.</p>
  <div class="filters"><input type="search" id="q" placeholder="Search id, clinic or state" value="${filt.q}">
   <label>View <select id="fView"><option value="provider" ${byClinic ? "" : "selected"}>One row per provider</option><option value="clinic" ${byClinic ? "selected" : ""}>One row per provider and clinic</option></select></label>
   <label>Clinic <select id="fClinic"><option value="">All clinics</option>${clinicOpts.map(([i, n]) => `<option value="${i}" ${filt.clinic === String(i) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
   <label><input type="checkbox" id="fPanel" ${filt.panelOn ? "checked" : ""}> Panel on</label>
   <label><input type="checkbox" id="fClosed" ${filt.closedNow ? "checked" : ""}> Closed by head count now</label>
   <label><input type="checkbox" id="fCo" ${filt.co ? "checked" : ""}> Unblocked by checked-out cap</label>
   <label><input type="checkbox" id="fNr" ${filt.nr ? "checked" : ""}> Needs new rule</label>
   <label><input type="checkbox" id="fPilot" ${filt.pilots ? "checked" : ""}> Named pilots</label>
   <label><input type="checkbox" id="fElig" ${filt.elig ? "checked" : ""}> Pilot-eligible by criteria</label></div>
  <p class="sub">${byClinic ? `${rows.length} provider-clinic rows · ${new Set(rows.map(r => r.id)).size} providers` : `${rows.length} providers`} · <b>${cnt("checkedout")}</b> unblocked by the checked-out cap · <b>${cnt("newrule")}</b> need the new rule
   ${byClinic ? "" : ` · blocked ${n0(tot("blocked"))} h · forecast really free ${n0(tot("trueC"))} · new patients ${rng(tot("refLo"), tot("refHi"))} · ${usd(tot("usdLo"))}–${usd(tot("usdHi"))}`}</p>
  <div class="tablewrap"><table><thead><tr>${cols.map(([k, l, c]) => `<th class="${c || ""}" data-k="${k}">${l}${sortKey === k ? (sortDir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead><tbody>
  ${rows.map(r => `<tr class="click" data-id="${r.id}">${cols.map(([k]) => cellOf(r, k)).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function wireProviders() {
  document.querySelectorAll("th[data-k]").forEach(th => th.onclick = () => { const k = th.dataset.k; sortDir = sortKey === k ? -sortDir : -1; sortKey = k; render(); });
  document.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => location.hash = `#/provider/${tr.dataset.id}`);
  $("#q").oninput = e => { filt.q = e.target.value; const pos = e.target.selectionStart; render(); const el = $("#q"); el.focus(); el.setSelectionRange(pos, pos); };
  $("#fView").onchange = e => { view = e.target.value; render(); };
  $("#fClinic").onchange = e => { filt.clinic = e.target.value; render(); };
  [["#fPanel", "panelOn"], ["#fClosed", "closedNow"], ["#fCo", "co"], ["#fNr", "nr"], ["#fPilot", "pilots"], ["#fElig", "elig"]].forEach(([s, k]) => $(s).onchange = e => { filt[k] = e.target.checked; render(); });
}
function wireMethods() { document.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => location.hash = `#/provider/${tr.dataset.id}`); }


// ---------- Provider detail ----------
// One clinic's calendar for week k. Returns [html, bookings placed]; the forecast's bookings are drawn on the earliest free hours.
function calendar(e, k, nBook) {
  const cells = e.cal[k], keys = Object.keys(cells), all = e.cal.flatMap(c => Object.keys(c));
  if (!all.length) return ["", 0];
  const days = [...new Set(all.map(x => +x.split("|")[0]))].sort((a, b) => a - b), hrs = all.map(x => +x.split("|")[1]);
  const hmin = Math.min(...hrs), hmax = Math.max(...hrs);
  const free = keys.filter(x => cells[x] === "f").sort((a, b) => { const [da, ha] = a.split("|").map(Number), [db, hb] = b.split("|").map(Number); return da - db || ha - hb; });
  const fc = new Set(free.slice(0, nBook));
  let g = `<div class="cal" style="grid-template-columns:32px repeat(${days.length},1fr)"><div></div>${days.map(d => `<div style="text-align:center">${DAYN[d]}</div>`).join("")}`;
  for (let h = hmin; h <= hmax; h++) {
    g += `<div style="text-align:right;padding-right:3px">${h > 12 ? h - 12 : h}${h >= 12 ? "p" : "a"}</div>`;
    days.forEach(d => { const key = `${d}|${h}`, kind = cells[key]; g += `<div class="cell ${kind || "none"} ${fc.has(key) ? "fc" : ""}" title="${kind ? KIND[kind] : ""}"></div>`; });
  }
  return [g + "</div>", Math.min(nBook, free.length)];
}
function weekCard(p, q, k) {
  const i = R.NW - 5 + k, w = D.meta.weeks[i], cells = p.clinics.flatMap(e => Object.values(e.cal[k])), cnt = t => cells.filter(c => c === t).length;
  const hc = p.hc[i], seen = p.seen[i], thr = p.thr[i], fw = p.fw[i], est = p.src[i] === "r" ? ' <span class="small sub">(estimated count)</span>' : "";
  const [lo, hi] = R.rates[q.pi ?? 0];
  const r1 = !q.capped[i] ? "<b>Today's rule</b>: panel cap off this week, so new patients could book." :
    `<b>Today's rule</b>: ${hc} Active rows vs threshold ${thr}${est} → <span class="tag ${q.closed[i] ? "c" : "o"}">${q.closed[i] ? "CLOSED" : "OPEN"}</span><br>` +
    (q.closed[i] ? `<b>${n0(fw)}</b> whole free hours new patients could not book. ${Math.max(0, hc - seen)} of the ${hc} rows were patients never seen.` : "New patients could book the free hours.");
  const r2 = !q.capped[i] ? "<b>Checked-out cap</b>: cap off." :
    `<b>Checked-out cap</b>: ${seen} seen vs threshold ${thr} → <span class="tag ${q.seenClosed[i] ? "c" : "o"}">${q.seenClosed[i] ? "CLOSED" : "OPEN"}</span><br>` +
    (q.seenClosed[i] ? "Still closed: seen patients alone reach the threshold, so this week needs the new rule." : `Opens all ${n0(fw)} free hours, with no limit on how many new patients join.`);
  let r3;
  if (q.fc[i] == null) r3 = `<b>Forecast free therapy hours</b>: offers nothing, ${q.guard[i]}.`;
  else {
    const tr = Math.min(q.open[i], fw);
    r3 = `<b>Forecast free therapy hours</b>: offers <b>${q.open[i]}</b> booking${q.open[i] === 1 ? "" : "s"}<br><span class="sub">${(100 * q.share[i]).toFixed(0)}% of template usually ends free → expects ${n1(q.fc[i])} h, keeps ${n1(q.margin[i])} h back (c ${R.cw[i]})</span><br>` +
      (q.open[i] === 0 ? "Nothing offered: the margin is larger than the expected free time." : q.over[i] === 0 ? `<span class="tag g">SAFE</span> all ${q.open[i]} were still free at week end.` : `<span class="tag w">OVER BY ${q.over[i]}</span> only ${n0(fw)} whole hours stayed free.`) +
      (q.closed[i] && tr > 0 ? `<br>Recovers ${tr} blocked hour${tr === 1 ? "" : "s"}: about ${n1(tr * lo)}–${n1(tr * hi)} new-patient bookings.` : "");
  }
  let left = q.open[i], grids = "";
  p.clinics.forEach(e => {
    const [html, used] = calendar(e, k, left); left -= used;
    if (!html) return;
    grids += (p.clinics.length > 1 ? `<div class="clname">${clName(e)} <span class="sub small">${n1(arrOf(p, e, "tpl")[i])} h template · ${n0(arrOf(p, e, "fw")[i])} h free</span></div>` : "") + html;
  });
  if (!grids) grids = `<p class="sub small">No template hours.</p>`;
  return `<div class="week ${q.closed[i] ? "isclosed" : ""} ${q.capped[i] && !q.seenClosed[i] ? "seenopen" : ""}"><h3>Week of ${fd(w)}${D.meta.holidays[w] ? ` <span class="tag grey">${D.meta.holidays[w]}</span>` : ""}</h3>
   <div class="small sub">${n1(p.tpl[i])} h template · ${cnt("p") + cnt("n")} h seen · ${cnt("l")} h lost · <b>${n0(fw)} h free</b></div>
   ${grids}
   <div class="rule r1">${r1}</div><div class="rule r2">${r2}</div><div class="rule r3">${r3}</div></div>`;
}
// Booked and completed visits, all and out of schedule (a day with no template): one row for the period since the panel started, one for the last 5 weeks, then one row per week.
function oosCard(p, e, label, from) {
  const bk = arrOf(p, e, "bk"), oB = arrOf(p, e, "oB"), nc = arrOf(p, e, "nc"), oC = arrOf(p, e, "oC"), NW = R.NW, W = D.meta.weeks;
  const row = (l, a, b, strong) => { const x = sumTo(oC, a, b), y = sumTo(nc, a, b);
    return `<tr><td class="l">${strong ? `<b>${l}</b>` : l}</td><td>${n0(sumTo(bk, a, b))}</td><td>${n0(y)}</td><td>${n0(sumTo(oB, a, b))}</td><td>${n0(x)}</td><td>${pc(x, y)}</td></tr>`; };
  let t = row(`Since ${fd(W[from])}`, from, NW, true) + row("Last 5 weeks", NW - 5, NW, true);
  for (let i = NW - 5; i < NW; i++) t += row(`Week of ${fd(W[i])}`, i, i + 1);
  return `<div class="card"><h3>${label}</h3><table><tr><th class="l">Period</th><th>Booked, all</th><th>Completed, all</th><th>Out-of-schedule booked</th><th>Out-of-schedule completed</th><th>Out-of-schedule share of completed</th></tr>${t}</table></div>`;
}
function provider(id) {
  const pi = D.providers.findIndex(p => p.id == id); if (pi < 0) return "<p>Not found.</p>";
  const p = D.providers[pi], q = R.P[pi]; q.pi = pi;
  const W = D.meta.weeks, from = p.panelStart ? Math.max(0, W.findIndex(w => w >= mondayOf(p.panelStart))) : R.start, NW = R.NW, q13 = NW - 13;
  const s = ENGINE.summ(R, pi, from, NW), e = ENGINE.eligible(R, pi), [lo, hi] = R.rates[pi], m = methodOf(p), n = p.now;
  const rows = [];
  for (let i = from; i < NW; i++) rows.push({ w: W[i], blocked: q.closed[i] ? p.fw[i] : 0, openFree: q.closed[i] === false ? p.fw[i] : 0, fc: q.open[i] });
  let hcOpenW = 0, hcHours = 0, seenOpenW = 0, seenHours = 0, fcW = 0;
  for (let i = from; i < NW; i++) { if (q.closed[i] == null) continue; if (!q.closed[i]) { hcOpenW++; hcHours += p.fw[i]; } if (!q.seenClosed[i]) { seenOpenW++; seenHours += p.fw[i]; } if (q.open[i] > 0) fcW++; }
  const stepBtns = ["1. What happened", "2. Today's head count", "3. Checked-out cap", "4. Forecast free therapy hours"].map((l, j) => `<button class="${j <= step ? "on" : ""}" data-s="${j}">${l}</button>`).join("");
  const nxt = `Next week (${fd(D.meta.nextWeek)}): ${n0(Math.floor(p.next.free || 0))} whole free h on the live calendar; the forecast would offer ${q.next.open} booking${q.next.open === 1 ? "" : "s"}${q.next.guard ? ` (${q.next.guard})` : ""}.`;
  const mbox = { off: `<div class="box">${mTag(m)} The panel cap is off for this provider, so new patients can book.</div>`,
    open: `<div class="box good">${mTag(m)} ${n.hc} Active rows vs threshold ${n.thr}: below the threshold, so new patients can book today. ${nxt}</div>`,
    checkedout: `<div class="box info">${mTag(m)} <b>Closed today by the head count</b> (${n.hc} Active rows ≥ threshold ${n.thr}), but only <b>${n.seen}</b> of them are patients already seen. The checked-out cap would open this calendar. ${nxt}</div>`,
    newrule: `<div class="box warn">${mTag(m)} <b>Closed today by the head count</b> (${n.hc} Active rows ≥ threshold ${n.thr}) and still closed when only seen patients count (${n.seen} ≥ ${n.thr}). Only the forecast rule can open it. ${nxt}</div>` }[m];
  const multi = p.clinics.length > 1;
  const clinicTable = multi ? `<div class="card"><h3>By clinic (last 13 weeks)</h3><table><tr><th class="l">Clinic</th><th>Template h</th><th>Free h</th><th>Completed</th><th>Lost</th><th>Out-of-schedule booked</th><th>Out-of-schedule completed</th></tr>
    ${p.clinics.map(ce => `<tr><td class="l">${clName(ce)}</td>${["tpl", "free", "nc", "nl", "oB", "oC"].map(k => `<td>${n0(sumTo(arrOf(p, ce, k), q13, NW))}</td>`).join("")}</tr>`).join("")}</table>
    <p class="small sub">The panel cap, head counts and the forecast are per provider, across all clinics. Calendars, hours and visits below are split by clinic.</p></div>` : "";
  return `<p><a href="#/providers">← Providers</a></p>
  <h1>Provider ${p.id}${p.pilot ? '<span class="tag pilot">PILOT</span>' : ""}${e.ok ? '<span class="tag elig">ELIGIBLE</span>' : ""}</h1>
  <p class="sub">${p.cred || ""} ${p.state || ""} · ${p.clinics.length ? clNames(p).join(" · ") : "no clinic in the last 13 weeks"} · panel since ${p.panelStart ? fdy(p.panelStart) : "unknown"} · threshold ${n.thr ?? "–"} · ${n.hc ?? "–"} Active rows, ${n.seen ?? "–"} seen (night of ${fd(D.meta.goldNight)})
  ${e.ok ? "" : `· <span class="small">not pilot-eligible: ${e.why.join("; ")}</span>`}</p>
  ${mbox}
  <h2>Since the panel started (${fd(W[from])} to ${fd(addDays(D.meta.lastWeek, 6))}, ${NW - from} weeks)</h2>
  ${kpiStrip(s, `${n1(s.tpl / Math.max(1, s.weeks))} h a working week`, { months: (NW - from) / 4.345, weeks: s.openWC })}
  <div class="cols"><div class="card"><h3>Three rules over the same weeks</h3>
   <table><tr><th class="l">Rule</th><th>Weeks new patients could book</th><th>Hours offered</th><th>Blocked hours recovered</th><th>Limit on intake</th></tr>
   <tr><td class="l">Today's head count</td><td>${hcOpenW} of ${s.capWeeks}</td><td>${n0(hcHours)}</td><td>0</td><td class="l">none while open, nothing while closed</td></tr>
   <tr><td class="l">Checked-out cap</td><td>${seenOpenW} of ${s.capWeeks}</td><td>${n0(seenHours)}</td><td>${n0(s.seenOpp)}</td><td class="l">none: all free hours, same threshold</td></tr>
   <tr><td class="l"><b>Forecast free therapy hours</b></td><td>${fcW} of ${s.capWeeks}</td><td>${n0(s.opened)}</td><td><b>${n0(s.trueC)}</b></td><td class="l">forecast free hours − margin; safe ${s.evalW ? (100 * s.safeW / s.evalW).toFixed(0) : "–"}% of weeks</td></tr></table>
   <p class="small sub">"Hours offered" for the two head counts is every whole free hour in weeks they leave open. The forecast offers fewer hours but in every week, so panel patients keep a margin.</p></div>
   <div class="card"><h3>Week by week since the panel started</h3>
   ${weeklyChart(rows, { keys: ["openFree", "blocked"], colors: ["#B3D4FF", "#FFBDAD"], labels: ["Free hours, calendar open today", "Free hours blocked by head count"], line: "fc", lineLabel: "Bookings the forecast offers", h: 220 })}
   <p class="small sub">Dark line: bookings the forecast offers each week. Hover a week for the numbers.</p></div></div>
  ${providerCharts(p, q, from)}
  ${clinicTable}
  <h2>Out-of-schedule visits</h2>
  <p class="sub small">Out of schedule = a visit on a day when the provider had no template hours. Booked = visits that held the time: kept, no-show, or changed within 24 h (cancelled early or by staff are not counted); completed = checked out. Weeks run Monday to Sunday.</p>
  <div class="cols">${oosCard(p, null, multi ? "All clinics" : "Visits", from)}${multi ? p.clinics.map(ce => oosCard(p, ce, clName(ce), from)).join("") : ""}</div>
  <h2>Last five weeks${multi ? ", by clinic" : ""}</h2>
  <div class="steps">${stepBtns}</div>${legend()}
  <div class="${[1, 2, 3].filter(k => step >= k).map(k => "a" + k).join(" ")}"><div class="weeks">${[0, 1, 2, 3, 4].map(k => weekCard(p, q, k)).join("")}</div></div>
  <p class="small sub">The forecast sets a number of bookings, not specific hours: the teal squares place them on the earliest free hours for illustration. Head counts marked "estimated" come from Galaxy's panel history plus this provider's mean gap to the nightly table (${p.gap[0]} rows).</p>`;
}

// ---------- Config ----------
let DRAFT, RD, dialHtml = "";
const PARAMS = [
  ["Forecast", [
    ["decay", "Decay of older weeks", 0.3, 0.9, 0.05, "Weight of each older week in the free share. Lower = reacts faster to recent weeks.", "error, over-opened"],
    ["tf", "Template factor", 0.8, 1.0, 0.01, "Shrinks next week's template for hours removed later (time off). Lower = safer, fewer hours.", "hours offered, over-opened"],
    ["hist", "History weeks", 4, 20, 1, "Weeks used for the free share and the usual template.", "stability, new therapists"]]],
  ["Safety", [
    ["target", "Over-opened target, % of offered", 1, 15, 0.5, "c is re-fit every week so over-opened ≤ this share of offered bookings over the re-fit window.", "every KPI: higher = more hours, more risk"],
    ["refit", "Re-fit window, weeks", 4, 20, 1, "How many recent weeks set c.", "how fast safety adapts"]]],
  ["Guardrails", [
    ["minHist", "Minimum weeks of history", 1, 8, 1, "No forecast for therapists with fewer template weeks.", "new therapists excluded"],
    ["shortPct", "Short week if template under % of usual", 0, 90, 5, "Weeks with leave open nothing by forecast.", "over-opened in leave weeks"]]],
  ["Demand and money", [
    ["fixedLow", "Fixed refill low, %", 0, 100, 5, "Used when demand mode is fixed.", "new patients, revenue"],
    ["fixedHigh", "Fixed refill high, %", 0, 100, 5, "Used when demand mode is fixed.", "new patients, revenue"],
    ["keptPct", "Completed share of new-patient bookings, %", 10, 100, 1, "Data: new therapy patients complete about this share of booked hours.", "completed visits, revenue"],
    ["dollars", "$ per completed visit", 50, 300, 1, "Estimate used on every page (decision D-12).", "revenue"]]],
  ["Pilot selection", [
    ["pMinWeeks", "Minimum replay weeks", 4, 30, 1, "Weeks the forecast was evaluated in the window.", "eligible pilots"],
    ["pMinRecent", "Minimum weeks in the last 16", 0, 16, 1, "Recent track record.", "eligible pilots"],
    ["pSafe", "Minimum safe weeks, %", 50, 100, 1, "Share of weeks with nothing over-opened.", "eligible pilots"],
    ["pMaxOver", "Maximum over-opened h per week", 0, 1, 0.05, "Average over the replay.", "eligible pilots"],
    ["pOpenWeeks", "Opened in at least N of the last 4 weeks", 0, 4, 1, "Has free time to offer now.", "eligible pilots"]]],
];
function cfgVal(c, k) { return k === "keptPct" ? Math.round(100 * c.kept) : c[k]; }
function setCfg(c, k, v) { if (k === "keptPct") c.kept = v / 100; else c[k] = v; }
function kpiRows(a, b) {
  const L = [["Therapist-weeks the forecast evaluated", "evalW"], ["Weeks with any booking offered (all calendars)", "openW"], ["Providers with any booking offered (all calendars)", "provOpen"], ["Bookings offered, all panel-on calendars", "opened"],
    ["Offered but not free (over-opened), all calendars", "over"], ["Over-opened % of offered", x => 100 * x.over / Math.max(1, x.opened), "%"], ["Safe weeks %", x => 100 * x.safeW / Math.max(1, x.evalW), "%"],
    ["Closed calendars: blocked free hours", "blocked"], ["Closed calendars: bookings offered", "openC"], ["Closed calendars: really free (recovered)", "trueC"], ["Closed calendars: weeks with an opening", "openWC"], ["Closed calendars: providers with an opening", "provOpenC"],
    ["Closed calendars: panel patients at risk (over-opened)", "overC"], ["New patients booked, low", "refLo"], ["New patients booked, high", "refHi"], ["Completed visits, low", "compLo"], ["Completed visits, high", "compHi"],
    ["Revenue, low", "usdLo", "$"], ["Revenue, high", "usdHi", "$"], ["New-patient hours held back at open calendars", "heldBack"], ["Pilot-eligible therapists", "eligible"]];
  return L.map(([l, k, u]) => {
    const f = typeof k === "function" ? k : x => x[k], va = f(a), vb = f(b), d = vb - va;
    const fmt = u === "%" ? x => x.toFixed(1) + "%" : u === "$" ? usd : n0;
    return `<tr><td class="l">${l}</td><td>${fmt(va)}</td><td><b>${fmt(vb)}</b></td><td class="${Math.abs(d) < 1e-9 ? "" : d > 0 ? "up" : "down"}">${Math.abs(d) < 1e-9 ? "" : (d > 0 ? "+" : "") + (u === "%" ? d.toFixed(1) + " pt" : u === "$" ? usd(Math.abs(d)).replace("$", d < 0 ? "−$" : "$") : n0(d))}</td></tr>`;
  }).join("");
}
function config() {
  if (!DRAFT) { DRAFT = { ...AGREED }; RD = R; }
  const oa = ENGINE.org(R), ob = ENGINE.org(RD), W = D.meta.weeks;
  const eligList = D.providers.map((p, pi) => ({ p, e: ENGINE.eligible(RD, pi), s: ENGINE.summ(RD, pi, RD.start, RD.NW) })).filter(x => x.e.ok).sort((a, b) => b.s.blocked - a.s.blocked);
  return `<h1>Config: tune the forecast and agree the parameters</h1>
  ${cfgLine()}
  <p class="sub">Move a setting and the whole replay re-runs. Compare the draft with the agreed config, then <b>Save as agreed</b>: every other page uses the agreed config (stored in this browser).</p>
  <div style="display:flex;gap:8px;margin:8px 0"><button class="primary" id="save">Save as agreed</button><button class="sec" id="revert">Back to agreed</button><button class="sec" id="defaults">Defaults</button>
   <button class="sec" id="dial">Compute safety dial</button><button class="sec" id="export">Copy config JSON</button></div>
  <div class="cols"><div>
  ${PARAMS.map(([g, ps]) => `<div class="card"><h3>${g}</h3><div class="cfg">${ps.map(([k, l, mn, mx, st, hint, imp]) => `<label>${l}<div class="row"><input type="range" data-k="${k}" min="${mn}" max="${mx}" step="${st}" value="${cfgVal(DRAFT, k)}"><span class="val" id="v_${k}">${cfgVal(DRAFT, k)}</span></div><div class="hint">${hint} <i>Impacts: ${imp}.</i></div></label>`).join("")}
   ${g === "Guardrails" ? `<label><input type="checkbox" data-k="skipHol" ${DRAFT.skipHol ? "checked" : ""}> Open nothing by forecast in holiday weeks</label>
     <label>Replay window starts<select data-k="replayStart">${W.filter(w => w >= D.meta.panelHxStart).map(w => `<option ${w === DRAFT.replayStart ? "selected" : ""}>${w}</option>`).join("")}</select><div class="hint">Earliest is when Galaxy's panel history starts, so closed weeks are known.</div></label>` : ""}
   ${g === "Demand and money" ? `<label>Refill range<select data-k="demand"><option value="data" ${DRAFT.demand === "data" ? "selected" : ""}>From data: low = new-patient share of free time at open calendars (${(100 * RD.orgLow).toFixed(0)}%), high = therapist's own fill rate at open weeks (org ${(100 * RD.orgHigh).toFixed(0)}%)</option><option value="fixed" ${DRAFT.demand === "fixed" ? "selected" : ""}>Fixed range (sliders above)</option></select></label>` : ""}
   ${g === "Pilot selection" ? `<label><input type="checkbox" data-k="pClosedNow" ${DRAFT.pClosedNow ? "checked" : ""}> Closed by head count in the last complete week</label>` : ""}
   </div></div>`).join("")}
  </div><div>
   <div class="card"><h3>Agreed vs draft (replay window, panel-on weeks)</h3><table><tr><th class="l">KPI</th><th>Agreed</th><th>Draft</th><th>Change</th></tr>${kpiRows(oa, ob)}</table>
   <p class="small sub">c in the last week: agreed ${R.cw[R.NW - 1]}, draft ${RD.cw[RD.NW - 1]}. Margin = c × √(forecast + 1).</p></div>
   <div class="card"><h3>Safety dial (draft settings, varying the over-opened target)</h3>${dialHtml || '<p class="sub">Click <b>Compute safety dial</b> (about a second).</p>'}</div>
   <div class="card"><h3>Pilot-eligible with the draft criteria (${eligList.length})</h3><table><tr><th class="l">Provider id</th><th>Replay weeks</th><th>Safe</th><th>Over h/wk</th><th>Blocked h</th><th>Really free</th></tr>
   ${eligList.map(x => `<tr class="click" data-id="${x.p.id}"><td>${x.p.id}${x.p.pilot ? '<span class="tag pilot">PILOT</span>' : ""}</td><td>${x.e.ev}</td><td>${x.e.safePct.toFixed(0)}%</td><td>${x.e.overWk.toFixed(2)}</td><td>${n0(x.s.blocked)}</td><td>${n0(x.s.trueC)}</td></tr>`).join("")}</table>
   <p class="small sub">Named pilots not eligible: ${D.providers.map((p, pi) => ({ p, e: ENGINE.eligible(RD, pi) })).filter(x => x.p.pilot && !x.e.ok).map(x => `${x.p.id} (${x.e.why.join("; ")})`).join(" · ") || "none"}.</p></div>
  </div></div>`;
}
let rerunT;
function wireConfig() {
  document.querySelectorAll("[data-k]").forEach(el => {
    if (el.tagName === "TR") return;
    el.oninput = el.onchange = () => {
      const k = el.dataset.k;
      const v = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
      setCfg(DRAFT, k, v); const lab = $(`#v_${k}`); if (lab) lab.textContent = v;
      clearTimeout(rerunT); rerunT = setTimeout(() => { RD = ENGINE.run(D, DRAFT); dialHtml = ""; const y = scrollY; render(); scrollTo(0, y); }, 200);
    };
  });
  document.querySelectorAll("tr[data-id]").forEach(tr => tr.onclick = () => location.hash = `#/provider/${tr.dataset.id}`);
  $("#save").onclick = () => {
    clearTimeout(rerunT);
    RD = ENGINE.run(D, DRAFT);
    localStorage.setItem("ffhcfg", JSON.stringify(DRAFT));
    AGREED = { ...DRAFT }; R = RD; ROWS = null;
    render();
  };
  $("#revert").onclick = () => { DRAFT = { ...AGREED }; RD = R; dialHtml = ""; render(); };
  $("#defaults").onclick = () => { DRAFT = { ...ENGINE.DEFAULTS, kept: D.meta.newKept }; RD = ENGINE.run(D, DRAFT); dialHtml = ""; render(); };
  $("#export").onclick = () => navigator.clipboard.writeText(JSON.stringify(DRAFT, null, 1));
  $("#dial").onclick = () => {
    const T = [2, 3, 4, 5, 6, 7.5, 10, 12.5, 15];
    const rows = T.map(t => { const o = ENGINE.org(ENGINE.run(D, { ...DRAFT, target: t })); return { t, o }; });
    dialHtml = `<table><tr><th class="l">Target</th><th>Offered</th><th>Over-opened</th><th>Over %</th><th>Safe weeks</th><th>Recovered at closed</th><th>Providers</th><th>New patients</th><th>Revenue</th></tr>
     ${rows.map(({ t, o }) => `<tr ${t === DRAFT.target ? 'style="background:#E6FCFF"' : ""}><td class="l">${t}%</td><td>${n0(o.opened)}</td><td>${n0(o.over)}</td><td>${pc(o.over, o.opened)}</td><td>${pc(o.safeW, o.evalW)}</td><td>${n0(o.trueC)}</td><td>${o.provOpenC}</td><td>${rng(o.refLo, o.refHi)}</td><td>${usd(o.usdLo)}–${usd(o.usdHi)}</td></tr>`).join("")}</table>`;
    render();
  };
}

// ---------- Sessions & overbooking ----------
function sessions() {
  const S = D.sessions, tot = S.length.reduce((a, [, n]) => a + n, 0), mean = S.length.reduce((a, [m, n]) => a + m * n, 0) / tot;
  const k = R.cfg.kept, o = ENGINE.org(R);
  let ob = 0, tp = 0; D.providers.forEach((p, pi) => { for (let i = R.start; i < R.NW; i++) if (R.P[pi].capped[i]) { ob += p.ob[i]; tp += p.tpl[i]; } });
  const sc = [1, 2].map(b => ({ b, seen: 1 - Math.pow(1 - k, b), both: b === 2 ? k * k : 0, comp: Math.min(b * k, 1 - Math.pow(1 - k, b)) }));
  return `<h1>Sessions and overbooking: a separate look</h1>
  <p class="sub">Every other page counts 1 booking = 1 hour and one new patient per free hour. This page shows what real session lengths, visit frequency and overbooking would change. Therapy, last 12 months.</p>
  <div class="cols"><div class="card"><h3>Session length of completed therapy visits</h3>
   <table><tr><th class="l">Length</th><th>Visits</th><th>Share</th></tr>${S.length.map(([m, n]) => `<tr><td class="l">${m} min</td><td>${n0(n)}</td><td>${pc(n, tot)}</td></tr>`).join("")}</table>
   <p>Mean <b>${mean.toFixed(0)} minutes</b>, so one free hour holds about <b>${(60 / mean).toFixed(2)}</b> visits. Counting 1 booking per hour is ${mean >= 55 ? "close to reality" : "conservative"}.</p></div>
  <div class="card"><h3>How new patients use time after joining</h3>
   <table><tr><th class="l">Measure</th><th>Value</th></tr>
   <tr><td class="l">Completed share of booked hours, new patients</td><td>${pc(S.kept.find(x => x[0] === "New")?.[1] ?? 0, 1)}</td></tr>
   <tr><td class="l">Completed share of booked hours, established</td><td>${pc(S.kept.find(x => x[0] === "Established")?.[1] ?? 0, 1)}</td></tr>
   <tr><td class="l">Bookings a week in the 8 weeks after a first visit</td><td>${S.newFreqBooked.toFixed(2)}</td></tr>
   <tr><td class="l">Completed visits a week in those 8 weeks</td><td>${S.newFreqCompleted.toFixed(2)}</td></tr>
   <tr><td class="l">New patients measured</td><td>${n0(S.newPatients)}</td></tr></table>
   <p class="small sub">A new patient who completes a first visit keeps booking about ${S.newFreqBooked.toFixed(2)} hours a week afterwards. Every hour the forecast recovers today also commits time in later weeks; the forecast sees that time as booked when it happens, so it opens less later.</p></div></div>
  <div class="card"><h3>Overbooking a recovered hour</h3>
   <p>Booking two new patients into one recovered hour, at ${(100 * k).toFixed(0)}% kept:</p>
   <table><tr><th class="l">Bookings per recovered hour</th><th>Chance at least one comes</th><th>Chance both come (one waits or is moved)</th><th>Recovered hours (window)</th><th>Completed visits (high refill)</th><th>Revenue (high)</th></tr>
   ${sc.map(x => `<tr><td class="l">${x.b}</td><td>${pc(x.seen, 1)}</td><td>${x.b === 2 ? pc(x.both, 1) : "–"}</td><td>${n0(o.trueC)}</td><td>${n0(o.refHi * (x.b === 1 ? k : x.seen))}</td><td>${usd(o.refHi * (x.b === 1 ? k : x.seen) * R.cfg.dollars)}</td></tr>`).join("")}</table>
   <p class="small sub">Today overbooked hours are ${pc(ob, tp)} of panel-on template time. Overbooking raises completed visits but ${pc(sc[1].both, 1)} of doubled hours would have two patients arrive; that is a clinical and scheduling decision, not part of the forecast rule.</p></div>`;
}

// ---------- How it works: the formula from first principles ----------
function method() {
  const c = R.cfg, cNow = R.cw[R.NW], W = D.meta.weeks;
  // worked example: the latest non-holiday replay week, the provider with the most offered hours at a calendar the head count had closed
  let ex = null;
  for (let i = R.NW - 1; i >= R.start && !ex; i--) {
    if (D.meta.holidays[W[i]]) continue;
    D.providers.forEach((p, pi) => { const q = R.P[pi]; if (q.fc[i] == null || !q.closed[i] || q.open[i] <= 0 || q.share[i] > 0.4 || p.tpl[i] < 25) return; if (!ex || q.open[i] > ex.q.open[ex.i]) ex = { p, pi, q, i }; });
  }
  const holNext = D.meta.holidays[D.meta.nextWeek];
  let example = '<p class="sub">No closed calendar had an offer in a recent normal week.</p>';
  if (ex) {
    const { p, q, i } = ex, fw = p.fw[i], safe = q.open[i] <= fw;
    example = `<div class="box info"><b>Worked example: provider ${p.id}, week of ${fd(W[i])}</b> (the latest non-holiday week; the head count had this calendar closed; a typical calendar with up to 40% of its hours usually ending free)
     <table class="eg"><tr><td class="l">Capacity: template hours that week</td><td>${n1(p.tpl[i])} h</td></tr>
     <tr><td class="l">Share of capacity that usually ends the week free (decayed average of the previous ${c.hist} weeks)</td><td>${(100 * q.share[i]).toFixed(1)}%</td></tr>
     <tr><td class="l">Expected free hours = ${n1(p.tpl[i])} × ${c.tf} × ${q.share[i].toFixed(3)}</td><td>${n1(q.fc[i])} h</td></tr>
     <tr><td class="l">Safety margin = ${R.cw[i]} × √(${n1(q.fc[i])} + 1)</td><td>${n1(q.margin[i])} h</td></tr>
     <tr><td class="l"><b>Bookings offered to new patients</b> = floor(${n1(q.fc[i])} − ${n1(q.margin[i])})</td><td><b>${q.open[i]}</b></td></tr>
     <tr><td class="l">Whole hours that really stayed free by week end</td><td>${n0(fw)} h</td></tr>
     <tr><td class="l">Result</td><td>${safe ? '<span class="tag g">SAFE</span>' : '<span class="tag w">OVER BY ' + (q.open[i] - fw) + '</span>'}</td></tr></table>
     <p class="small sub">The head count blocked all ${n0(fw)} free hours. The rule would have offered ${q.open[i]} of them and held ${n1(Math.max(0, q.fc[i] - q.open[i]))} back as cushion for panel patients. On the live calendar the offer is also capped at the whole free hours on it that day (step 6).${holNext ? " Next week (" + fd(D.meta.nextWeek) + ") is a " + holNext + " week, so the holiday guardrail offers nothing to anyone." : ""}</p></div>`;
  }
  const row = (...cells) => "<tr>" + cells.map((x, i) => i === 0 ? `<td class="l">${x}</td>` : `<td>${x}</td>`).join("") + "</tr>";
  return `<h1>How it works: from the idea to the formula</h1>
  <p class="sub">Every number on the other pages comes from the few steps below. The settings are on the Config page; this page shows them at their agreed values.</p>

  <div class="card"><h2 style="margin-top:0">1. The idea</h2>
   <ol>
    <li>A therapist's calendar has a fixed number of <b>template hours</b> each week. That is the capacity.</li>
    <li><b>Panel patients come first.</b> The patients already on the panel book follow-ups through the week. Their hours must stay available.</li>
    <li>Whatever the panel does not use stays <b>free</b>. Today's head-count cap closes the calendar to new patients once Active rows reach a threshold, even when many hours will stay free.</li>
    <li>So: <b>predict how many hours will still be free at the end of the week, keep a safety margin for the weeks the prediction is wrong, and offer the rest to new patients.</b></li>
   </ol></div>

  <div class="card"><h2 style="margin-top:0">2. Building the formula, one step at a time</h2>
   <table class="steps2">
    <tr><td class="n">1</td><td><b>Capacity.</b> <code>template_t</code> = bookable template hours in week t (after leave). Hours = 20-minute slots ÷ 3.</td></tr>
    <tr><td class="n">2</td><td><b>What share of capacity ends the week free?</b> Look at the last ${c.hist} weeks and weight recent weeks more:
      <pre>share = Σ ${c.decay}^k × free(t−1−k)  ÷  Σ ${c.decay}^k × template(t−1−k)        k = 0 is the newest week</pre>
      The decay ${c.decay} means each week back counts ${Math.round(100 * c.decay)}% as much as the one after it. Calendars change slowly but they do change (caseload, leave, a new schedule), so recent weeks tell us more than old ones.</td></tr>
    <tr><td class="n">3</td><td><b>Expected free hours.</b>
      <pre>forecast = template(t) × ${c.tf} × share</pre>
      The factor ${c.tf} shrinks next week's template a little, because some template hours are removed later (time off added after Monday).</td></tr>
    <tr><td class="n">4</td><td><b>Safety margin.</b> A forecast is only an average; some weeks fewer hours stay free. We keep a margin back:
      <pre>margin = c × √(forecast + 1)</pre>
      Free hours behave like a count: their week-to-week spread grows with the square root of their size, not in proportion. A calendar expecting 4 free hours needs a cushion of about ${(cNow * Math.sqrt(5)).toFixed(1)} h, one expecting 16 about ${(cNow * Math.sqrt(17)).toFixed(1)} h (at c = ${cNow}): a larger cushion in hours but a smaller share of the free time. The +1 keeps a small margin when the forecast is near 0.</td></tr>
    <tr><td class="n">5</td><td><b>Offer.</b>
      <pre>offer = floor( max(0, forecast − margin) )          1 booking = 1 hour</pre></td></tr>
    <tr><td class="n">6</td><td><b>Live cap.</b> On the real calendar the offer is also capped at the whole free hours on it right now: <code>min(offer, whole free hours)</code>. The rule never offers an hour that is not free today.</td></tr>
    <tr><td class="n">7</td><td><b>Choosing c.</b> c is not a guess: every week it is re-fitted on the last ${c.refit} weeks, all providers together, to the <i>smallest</i> c for which
      <pre>over-opened  ≤  ${c.target}% of offered          over-opened = max(0, offer − whole hours that stayed free)</pre>
      Latest c: <b>${cNow}</b>. A higher target gives more bookings and more risk; the safety dial on the Config page shows the trade-off.</td></tr>
    <tr><td class="n">8</td><td><b>Guardrails.</b> No offer with under ${c.minHist} weeks of history, in a short week (template under ${c.shortPct}% of usual)${c.skipHol ? ", or in a holiday week" : ""}.</td></tr>
    <tr><td class="n">9</td><td><b>From hours to dollars (estimates).</b>
      <pre>new-patient bookings = really free recovered hours × refill rate        (${(100 * R.orgLow).toFixed(0)}–${(100 * R.orgHigh).toFixed(0)}%)
completed visits     = bookings × ${(100 * c.kept).toFixed(0)}% (new patients' completed share of booked hours)
dollars              = completed visits × $${c.dollars}</pre>
      Only hours that really stayed free count as recovered; an over-opened booking adds no revenue.</td></tr>
   </table></div>
  ${example}

  <div class="card"><h2 style="margin-top:0">3. Weekly, monthly or nightly?</h2>
   <p><b>Short answer: forecast weekly, refresh nightly, do not use a monthly cap number.</b></p>
   <p>We tested how much the age of the information matters, using the same 1,504 provider-weeks (7,576 whole free hours) and the same 5% over-opened target for every row:</p>
   <table><tr><th class="l">How the number is set</th><th>Bookings offered</th><th>Share of the free hours</th><th>Over-opened</th></tr>
    ${row("Weekly, newest data 1 week old (our rule)", "4,152", "55%", "4.9%")}
    ${row("Weekly, newest data 2 weeks old", "3,709", "49%", "4.7%")}
    ${row("Weekly, newest data 4 weeks old", "2,934", "39%", "5.0%")}
    ${row("One monthly number, set once for 4 weeks", "5,161", "68%", "4.9%, measured on the month total")}</table>
   <ul>
    <li><b>Staleness costs hours.</b> At the same safety, every extra week of delay offers fewer bookings: 55% → 49% → 39% of the free hours. Newer information beats a longer or shorter period.</li>
    <li><b>The monthly row looks best but is flattered.</b> A month total lets an over-offer in week 1 be cancelled on paper by free time in week 3. A new patient cannot use hours that appear later, so the real risk is higher than 4.9%. A monthly number also cannot react to leave, a holiday week or a surge of panel bookings in the middle of the month, and a single number cannot say <i>which</i> week is open.</li>
    <li><b>Nightly.</b> The same formula can be re-run every night with the newest bookings, and the live cap of step 6 already uses today's calendar. It sees newer data than a Monday-only run, so it should do at least as well, but that is <i>not tested here</i>: this app holds weekly history. The nightly history table has daily rows from ${fd(D.meta.nightStart)} and will allow that test once it is long enough. The nightly job already runs in staging, so the plumbing exists.</li>
    <li><b>Why not a nightly <i>head count</i> cap?</b> It would be fresher but still blocks free hours. The problem is the head count, not how often it is refreshed.</li></ul>
   <p class="small sub">Reproduce: <code>node backtest.js</code> in the app folder. Data through ${fdy(D.meta.dataThrough)}; forecast settings as on the Config page.</p></div>`;
}

// ---------- Definitions ----------
function definitions() {
  const c = R.cfg, m = D.meta;
  return `<h1>Definitions and assumptions</h1>
  <div class="cols"><div>
  <div class="card"><h3>Today's rule in Galaxy (head count)</h3><ul>
   <li><b>Who is Active.</b> A patient is added to the therapist's panel right after a booking when the appointment is active or completed and within the cutoff window. A nightly check at 06:00 re-checks every panel: patients with a qualifying appointment within the window are activated, the rest inactivated. Therapy default cutoff: 45 days either side.</li>
   <li><b>The check.</b> Only New and Establish visits, behind feature flag EHR-19243. Galaxy counts distinct Active patients. At count ≥ threshold a patient not already Active is blocked, unless the therapist's allow-at-threshold setting is on or an admin overrides. Threshold ≤ 0 means no limit. Follow-ups are never checked.</li>
   <li><b>Settings.</b> Per provider, falling back to the system level.</li>
   <li><b>No record of blocked attempts.</b> A blocked booking is rejected without a durable log, so demand at closed calendars is estimated, not measured.</li></ul></div>
  <div class="card"><h3>The checked-out cap (a comparison)</h3>
   <p>The same head-count cap and threshold, but a patient counts toward it only once the provider has seen them (a checked-out visit with that provider before the Monday). Patients who are only booked do not count. A calendar the head count closes but this cap leaves open is <b>unblocked by the checked-out cap</b>. One that stays closed because seen patients alone reach the threshold <b>needs the new rule</b>. The Cap methods page lists both groups.</p></div>
  <div class="card"><h3>The forecast free therapy hours rule (the proposal)</h3>
   <pre style="white-space:pre-wrap;font-size:13px">share    = Σ ${c.decay}^k × free_k ÷ Σ ${c.decay}^k × template_k      (last ${c.hist} weeks, k = 0 newest)
forecast = next week's template × ${c.tf} × share
margin   = c × √(forecast + 1), c re-fit every week on the last ${c.refit} weeks so over-opened ≤ ${c.target}% of offered
offer    = floor(forecast − margin) bookings, 1 booking = 1 hour
live     = on the real calendar, also capped at the whole free hours on it
guardrails: no offer with under ${c.minHist} weeks of history, in short weeks (template under ${c.shortPct}% of usual)${c.skipHol ? " or holiday weeks" : ""}</pre>
   <p>The forecast rule replaces the head count for New and Establish bookings. It only decides how many new-patient bookings a calendar may take in a week; it never moves a booking and never double-books.</p></div>
  <div class="card"><h3>Pilot selection</h3><p>Eligible when the panel is on, the forecast was evaluated ≥ ${c.pMinWeeks} weeks in the window and ≥ ${c.pMinRecent} of the last 16, safe in ≥ ${c.pSafe}% of weeks, over-opened ≤ ${c.pMaxOver} h a week, offered something in ≥ ${c.pOpenWeeks} of the last 4 weeks${c.pClosedNow ? ", and closed by head count in the last complete week" : ""}. Named pilots (provider ids ${m.pilotIds.join(", ")}) are labelled whatever the criteria say.</p></div>
  </div><div>
  <div class="card"><h3>Measures</h3><ul>
   <li><b>Template hours</b>: bookable template time after leave, per provider-day (silver.historic_fill_rate_in_schedule). Hours = 20-minute slots ÷ 3.</li>
   <li><b>Free hours</b>: template time with no booking left at the end of the week (UnfilledSlots). <b>Whole free hours</b>: each day's free time rounded down, summed; one new-patient booking needs one.</li>
   <li><b>Completed</b>: checked out. <b>Lost</b>: no-show, provider no-show, or a cancel or reschedule under 24 h. Early changes and staff cancellations give the time back and become free.</li>
   <li><b>Closed by head count</b>: panel enabled, threshold > 0 and Active rows ≥ threshold on the Monday. <b>Blocked hours</b>: whole free hours in closed weeks.</li>
   <li><b>Seen (checked-out) count</b>: Active rows whose patient has a checked-out visit with the provider before the Monday.</li>
   <li><b>Over-opened</b>: bookings the forecast offered beyond the whole hours that stayed free. <b>Safe week</b>: nothing over-opened. <b>Recovered</b>: offered and really free, at closed calendars.</li>
   <li><b>Held back</b>: new-patient hours booked at calendars open today above the forecast's offer: the cost of making the forecast the only rule (upper bound).</li>
   <li><b>Bookings offered (all calendars)</b>: the forecast's offers at every panel-on calendar-week. <b>Bookings offered at closed calendars</b>: the part of those at calendars the head count had closed. The second is always the smaller number.</li></ul></div>
  <div class="card"><h3>Clinics and out-of-schedule visits</h3><ul>
   <li><b>Clinic</b>: the clinic of the day's template. A provider's clinics are those with template time or visits in the last 13 complete weeks. The cap is per provider, so closed or open status, head counts and the forecast do not split by clinic; calendars, hours and visits do.</li>
   <li><b>Out of schedule</b>: a visit on a day when the provider had no template hours (silver fill-rate appointments with no matching provider-day). It keeps the clinic of the appointment.</li>
   <li><b>Booked</b>: visits that held the time (kept, no-show, or changed within 24 h). <b>Completed</b>: checked out.</li></ul></div>
  <div class="card"><h3>Demand, completed visits and money (estimates)</h3><ul>
   <li><b>Refill low</b> = new-patient booked hours ÷ (new-patient hours + free hours) at calendars open under today's rule in the window: ${(100 * R.orgLow).toFixed(0)}%.</li>
   <li><b>Refill high</b> = the therapist's own filled ÷ template hours in weeks open under today's rule (org ${(100 * R.orgHigh).toFixed(0)}%, used when a therapist has under 20 open-week hours).</li>
   <li><b>Completed</b> = refilled bookings × ${(100 * c.kept).toFixed(0)}% (new therapy patients' completed share of booked hours; data ${(100 * m.newKept).toFixed(1)}%). <b>Revenue</b> = completed × $${c.dollars}.</li>
   <li>Only recovered hours count: over-opened bookings take time a panel patient would have used, so they add no revenue.</li></ul></div>
  <div class="card"><h3>Data and reconstruction</h3><ul>
   <li>Lakehouse staging (synced from production), data through ${fdy(m.dataThrough)}; last complete week ${fd(m.lastWeek)}; nightly cap table from ${fd(m.nightStart)}.</li>
   <li><b>Head counts</b>: the nightly table where it has the Monday; earlier Mondays are rebuilt from Galaxy's panel history (from ${fd(m.panelHxStart)}) plus each therapist's mean gap to the nightly table, because the rebuild runs a few rows low. Weeks near the threshold are the least certain.</li>
   <li><b>Threshold and panel start</b>: user-level IsPanelEnabled_Therapy and Threshold_Therapy settings and their history; panel start is when the therapist's own setting was created.</li>
   <li><b>Replay</b>: forecasts use the final template of the week; the live-calendar cap only applies to next week. Calendars show one square per hour; an hour is coloured by what used most of it.</li>
   <li>Only aggregates leave the lakehouse: no patient ids and no provider names are in this app.</li></ul></div>
  </div></div>`;
}

// ---------- routing ----------
function render() {
  CHARTS.length = 0;
  const h = location.hash || "#/overview", [, page, arg] = h.split("/");
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === `#/${page}` || (page === "provider" && a.getAttribute("href") === "#/providers")));
  const el = $("#app");
  if (page === "providers") { el.innerHTML = providers(); wireProviders(); }
  else if (page === "method") el.innerHTML = method();
  else if (page === "methods") { el.innerHTML = methods(); wireMethods(); }
  else if (page === "compare") el.innerHTML = compare();
  else if (page === "provider") { el.innerHTML = provider(arg); document.querySelectorAll(".steps button").forEach(b => b.onclick = () => { step = +b.dataset.s; const y = scrollY; render(); scrollTo(0, y); }); }
  else if (page === "config") { el.innerHTML = config(); wireConfig(); }
  else if (page === "sessions") el.innerHTML = sessions();
  else if (page === "definitions") el.innerHTML = definitions();
  else el.innerHTML = overview();
  drawCharts();
}
let rzT; window.addEventListener("resize", () => { clearTimeout(rzT); rzT = setTimeout(drawCharts, 150); });
window.addEventListener("hashchange", () => { render(); if (!location.hash.startsWith("#/config")) scrollTo(0, 0); });
fetch("data.json").then(r => r.json()).then(d => { D = d; AGREED = loadAgreed(); R = ENGINE.run(D, AGREED); render(); });
