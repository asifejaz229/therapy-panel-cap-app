// Forecast free therapy hours: replay engine. Everything the pages show is computed here from data.json and one config.
const ENGINE = (() => {
  const DEFAULTS = {
    target: 5, decay: 0.6, tf: 0.93, hist: 12, refit: 12, minHist: 4, shortPct: 60, skipHol: true,
    replayStart: "2026-05-11",
    demand: "data", fixedLow: 30, fixedHigh: 70, kept: null, dollars: 114,
    pMinWeeks: 12, pMinRecent: 8, pSafe: 90, pMaxOver: 0.3, pOpenWeeks: 2, pClosedNow: true,
  };
  const GRID = Array.from({ length: 121 }, (_, g) => +(g * 0.05).toFixed(2)); // c from 0 to 6

  function forecast(p, i, cfg, D, tplNow) {
    const W = D.meta.weeks;
    const tpl = tplNow ?? p.tpl[i];
    if (!(tpl > 0)) return { guard: "no template hours" };
    let num = 0, den = 0, n = 0, sum = 0;
    for (let k = 0; k < cfg.hist; k++) {
      const j = i - 1 - k; if (j < 0) break;
      const t = p.tpl[j], w = Math.pow(cfg.decay, k);
      if (t > 0) { n++; sum += t; }
      num += w * p.free[j]; den += w * t;
    }
    if (n < cfg.minHist) return { guard: `under ${cfg.minHist} weeks of history` };
    const mon = W[i] ?? D.meta.nextWeek;
    if (cfg.skipHol && D.meta.holidays[mon]) return { guard: `holiday week (${D.meta.holidays[mon]})` };
    const usual = sum / n;
    if (tpl < cfg.shortPct / 100 * usual) return { guard: `short week: ${tpl.toFixed(0)} h vs usual ${usual.toFixed(0)} h` };
    const share = den > 0 ? num / den : 0;
    return { fc: tpl * cfg.tf * share, share, usual };
  }

  function run(D, cfgIn) {
    const cfg = { ...DEFAULTS, ...cfgIn };
    if (cfg.kept == null) cfg.kept = D.meta.newKept;
    const W = D.meta.weeks, NW = W.length;
    const start = Math.max(0, W.findIndex(w => w >= cfg.replayStart));
    const P = D.providers.map(p => {
      const fc = new Array(NW).fill(null), guard = new Array(NW).fill(null), share = new Array(NW).fill(null);
      for (let i = 0; i < NW; i++) { const f = forecast(p, i, cfg, D); if (f.guard) guard[i] = f.guard; else { fc[i] = f.fc; share[i] = f.share; } }
      return { fc, guard, share };
    });
    // weekly re-fit of c on the previous `refit` weeks, all therapists, so over-opened <= target % of opened
    const pools = W.map(() => []);
    P.forEach((q, pi) => { const p = D.providers[pi]; for (let j = 0; j < NW; j++) if (q.fc[j] != null) pools[j].push(q.fc[j], p.fw[j]); });
    const cw = new Array(NW + 1).fill(2);
    for (let i = 0; i <= NW; i++) {
      const so = new Float64Array(GRID.length), sv = new Float64Array(GRID.length); let any = false;
      for (let j = Math.max(0, i - cfg.refit); j < Math.min(i, NW); j++) {
        const a = pools[j];
        for (let t = 0; t < a.length; t += 2) {
          any = true; const f = a[t], fw = a[t + 1], s = Math.sqrt(f + 1);
          for (let g = 0; g < GRID.length; g++) { const o = Math.floor(Math.max(0, f - GRID[g] * s)); if (o === 0) break; so[g] += o; if (o > fw) sv[g] += o - fw; }
        }
      }
      if (!any) continue;
      let ch = GRID[GRID.length - 1];
      for (let g = 0; g < GRID.length; g++) if (sv[g] <= cfg.target / 100 * so[g]) { ch = GRID[g]; break; }
      cw[i] = ch;
    }
    P.forEach((q, pi) => {
      const p = D.providers[pi];
      q.open = new Array(NW).fill(0); q.over = new Array(NW).fill(0); q.margin = new Array(NW).fill(null);
      q.capped = new Array(NW).fill(false); q.closed = new Array(NW).fill(null); q.seenClosed = new Array(NW).fill(null);
      for (let i = 0; i < NW; i++) {
        if (q.fc[i] != null) {
          q.margin[i] = cw[i] * Math.sqrt(q.fc[i] + 1);
          q.open[i] = Math.floor(Math.max(0, q.fc[i] - q.margin[i]));
          q.over[i] = Math.max(0, q.open[i] - p.fw[i]);
        }
        q.capped[i] = !!p.en[i] && p.thr[i] > 0;
        if (q.capped[i] && p.hc[i] != null) { q.closed[i] = p.hc[i] >= p.thr[i]; q.seenClosed[i] = p.seen[i] >= p.thr[i]; }
      }
      const f = forecast(p, NW, cfg, D, p.next.tpl);
      q.next = f.guard ? { guard: f.guard, open: 0 } : (() => {
        const m = cw[NW] * Math.sqrt(f.fc + 1), v = Math.floor(Math.max(0, f.fc - m));
        return { fc: f.fc, margin: m, open: Math.min(v, Math.floor(p.next.free)), byForecast: v };
      })();
    });
    // demand (refill) rates from calendars open under today's rule, inside the window
    let np = 0, fr = 0, fl = 0, tp = 0;
    const provHigh = P.map((q, pi) => {
      const p = D.providers[pi]; let f = 0, t = 0;
      for (let i = start; i < NW; i++) if (q.closed[i] === false && p.tpl[i] > 0) { np += p.np[i]; fr += p.free[i]; f += p.filled[i]; t += p.tpl[i]; }
      fl += f; tp += t; return t >= 20 ? Math.min(1, f / t) : null;
    });
    const orgLow = np / Math.max(1e-9, np + fr), orgHigh = Math.min(1, fl / Math.max(1e-9, tp));
    const rates = P.map((_, pi) => cfg.demand === "fixed"
      ? [cfg.fixedLow / 100, cfg.fixedHigh / 100]
      : [Math.min(orgLow, provHigh[pi] ?? orgHigh), Math.max(orgLow, provHigh[pi] ?? orgHigh)]);
    return { cfg, D, P, cw, start, NW, rates, orgLow, orgHigh };
  }

  // per provider summary for weeks [from, to)
  function summ(R, pi, from, to) {
    const p = R.D.providers[pi], q = R.P[pi], [lo, hi] = R.rates[pi];
    const s = { weeks: 0, tpl: 0, free: 0, filled: 0, bk: 0, freeBlocked: 0, fw: 0, used: 0, lost: 0, nc: 0, nl: 0, capWeeks: 0, closedWeeks: 0, blocked: 0,
      evalW: 0, opened: 0, over: 0, safeW: 0, openW: 0, openC: 0, trueC: 0, overC: 0, openWC: 0, seenOpenW: 0, seenOpp: 0,
      openTodayNp: 0, heldBack: 0, lo, hi };
    for (let i = Math.max(0, from); i < Math.min(to, R.NW); i++) {
      if (p.tpl[i] > 0) s.weeks++;
      s.tpl += p.tpl[i]; s.free += p.free[i]; s.filled += p.filled[i]; s.bk += p.bk[i]; s.fw += p.fw[i]; s.used += p.used[i]; s.lost += p.lost[i]; s.nc += p.nc[i]; s.nl += p.nl[i];
      if (!q.capped[i]) continue;
      if (q.fc[i] != null) { s.evalW++; s.opened += q.open[i]; s.over += q.over[i]; if (q.over[i] === 0) s.safeW++; if (q.open[i] > 0) s.openW++; }
      if (q.closed[i] == null) continue;
      s.capWeeks++;
      if (q.closed[i]) {
        s.closedWeeks++; s.blocked += p.fw[i]; s.freeBlocked += p.free[i];
        s.openC += q.open[i]; s.trueC += Math.min(q.open[i], p.fw[i]); s.overC += q.over[i]; if (q.open[i] > 0) s.openWC++;
        if (!q.seenClosed[i]) { s.seenOpenW++; s.seenOpp += p.fw[i]; }
      } else if (p.tpl[i] > 0) {
        s.openTodayNp += p.np[i]; s.heldBack += Math.max(0, Math.floor(p.np[i]) - q.open[i]);
      }
    }
    s.refLo = s.trueC * lo; s.refHi = s.trueC * hi;
    s.compLo = s.refLo * R.cfg.kept; s.compHi = s.refHi * R.cfg.kept;
    s.usdLo = s.compLo * R.cfg.dollars; s.usdHi = s.compHi * R.cfg.dollars;
    return s;
  }

  function eligible(R, pi) {
    const c = R.cfg, q = R.P[pi], p = R.D.providers[pi], NW = R.NW;
    let ev = 0, safe = 0, over = 0, recent = 0, openLast4 = 0;
    for (let i = R.start; i < NW; i++) if (q.fc[i] != null) { ev++; if (q.over[i] === 0) safe++; over += q.over[i]; if (i >= NW - 16) recent++; }
    for (let i = NW - 4; i < NW; i++) if (q.open[i] > 0) openLast4++;
    const closedNow = q.closed[NW - 1] === true;
    const why = [];
    if (!p.now.en) why.push("panel off");
    if (ev < c.pMinWeeks) why.push(`${ev} replay weeks < ${c.pMinWeeks}`);
    if (recent < c.pMinRecent) why.push(`${recent} recent weeks < ${c.pMinRecent}`);
    if (ev && 100 * safe / ev < c.pSafe) why.push(`safe ${Math.round(100 * safe / ev)}% < ${c.pSafe}%`);
    if (ev && over / ev > c.pMaxOver) why.push(`over-opened ${(over / ev).toFixed(2)} h/wk > ${c.pMaxOver}`);
    if (openLast4 < c.pOpenWeeks) why.push(`opened ${openLast4} of last 4 weeks < ${c.pOpenWeeks}`);
    if (c.pClosedNow && !closedNow) why.push("not closed by head count now");
    return { ok: why.length === 0, why, ev, safePct: ev ? 100 * safe / ev : 0, overWk: ev ? over / ev : 0, openLast4, closedNow };
  }

  function org(R) {
    const t = { providers: 0, provOpenC: 0, provOpen: 0 };
    const keys = ["weeks", "tpl", "free", "filled", "bk", "freeBlocked", "fw", "used", "lost", "nc", "nl", "capWeeks", "closedWeeks", "blocked", "evalW", "opened", "over", "safeW", "openW",
      "openC", "trueC", "overC", "openWC", "seenOpenW", "seenOpp", "openTodayNp", "heldBack", "refLo", "refHi", "compLo", "compHi", "usdLo", "usdHi"];
    keys.forEach(k => t[k] = 0);
    let eligibleN = 0;
    R.D.providers.forEach((p, pi) => {
      const s = summ(R, pi, R.start, R.NW);
      if (!s.evalW && !s.capWeeks) return;
      t.providers++; keys.forEach(k => t[k] += s[k]);
      if (s.openWC > 0) t.provOpenC++; if (s.openW > 0) t.provOpen++;
      if (eligible(R, pi).ok) eligibleN++;
    });
    t.eligible = eligibleN;
    t.weeksInWindow = R.NW - R.start;
    return t;
  }

  return { DEFAULTS, run, summ, eligible, org, forecast };
})();
