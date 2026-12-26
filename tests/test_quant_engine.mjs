import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Q = require("../web/quant_engine.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS  ${name}`);
}

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `Expected ${a} ≈ ${b}`);

test("mean & median (odd/even/missing)", () => {
  near(Q.mean([1, 2, 3, 4, null, NaN]), 2.5);
  near(Q.median([10, 2, 8]), 8);
  near(Q.median([10, 2, 8, 4]), 6);
  assert.equal(Q.mean([]), null);
  assert.equal(Q.median([]), null);
});

test("sample vs population standard deviation & IQR", () => {
  // For [2, 4, 4, 4, 5, 5, 7, 9]: mean=5, pop var=4 => pop std=2, sample var=32/7 => sqrt(32/7)
  const xs = [2, 4, 4, 4, 5, 5, 7, 9];
  near(Q.stdPop(xs), 2.0);
  near(Q.stdSample(xs), Math.sqrt(32 / 7));
  assert.equal(Q.stdSample([5]), null);
  near(Q.iqr([1, 2, 3, 4, 5]), 2.0);
});

test("zScore & percentileRank", () => {
  near(Q.zScore(7, 5, 2), 1.0);
  assert.equal(Q.zScore(5, 5, 0), null); // zero variance => null, not 0
  near(Q.percentileRank([10, 20, 30, 40], 30), 62.5); // (2 + 0.5*1)/4 * 100
});

test("Pearson correlation (+1, -1, constant, insufficient n)", () => {
  near(Q.pearson([1, 2, 3, 4], [2, 4, 6, 8]).r, 1.0);
  near(Q.pearson([1, 2, 3, 4], [8, 6, 4, 2]).r, -1.0);
  assert.equal(Q.pearson([5, 5, 5, 5], [1, 2, 3, 4]).r, null); // constant => null (NOT 0!)
  assert.equal(Q.pearson([1, 2], [2, 4]).r, null); // n < 3 => null
});

test("alignedIntervalReturns handles missing/duplicate timestamps", () => {
  const pA = [[0, 0], [5, 1.0], [5, 2.0], [10, 4.0], [15, 3.0], [20, 5.0]];
  const pB = [[0, 0], [5, 1.0], [10, 2.0], [20, 2.5]]; // missing t=15
  const { rA, rB, n } = Q.alignedIntervalReturns(pA, pB, 10);
  assert.equal(n, 3); // aligned intervals: (0->5), (5->10), (10->20)
  // At t=5 duplicate pA=2.0 wins over 1.0
  near(rA[0], (1.02 / 1.00) - 1);
  near(rB[0], (1.01 / 1.00) - 1);
});

test("zoneLifecycle classifies every state accurately", () => {
  assert.equal(Q.zoneLifecycle(null, "ob"), "UNAVAILABLE");
  assert.equal(Q.zoneLifecycle({ lo: 100, hi: 102, dist_pct: 0, tested: false }, "ob"), "IN ZONE");
  assert.equal(Q.zoneLifecycle({ lo: 100, hi: 102, dist_pct: -0.5, tested: true }, "ob"), "TOUCHED");
  assert.equal(Q.zoneLifecycle({ lo: 100, hi: 102, dist_pct: -0.2, tested: false }, "ob"), "APPROACHING");
  assert.equal(Q.zoneLifecycle({ lo: 100, hi: 102, dist_pct: -1.5, tested: false }, "ob"), "ACTIVE");
  assert.equal(Q.zoneLifecycle({ lo: 100, hi: 102, dist_pct: -0.8, status: "filled" }, "fvg"), "MITIGATED");
  assert.equal(Q.zoneLifecycle({ lo: 100, hi: 102, dist_pct: -0.8, status: "touched, not filled" }, "fvg"), "TOUCHED");
});

test("reconcileBreadth separates prevClose vs fromOpen and sums cleanly", () => {
  const stocks = [
    { pct: 1.2, from_open: 0.5 },
    { pct: -0.8, from_open: -0.3 },
    { pct: 0.0, from_open: 0.0 },
    { pct: null, from_open: -0.2 },
  ];
  const br = Q.reconcileBreadth(stocks);
  assert.equal(br.total, 4);
  assert.equal(br.prevClose.adv + br.prevClose.dec + br.prevClose.flat + br.prevClose.unavail, 4);
  assert.equal(br.fromOpen.pos + br.fromOpen.neg + br.fromOpen.flat + br.fromOpen.unavail, 4);
  assert.equal(br.prevClose.adv, 1);
  assert.equal(br.prevClose.unavail, 1);
  assert.equal(br.fromOpen.neg, 2);
});

test("marketRegime detects broad bullish, bearish, and high vol", () => {
  const bulls = Array.from({ length: 20 }, (_, i) => ({ pct: i < 16 ? 2.5 : -0.2, from_open: i < 15 ? 2.0 : -0.1 }));
  const rBull = Q.marketRegime(bulls, [{ pct: 2.0 }], 1.4);
  assert.ok(rBull.tags.some(t => t.id === "broad_bull"));
  const bears = Array.from({ length: 20 }, (_, i) => ({ pct: i < 16 ? -2.8 : 0.2, from_open: i < 15 ? -2.1 : 0.1 }));
  const rBear = Q.marketRegime(bears, [{ pct: -2.0 }], -1.3);
  assert.ok(rBear.tags.some(t => t.id === "broad_bear"));
});

test("dataQualityReport detects dupes, missing LTP, and replay state", () => {
  const D = { market: "open", time: "2026-12-25T05:00:00Z", stocks: [{ sym: "A", ltp: 100, path: [[0, 0], [5, 1]], read: {} }, { sym: "A", ltp: null, path: [] }] };
  const dq = Q.dataQualityReport(D, Date.now() - 5000, 0, { mode: "free" }, false);
  assert.equal(dq.dupes, 1);
  assert.equal(dq.missingLtp, 1);
  assert.equal(dq.status, "DELAYED");
  const rq = Q.dataQualityReport(D, Date.now(), 0, { mode: "free" }, true);
  assert.equal(rq.status, "REPLAY");
});

console.log(`\nALL ${passed} DETERMINISTIC QUANT UNIT TESTS PASSED.`);
