// Backtests behind the "How it works" page: forecast horizon (weekly vs monthly) and forecast variants. Run: node backtest.js
const D = require("./public/data.json");
const W = D.meta.weeks, NW = W.length, start = W.findIndex(w => w >= "2026-05-11");
const cfg = { decay: 0.6, tf: 0.93, hist: 12, minHist: 4, shortPct: 60 };
// forecast of free hours for week i using only information up to week i-h (h = how old the newest week is)
function fc(p, i, h, tplI) {
  let num = 0, den = 0, n = 0, sum = 0;
  for (let k = 0; k < cfg.hist; k++) { const j = i - h - k; if (j < 0) break; const t = p.tpl[j], w = Math.pow(cfg.decay, k); if (t > 0) { n++; sum += t; } num += w * p.free[j]; den += w * t; }
  if (n < cfg.minHist || !(tplI > 0) || D.meta.holidays[W[i]]) return null;
  if (tplI < cfg.shortPct / 100 * sum / n) return null;
  return tplI * cfg.tf * (den > 0 ? num / den : 0);
}
const GRID = Array.from({ length: 161 }, (_, g) => g * 0.05);
function fit(pairs, target) {   // pairs: [forecast, actualWholeFree]; smallest c with over-opened <= target of offered
  for (const c of GRID) { let o = 0, v = 0; for (const [f, a] of pairs) { const off = Math.floor(Math.max(0, f - c * Math.sqrt(f + 1))); o += off; if (off > a) v += off - a; } if (o === 0 || v <= target * o) { let tot = 0, ov = 0; for (const [f, a] of pairs) { const off = Math.floor(Math.max(0, f - c * Math.sqrt(f + 1))); tot += off; ov += Math.max(0, off - a); } return { c, offered: tot, over: ov }; } }
}
const out = [];
for (const h of [1, 2, 4]) {
  const pairs = [];
  D.providers.forEach(p => { for (let i = start; i < NW; i++) { const f = fc(p, i, h, p.tpl[i]); if (f != null) pairs.push([f, p.fw[i]]); } });
  const r = fit(pairs, 0.05); out.push({ what: `weekly number, newest week is ${h} week(s) old`, n: pairs.length, ...r });
}
// monthly: one cap number per 4-week block, forecast from information before the block
{
  const pairs = [];
  D.providers.forEach(p => { for (let b = start; b + 4 <= NW; b += 4) { let f = 0, a = 0, ok = true; for (let k = 0; k < 4; k++) { const x = fc(p, b + k, k + 1, p.tpl[b + k]); if (x == null) { ok = false; break; } f += x; a += p.fw[b + k]; } if (ok) pairs.push([f, a]); } });
  const r = fit(pairs, 0.05); out.push({ what: "one monthly number (4 weeks at once)", n: pairs.length, ...r, per: "block" });
}
out.forEach(o => console.log(o.what.padEnd(44), "units", String(o.n).padStart(5), "| c", o.c.toFixed(2), "| offered", o.offered, "| over-opened", o.over, (100 * o.over / o.offered).toFixed(1) + "%"));
// hours actually free, same units, for reference
let free = 0; D.providers.forEach(p => { for (let i = start; i < NW; i++) if (fc(p, i, 1, p.tpl[i]) != null) free += p.fw[i]; }); console.log("whole free hours in the same provider-weeks:", Math.round(free));

// ---- same provider-weeks for every method ----
console.log("\nidentical provider-weeks:");
const blocks = [];
D.providers.forEach(p => { for (let b = start; b + 4 <= NW; b += 4) { let ok = true; const fs = [[], [], [], []]; for (let k = 0; k < 4 && ok; k++) { for (const [hi, h] of [1, 2, 4].entries()) { const x = fc(p, b + k, h, p.tpl[b + k]); if (x == null) ok = false; fs[hi].push(x); } fs[3].push(fc(p, b + k, k + 1, p.tpl[b + k])); if (fs[3][k] == null) ok = false; } if (ok) blocks.push({ p, b, fs }); } });
const act = bl => [0, 1, 2, 3].map(k => bl.p.fw[bl.b + k]);
const res = {};
[["weekly, 1 week old", 0], ["weekly, 2 weeks old", 1], ["weekly, 4 weeks old", 2]].forEach(([name, hi]) => {
  const pairs = []; blocks.forEach(bl => act(bl).forEach((a, k) => pairs.push([bl.fs[hi][k], a]))); res[name] = fit(pairs, 0.05);
});
{ const pairs = blocks.map(bl => [bl.fs[3].reduce((a, b) => a + b, 0), act(bl).reduce((a, b) => a + b, 0)]); res["one monthly number"] = fit(pairs, 0.05); }
const freeTot = blocks.reduce((s, bl) => s + act(bl).reduce((a, b) => a + b, 0), 0);
console.log("blocks", blocks.length, "provider-weeks", blocks.length * 4, "whole free hours", Math.round(freeTot));
Object.entries(res).forEach(([k, r]) => console.log(k.padEnd(24), "c", r.c.toFixed(2), "| offered", String(r.offered).padStart(5), "(" + (100 * r.offered / freeTot).toFixed(0) + "% of free hours) | over-opened", r.over, (100 * r.over / r.offered).toFixed(1) + "%"));

console.log("\nforecast variants, weekly, same provider-weeks, 5% over-opened target:");
const pop = []; D.providers.forEach(p => { for (let i = start; i < NW; i++) { if (fc(p, i, 1, p.tpl[i]) != null) pop.push([p, i]); } });
function run(label, f) {
  const pairs = []; let ae = 0;
  pop.forEach(([p, i]) => { const x = f(p, i); pairs.push([x, p.fw[i]]); ae += Math.abs(x - p.fw[i]); });
  const r = fit(pairs, 0.05); console.log(label.padEnd(34), "MAE", (ae / pop.length).toFixed(2), "h | c", r.c.toFixed(2), "| offered", r.offered, "| over", (100 * r.over / r.offered).toFixed(1) + "%");
}
for (const [label, d, hist] of [["decay 0.3, 12 weeks", 0.3, 12], ["decay 0.6, 12 weeks (ours)", 0.6, 12], ["decay 0.8, 12 weeks", 0.8, 12], ["flat 12-week average", 1, 12]]) {
  run(label, (p, i) => { const save = { ...cfg }; cfg.decay = d; cfg.hist = hist; const x = fc(p, i, 1, p.tpl[i]); Object.assign(cfg, save); return x ?? 0; });
}
// a small learned model for comparison: least squares of this week's free share on the last 4 weekly shares
{
  const rows = pop.map(([p, i]) => { const sh = j => p.tpl[j] > 0 ? p.free[j] / p.tpl[j] : 0; return { x: [1, sh(i - 1), sh(i - 2), sh(i - 3), sh(i - 4)], y: p.tpl[i] > 0 ? p.free[i] / p.tpl[i] : 0, p, i }; });
  const train = rows.filter((_, k) => k % 2 === 0), test = rows.filter((_, k) => k % 2 === 1);   // fit on half, score on the other half
  const n = 5, A = Array.from({ length: n }, () => new Array(n + 1).fill(0));
  train.forEach(r => { for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) A[a][b] += r.x[a] * r.x[b]; A[a][n] += r.x[a] * r.y; } });
  for (let c = 0; c < n; c++) { let m = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r; [A[c], A[m]] = [A[m], A[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; } }
  const beta = A.map((r, i) => r[n] / r[i]);
  const score = (rs, f) => { const pairs = [], mae = rs.reduce((s, r) => { const x = f(r); pairs.push([x, r.p.fw[r.i]]); return s + Math.abs(x - r.p.fw[r.i]); }, 0) / rs.length; return { mae, ...fit(pairs, 0.05) }; };
  const ours = score(test, r => { const save = { ...cfg }; const x = fc(r.p, r.i, 1, r.p.tpl[r.i]); return x; });
  const lin = score(test, r => Math.max(0, r.p.tpl[r.i] * cfg.tf * r.x.reduce((s, v, k) => s + v * beta[k], 0)));
  console.log("\nheld-out half of the provider-weeks:");
  console.log("decayed share (ours)".padEnd(34), "MAE", ours.mae.toFixed(2), "h | offered", ours.offered, "| over", (100 * ours.over / ours.offered).toFixed(1) + "%");
  console.log("least squares on last 4 shares".padEnd(34), "MAE", lin.mae.toFixed(2), "h | offered", lin.offered, "| over", (100 * lin.over / lin.offered).toFixed(1) + "%", "| weights", beta.map(b => b.toFixed(2)).join(" "));
}
