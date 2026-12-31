const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { test } = require("node:test");
const vm = require("node:vm");

const context = vm.createContext({
  window: { addEventListener() {} },
  fetch: () => new Promise(() => {}),
});
vm.runInContext(readFileSync(join(__dirname, "public", "app.js"), "utf8"), context);
const paths = values => {
  context.values = values;
  return JSON.parse(vm.runInContext(
    "JSON.stringify(chartLinePaths(values, i => i * 10, v => 100 - v))", context,
  ));
};

test("adjacent observations, including zero, form one continuous line", () => {
  assert.deepEqual(paths([2, 0, 4]), {
    d: "M0.0 98.0 L10.0 100.0 L20.0 96.0 ", gaps: [],
  });
});

test("missing weeks have separate visual connectors, never solid data segments", () => {
  const values = [2, null, null, 5, 6, null, 0];
  assert.deepEqual(paths(values), {
    d: "M0.0 98.0 M30.0 95.0 L40.0 94.0 M60.0 100.0 ",
    gaps: ["M0.0 98.0 L30.0 95.0", "M40.0 94.0 L60.0 100.0"],
  });
  assert.deepEqual(values, [2, null, null, 5, 6, null, 0]);
});

test("no extrapolation at either end or across an entirely empty series", () => {
  assert.deepEqual(paths([null, 3, null]), { d: "M10.0 97.0 ", gaps: [] });
  assert.deepEqual(paths([null, null]), { d: "", gaps: [] });
  assert.deepEqual(paths([]), { d: "", gaps: [] });
});

test("non-finite observations cannot create invalid SVG coordinates", () => {
  assert.deepEqual(paths([1, NaN, Infinity, undefined, 2]), {
    d: "M0.0 99.0 M40.0 98.0 ", gaps: ["M0.0 99.0 L40.0 98.0"],
  });
});

test("cap comparison recovers hours only at calendars the head count closed", () => {
  // weeks: open under all rules; closed but seen-open; closed under both head counts; holiday with cap off
  context.data = { meta: { weeks: ["a", "b", "c", "d"], holidays: { d: "Holiday" } }, providers: [{ fw: [3, 5, 4, 9], hc: [1, 12, 12, 1], seen: [1, 7, 10, 1] }] };
  context.run = {
    start: 0, NW: 4, rates: [[0.5, 1]], cfg: { kept: 1, dollars: 10 },
    P: [{ capped: [true, true, true, false], closed: [false, true, true, null], seenClosed: [false, false, true, null], open: [2, 6, 0, 5], over: [0, 1, 0, 0] }],
  };
  const t = JSON.parse(vm.runInContext("JSON.stringify(compareStats(data, run))", context));
  assert.deepEqual([t.last, t.weeks, t.closedWeeks, t.blocked], [2, 3, 2, 9]);
  assert.deepEqual([t.head.openW, t.head.hours, t.head.recovered], [1, 3, 0]);
  assert.deepEqual([t.seen.openW, t.seen.hours, t.seen.recovered, t.seen.provs], [2, 8, 5, 1]);
  assert.deepEqual([t.fc.openW, t.fc.hours, t.fc.recovered, t.fcOver, t.fcOfferedClosed], [2, 8, 5, 1, 6]);
  assert.deepEqual([t.unseen, t.reopenedW, t.seen.usdLo, t.seen.usdHi], [5, 1, 25, 50]);
});

test("saving before the preview debounce finishes applies the saved parameters", () => {
  const controls = new Map();
  let saved, cancelled;
  context.document = {
    querySelectorAll: () => [],
    querySelector: selector => {
      if (!controls.has(selector)) controls.set(selector, {});
      return controls.get(selector);
    },
  };
  context.ENGINE = { run: (_, cfg) => ({ cfg: { ...cfg } }) };
  context.localStorage = { setItem: (_, value) => { saved = JSON.parse(value); } };
  context.clearTimeout = id => { cancelled = id; };
  vm.runInContext(`
    D = {};
    AGREED = { target: 5 };
    DRAFT = { target: 10 };
    R = RD = { cfg: { target: 5 } };
    rerunT = 123;
    render = () => {};
    wireConfig();
  `, context);
  controls.get("#save").onclick();
  assert.equal(cancelled, 123);
  assert.deepEqual(saved, { target: 10 });
  assert.equal(vm.runInContext("R.cfg.target", context), 10);
  assert.equal(vm.runInContext("AGREED.target", context), 10);
  assert.equal(vm.runInContext("R === RD", context), true);
});
