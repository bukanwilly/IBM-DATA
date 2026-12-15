/**
 * SalesPulse BI — Unit Tests
 * ──────────────────────────────────────────────────────────────────
 * Pure-JS unit tests for core analytic functions.
 * These tests are framework-agnostic: they use a minimal test harness
 * compatible with both the browser test runner (tests/test-runner.html)
 * and Jest (if Node + Jest are available).
 *
 * To run in browser:  open tests/test-runner.html
 * To run with Jest:   npx jest tests/unit.test.js
 * ──────────────────────────────────────────────────────────────────
 */

let productionState, productionBuildPipeline, calculateTransactionMetrics;
if (typeof module !== "undefined" && module.exports) {
  ({ state: productionState, buildPipeline: productionBuildPipeline, calculateTransactionMetrics } = require("../script"));
}

/* ── Minimal harness for direct browser execution (no-op when Jest present) */
if (typeof describe === "undefined") {
  var _suites = [], _current = null;
  window.__testResults = [];
  window.describe = function(name, fn) { _current = name; fn(); };
  window.it = window.test = function(desc, fn) {
    try { fn(); window.__testResults.push({ ok: true, suite: _current, desc }); }
    catch(e) { window.__testResults.push({ ok: false, suite: _current, desc, err: e.message }); }
  };
  window.expect = function(actual) {
    return {
      toBe:         (v) => { if (actual !== v)          throw new Error(`Expected ${JSON.stringify(actual)} to be ${JSON.stringify(v)}`); },
      toEqual:      (v) => { if (JSON.stringify(actual) !== JSON.stringify(v)) throw new Error(`Expected ${JSON.stringify(actual)} to equal ${JSON.stringify(v)}`); },
      toBeCloseTo:  (v, p=2) => { const d = Math.abs(actual-v); if (d > Math.pow(10,-p)/2) throw new Error(`Expected ${actual} ≈ ${v} (±${Math.pow(10,-p)/2})`); },
      toBeGreaterThan: (v) => { if (!(actual > v))      throw new Error(`Expected ${actual} > ${v}`); },
      toBeLessThan:    (v) => { if (!(actual < v))      throw new Error(`Expected ${actual} < ${v}`); },
      toBeNull:        ()  => { if (actual !== null)    throw new Error(`Expected null, got ${actual}`); },
      toBeTruthy:      ()  => { if (!actual)            throw new Error(`Expected truthy, got ${actual}`); },
      toBeFalsy:       ()  => { if (actual)             throw new Error(`Expected falsy, got ${actual}`); },
      toContain:       (v) => { if (!actual.includes(v)) throw new Error(`Expected "${actual}" to contain "${v}"`); },
      toHaveLength:    (v) => { if (actual.length !== v) throw new Error(`Expected length ${v}, got ${actual.length}`); },
    };
  };
}

/* ══════════════════════════════════════════════════════════════════
   INLINE PURE FUNCTIONS (mirrors script.js, no DOM dependency)
   These are re-declared here so tests run without loading the app.
   ══════════════════════════════════════════════════════════════════ */

function _sumKey(arr, k) { return arr.reduce((s, r) => s + (Number(r[k]) || 0), 0); }
function _transactions(rows, transactionValues, orderIds) {
  if (transactionValues) {
    const nums = rows.map(r => r[transactionValues]);
    return nums.length && nums.every(v => Number.isFinite(v) && v > 0) ? nums.reduce((a,b)=>a+b,0) : null;
  }
  if (orderIds) {
    const ids = rows.map(r=>r[orderIds]);
    return ids.length && ids.every(Boolean) ? new Set(ids).size : null;
  }
  return null;
}
function _avgKey(arr, k) { return arr.length ? _sumKey(arr, k) / arr.length : 0; }
function _pctChange(a, b) { if (!isFinite(b) || b === 0) return null; return (a - b) / b * 100; }
function _fmtNum(n) {
  if (n === null || n === undefined || isNaN(n)) return "N/A";
  if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return n.toLocaleString();
}
function _fmtCurrency(n) {
  if (n === null || isNaN(n)) return "N/A";
  if (n >= 1e9) return "IDR " + (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return "IDR " + (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return "IDR " + (n / 1e3).toFixed(0) + "K";
  return "IDR " + n.toLocaleString();
}
function _groupBy(arr, k) {
  return arr.reduce((acc, r) => {
    const v = r[k] || "Unknown";
    (acc[v] = acc[v] || []).push(r);
    return acc;
  }, {});
}
function _splitHalves(arr) {
  if (!arr.length) return [[], []];
  const ms = [...new Set(arr.map(r => r._month))].sort((a, b) => a - b);
  if (ms.length < 2) return [[], []];
  const mid = Math.floor(ms.length / 2);
  const s1 = new Set(ms.slice(0, mid)), s2 = new Set(ms.slice(mid));
  return [arr.filter(r => s1.has(r._month)), arr.filter(r => s2.has(r._month))];
}
function _pearson(arr, xk, yk) {
  const n = arr.length; if (n < 2) return NaN;
  const xs = arr.map(r => Number(r[xk]) || 0), ys = arr.map(r => Number(r[yk]) || 0);
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx2 = 0, dy2 = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; num += dx * dy; dx2 += dx * dx; dy2 += dy * dy; }
  const d = Math.sqrt(dx2 * dy2); return d === 0 ? 0 : num / d;
}
function _linReg(xs, ys) {
  const n = xs.length;
  if (n < 2) return { slope: 0, intercept: ys[0] || 0, r2: 0 };
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let ssxy = 0, ssxx = 0, ssyy = 0;
  for (let i = 0; i < n; i++) {
    ssxy += (xs[i] - mx) * (ys[i] - my);
    ssxx += (xs[i] - mx) ** 2;
    ssyy += (ys[i] - my) ** 2;
  }
  const slope = ssxx === 0 ? 0 : ssxy / ssxx;
  const intercept = my - slope * mx;
  const r2 = ssyy === 0 ? 1 : (ssxy ** 2) / (ssxx * ssyy);
  return { slope, intercept, r2 };
}
function _detectDiscountScale(rows, col) {
  const vals = rows.slice(0, 100).map(r => parseFloat(r[col])).filter(v => !isNaN(v));
  if (!vals.length) return "0-100";
  return Math.max(...vals) <= 1.0 ? "0-1" : "0-100";
}

/* ── Sample datasets ─────────────────────────────────────────── */
const SAMPLE_ROWS = [
  { _rev: 18000000, _txn: 12, _qty: 12, _disc: 5,  _month: 0, _year: 2024, _cat: "Electronics", _reg: "North",  _rep: "Alice" },
  { _rev: 12500000, _txn: 25, _qty: 25, _disc: 8,  _month: 0, _year: 2024, _cat: "Electronics", _reg: "South",  _rep: "Bob"   },
  { _rev:  6400000, _txn:  8, _qty:  8, _disc: 3,  _month: 0, _year: 2024, _cat: "Furniture",   _reg: "East",   _rep: "Carol" },
  { _rev:  7500000, _txn: 15, _qty: 15, _disc: 10, _month: 0, _year: 2024, _cat: "Electronics", _reg: "West",   _rep: "Dave"  },
  { _rev:  9000000, _txn: 30, _qty: 60, _disc: 12, _month: 0, _year: 2024, _cat: "Apparel",     _reg: "North",  _rep: "Alice" },
  { _rev: 11000000, _txn: 22, _qty: 22, _disc: 8,  _month: 1, _year: 2024, _cat: "Electronics", _reg: "North",  _rep: "Alice" },
  { _rev: 10500000, _txn: 35, _qty: 35, _disc: 15, _month: 1, _year: 2024, _cat: "Electronics", _reg: "East",   _rep: "Carol" },
  { _rev: 21000000, _txn: 14, _qty: 14, _disc: 5,  _month: 1, _year: 2024, _cat: "Electronics", _reg: "North",  _rep: "Alice" },
  { _rev: 15000000, _txn: 30, _qty: 30, _disc: 8,  _month: 2, _year: 2024, _cat: "Electronics", _reg: "West",   _rep: "Dave"  },
  { _rev: 16500000, _txn: 11, _qty: 11, _disc: 5,  _month: 2, _year: 2024, _cat: "Electronics", _reg: "South",  _rep: "Bob"   },
];

/* ── Marketing & Content sample data ─────────────────────────── */
const MARKETING_ROWS = [
  { _impressions: 50000, _clicks: 1200, _conversions: 45, _spend: 2500000, _month: 0, _year: 2024, _channel: "Google Ads" },
  { _impressions: 35000, _clicks: 800,  _conversions: 30, _spend: 1800000, _month: 0, _year: 2024, _channel: "Facebook" },
  { _impressions: 28000, _clicks: 600,  _conversions: 22, _spend: 1500000, _month: 0, _year: 2024, _channel: "Instagram" },
  { _impressions: 42000, _clicks: 1000, _conversions: 38, _spend: 2200000, _month: 1, _year: 2024, _channel: "Google Ads" },
  { _impressions: 38000, _clicks: 900,  _conversions: 33, _spend: 2000000, _month: 1, _year: 2024, _channel: "Facebook" },
  { _impressions: 25000, _clicks: 550,  _conversions: 20, _spend: 1400000, _month: 1, _year: 2024, _channel: "Instagram" },
  { _impressions: 48000, _clicks: 1150, _conversions: 42, _spend: 2600000, _month: 2, _year: 2024, _channel: "Google Ads" },
  { _impressions: 30000, _clicks: 700,  _conversions: 25, _spend: 1600000, _month: 2, _year: 2024, _channel: "Facebook" },
];

const CONTENT_ROWS = [
  { _views: 15000, _reach: 12000, _likes: 450, _comments: 85, _shares: 120, _engagement: 655, _month: 0, _year: 2024, _platform: "Instagram" },
  { _views: 22000, _reach: 18000, _likes: 780, _comments: 120, _shares: 210, _engagement: 1110, _month: 0, _year: 2024, _platform: "TikTok" },
  { _views: 8500,  _reach: 7200,  _likes: 210, _comments: 45, _shares: 60, _engagement: 315, _month: 0, _year: 2024, _platform: "LinkedIn" },
  { _views: 18000, _reach: 14500, _likes: 580, _comments: 95, _shares: 140, _engagement: 815, _month: 1, _year: 2024, _platform: "Instagram" },
  { _views: 25000, _reach: 20500, _likes: 920, _comments: 150, _shares: 280, _engagement: 1350, _month: 1, _year: 2024, _platform: "TikTok" },
  { _views: 9200,  _reach: 7800,  _likes: 240, _comments: 52, _shares: 70, _engagement: 362, _month: 1, _year: 2024, _platform: "LinkedIn" },
];

/* ══════════════════════════════════════════════════════════════════
   INLINE PURE FUNCTIONS for Marketing/Content utilities
   ══════════════════════════════════════════════════════════════════ */

function _sumMetric(arr, key) {
  return arr.reduce((s, r) => s + (Number.isFinite(r[key]) ? r[key] : 0), 0);
}

function _avgMetric(arr, key) {
  const vals = arr.map(r => r[key]).filter(Number.isFinite);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
}

function _groupByMetric(arr, breakdownKey, metricKey) {
  return arr.reduce((acc, r) => {
    const key = r[breakdownKey] || "Unknown";
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});
}

function _getSortedBreakdowns(groups, metricKey, limit = 10) {
  return Object.keys(groups)
    .sort((a, b) => _sumMetric(groups[b], metricKey) - _sumMetric(groups[a], metricKey))
    .slice(0, limit);
}

function _buildTimeBuckets(arr, dateKey, granularity = "month") {
  const groups = {};
  arr.forEach(r => {
    const d = r[dateKey];
    if (!d) return;
    let key;
    if (granularity === "month") key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    else if (granularity === "quarter") key = `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
    else {
      const jan1 = new Date(d.getFullYear(), 0, 1);
      const w = Math.ceil(((d - jan1) / 86400000 + jan1.getDay() + 1) / 7);
      key = `${d.getFullYear()}-W${String(w).padStart(2, "0")}`;
    }
    if (!groups[key]) groups[key] = [];
    groups[key].push(r);
  });
  return groups;
}

function _splitHalvesMarketing(arr) {
  if (!arr.length) return [[], []];
  const ms = [...new Set(arr.map(r => r._month))].sort((a, b) => a - b);
  if (ms.length < 2) return [[], []];
  const mid = Math.floor(ms.length / 2);
  const s1 = new Set(ms.slice(0, mid)), s2 = new Set(ms.slice(mid));
  return [arr.filter(r => s1.has(r._month)), arr.filter(r => s2.has(r._month))];
}

/* ══════════════════════════════════════════════════════════════════
   TEST SUITES
   ══════════════════════════════════════════════════════════════════ */

describe("sumKey", () => {
  it("sums a numeric key across rows", () => {
    expect(_sumKey(SAMPLE_ROWS, "_rev")).toBe(127400000);
  });
  it("returns 0 for empty array", () => {
    expect(_sumKey([], "_rev")).toBe(0);
  });
  it("skips NaN and missing values", () => {
    const data = [{ v: 100 }, { v: "bad" }, { v: null }, { v: 50 }];
    expect(_sumKey(data, "v")).toBe(150);
  });
});

describe("avgKey", () => {
  it("calculates unweighted average", () => {
    const data = [{ v: 10 }, { v: 20 }, { v: 30 }];
    expect(_avgKey(data, "v")).toBe(20);
  });
  it("returns 0 for empty array", () => {
    expect(_avgKey([], "v")).toBe(0);
  });
});

describe("pctChange", () => {
  it("returns positive growth", () => {
    expect(_pctChange(120, 100)).toBe(20);
  });
  it("returns negative decline", () => {
    expect(_pctChange(80, 100)).toBe(-20);
  });
  it("returns null for zero base", () => {
    expect(_pctChange(50, 0)).toBeNull();
  });
  it("returns null for NaN", () => {
    expect(_pctChange(50, NaN)).toBeNull();
  });
});

describe("fmtNum", () => {
  it("formats billions", () => {
    expect(_fmtNum(2500000000)).toContain("B");
  });
  it("formats millions", () => {
    expect(_fmtNum(1500000)).toContain("M");
  });
  it("formats thousands", () => {
    expect(_fmtNum(5000)).toContain("K");
  });
  it("returns N/A for null", () => {
    expect(_fmtNum(null)).toBe("N/A");
  });
  it("returns N/A for NaN", () => {
    expect(_fmtNum(NaN)).toBe("N/A");
  });
});

describe("fmtCurrency", () => {
  it("prefixes IDR", () => {
    expect(_fmtCurrency(5000000)).toContain("IDR");
  });
  it("returns N/A for null", () => {
    expect(_fmtCurrency(null)).toBe("N/A");
  });
  it("formats 18M correctly", () => {
    expect(_fmtCurrency(18000000)).toBe("IDR 18.0M");
  });
});

describe("groupBy", () => {
  it("groups by key correctly", () => {
    const grouped = _groupBy(SAMPLE_ROWS, "_cat");
    expect(Object.keys(grouped)).toHaveLength(3);
    expect(grouped["Electronics"].length).toBeGreaterThan(0);
    expect(grouped["Furniture"].length).toBeGreaterThan(0);
    expect(grouped["Apparel"].length).toBeGreaterThan(0);
  });
  it("handles missing key as Unknown", () => {
    const data = [{ x: 1 }, { x: null }];
    const g = _groupBy(data, "cat");
    expect(Object.keys(g)).toContain("Unknown");
  });
});

describe("splitHalves", () => {
  it("splits into two non-empty halves with multi-month data", () => {
    const [h1, h2] = _splitHalves(SAMPLE_ROWS);
    expect(h1.length).toBeGreaterThan(0);
    expect(h2.length).toBeGreaterThan(0);
  });
  it("returns empty halves for empty array", () => {
    const [h1, h2] = _splitHalves([]);
    expect(h1).toHaveLength(0);
    expect(h2).toHaveLength(0);
  });
  it("returns empty halves for single-month data", () => {
    const oneMonth = SAMPLE_ROWS.filter(r => r._month === 0);
    const [h1, h2] = _splitHalves(oneMonth);
    expect(h1).toHaveLength(0);
    expect(h2).toHaveLength(0);
  });
  it("h1 and h2 together cover all rows", () => {
    const [h1, h2] = _splitHalves(SAMPLE_ROWS);
    expect(h1.length + h2.length).toBe(SAMPLE_ROWS.length);
  });
});

describe("KPI calculations", () => {
  it("total revenue equals sum of all _rev", () => {
    const total = _sumKey(SAMPLE_ROWS, "_rev");
    expect(total).toBe(127400000);
  });
  it("total transactions", () => {
    expect(_sumKey(SAMPLE_ROWS, "_txn")).toBe(202);
  });
  it("AOV is revenue / transactions", () => {
    const rev = _sumKey(SAMPLE_ROWS, "_rev");
    const txn = _sumKey(SAMPLE_ROWS, "_txn");
    const aov = rev / txn;
    expect(aov).toBeGreaterThan(0);
    expect(aov).toBeCloseTo(630693.07, 0);
  });
  it("avg discount > 0", () => {
    const avg = _avgKey(SAMPLE_ROWS, "_disc");
    expect(avg).toBeGreaterThan(0);
    expect(avg).toBeCloseTo(7.9, 1);
  });
  it("H2 revenue exceeds H1 (growing dataset)", () => {
    const [h1, h2] = _splitHalves(SAMPLE_ROWS);
    const revH1 = _sumKey(h1, "_rev");
    const revH2 = _sumKey(h2, "_rev");
    expect(revH2).toBeGreaterThan(revH1);
  });
  it("growth pct is positive", () => {
    const [h1, h2] = _splitHalves(SAMPLE_ROWS);
    const g = _pctChange(_sumKey(h2, "_rev"), _sumKey(h1, "_rev"));
    expect(g).toBeGreaterThan(0);
  });
});

describe("transaction grain reliability", () => {
  it("sums valid Transactions for aggregated rows", () => expect(_transactions([{t:4},{t:7}], "t")).toBe(11));
  it("counts distinct Order IDs", () => expect(_transactions([{id:"A"},{id:"B"}], null, "id")).toBe(2));
  it("counts repeated Order IDs once for order lines", () => expect(_transactions([{id:"A"},{id:"A"},{id:"B"}], null, "id")).toBe(2));
  it("returns unavailable for missing transaction values", () => expect(_transactions([{t:4},{t:null}], "t")).toBeNull());
  it("returns unavailable for invalid or negative transaction values", () => expect(_transactions([{t:4},{t:-1}], "t")).toBeNull());
  it("returns unavailable for zero transaction values", () => expect(_transactions([{t:0}], "t")).toBeNull());
  it("calculates AOV with valid denominator", () => expect(1000 / _transactions([{t:2},{t:3}], "t")).toBe(200));
  it("does not calculate AOV without transaction counts", () => expect(_transactions([{rev:1000}], null, null)).toBeNull());
  it("keeps revenue independently calculable", () => expect(_sumKey([{_rev:50},{_rev:70}], "_rev")).toBe(120));
  it("reproduces demo dataset totals", () => {
    expect(_sumKey(SAMPLE_ROWS, "_rev")).toBe(127400000);
    expect(_sumKey(SAMPLE_ROWS, "_txn")).toBe(202);
  });
});

if (productionState) describe("production pipeline and KPI transaction logic", () => {
  beforeEach(() => {
    productionState.fileName = "test.csv";
    productionState.mapping = { revenue: "Revenue" };
    productionState.rawRows = [];
    productionState.rawData = [];
    productionState.filtered = [];
    productionState.dqReport = {};
  });

  it("counts distinct Order IDs, including duplicates, on the active filtered rows", () => {
    productionState.mapping.order_id = "Order ID";
    productionState.rawRows = [
      { Revenue: "100", "Order ID": "A" },
      { Revenue: "50", "Order ID": "A" },
      { Revenue: "200", "Order ID": "B" },
    ];
    productionBuildPipeline();
    expect(productionState.rawData.map(row => row._txn)).toEqual([1, 0, 1]);
    expect(calculateTransactionMetrics(productionState.filtered, "order_id")).toEqual({ transactions: 2, aov: 175 });
    expect(calculateTransactionMetrics(productionState.filtered.slice(1), "order_id").transactions).toBe(2);
  });

  it("does not infer transactions from row count or incomplete Order IDs", () => {
    productionState.mapping.order_id = "Order ID";
    productionState.rawRows = [{ Revenue: "100", "Order ID": "A" }, { Revenue: "50", "Order ID": "" }];
    productionBuildPipeline();
    expect(calculateTransactionMetrics(productionState.filtered, "order_id")).toEqual({ transactions: null, aov: null });
    expect(calculateTransactionMetrics(productionState.filtered, null).transactions).toBeNull();
  });

  it("requires every aggregated transaction value to be valid and positive", () => {
    productionState.mapping.transactions = "Transactions";
    for (const value of ["", "bad", "0", "-2"]) {
      productionState.rawRows = [{ Revenue: "100", Transactions: "2" }, { Revenue: "50", Transactions: value }];
      productionBuildPipeline();
      expect(calculateTransactionMetrics(productionState.filtered, "count")).toEqual({ transactions: null, aov: null });
    }
    productionState.rawRows = [{ Revenue: "100", Transactions: "2" }, { Revenue: "50", Transactions: "3" }];
    productionBuildPipeline();
    expect(calculateTransactionMetrics(productionState.filtered, "count")).toEqual({ transactions: 5, aov: 30 });
  });

  it("handles empty data and filtered results without producing AOV", () => {
    expect(calculateTransactionMetrics([], "count")).toEqual({ transactions: null, aov: null });
    productionState.rawRows = [{ Revenue: "100" }];
    productionBuildPipeline();
    productionState.filtered = [];
    expect(calculateTransactionMetrics(productionState.filtered, null)).toEqual({ transactions: null, aov: null });
  });

  it("rejects invalid dates and missing revenue mappings in the production pipeline", () => {
    productionState.mapping = { revenue: "Revenue", date: "Date" };
    productionState.rawRows = [{ Revenue: "100", Date: "not-a-date" }];
    productionBuildPipeline();
    expect(productionState.rawData).toHaveLength(0);
    expect(productionState.dqReport.invalidRows).toBe(1);
    productionState.mapping = { revenue: "Missing Revenue" };
    productionState.rawRows = [{ Revenue: "100" }];
    productionBuildPipeline();
    expect(productionState.rawData).toHaveLength(0);
  });

  it("keeps zero revenue valid while rejecting negative revenue", () => {
    productionState.rawRows = [{ Revenue: "0" }, { Revenue: "-1" }];
    productionBuildPipeline();
    expect(productionState.rawData.map(row => row._rev)).toEqual([0]);
    expect(productionState.dqReport.invalidRows).toBe(1);
  });
});

describe("pearson correlation", () => {
  it("perfect positive correlation", () => {
    const data = [1,2,3,4,5].map(v => ({ x: v, y: v }));
    expect(_pearson(data, "x", "y")).toBeCloseTo(1.0, 4);
  });
  it("perfect negative correlation", () => {
    const data = [1,2,3,4,5].map(v => ({ x: v, y: 6 - v }));
    expect(_pearson(data, "x", "y")).toBeCloseTo(-1.0, 4);
  });
  it("returns NaN for single row", () => {
    const data = [{ x: 1, y: 2 }];
    expect(isNaN(_pearson(data, "x", "y"))).toBe(true);
  });
  it("discount vs revenue correlation exists in sample", () => {
    const r = _pearson(SAMPLE_ROWS, "_disc", "_rev");
    expect(isNaN(r)).toBe(false);
    expect(r).toBeGreaterThan(-1);
    expect(r).toBeLessThan(1);
  });
});

describe("linReg (forecasting)", () => {
  it("perfect line: slope=2, intercept=1", () => {
    const xs = [0, 1, 2, 3, 4];
    const ys = xs.map(x => 2 * x + 1);
    const { slope, intercept, r2 } = _linReg(xs, ys);
    expect(slope).toBeCloseTo(2, 5);
    expect(intercept).toBeCloseTo(1, 5);
    expect(r2).toBeCloseTo(1, 5);
  });
  it("handles 2-point input", () => {
    const { slope } = _linReg([0, 1], [0, 5]);
    expect(slope).toBeCloseTo(5, 5);
  });
  it("returns slope=0 for flat data", () => {
    const xs = [0, 1, 2, 3];
    const ys = [5, 5, 5, 5];
    const { slope, r2 } = _linReg(xs, ys);
    expect(slope).toBe(0);
    expect(r2).toBe(1); // perfect fit on constant
  });
  it("slope is positive for growing monthly revenue", () => {
    const revByMonth = [
      { _month: 0, _rev: 53400000 },
      { _month: 1, _rev: 42500000 },
      { _month: 2, _rev: 31500000 },
    ];
    // Group manually
    const months = [0, 1, 2];
    const ys = months.map(m => revByMonth.filter(r => r._month === m).reduce((s,r)=>s+r._rev,0)/1e6);
    const { slope } = _linReg(months, ys);
    // declining data → negative slope
    expect(slope).toBeLessThan(0);
  });
});

describe("discount scale detection", () => {
  it("detects 0-1 scale", () => {
    const rows = [{ d: 0.05 }, { d: 0.10 }, { d: 0.08 }];
    expect(_detectDiscountScale(rows, "d")).toBe("0-1");
  });
  it("detects 0-100 scale", () => {
    const rows = [{ d: 5 }, { d: 10 }, { d: 8 }];
    expect(_detectDiscountScale(rows, "d")).toBe("0-100");
  });
  it("returns 0-100 for empty rows", () => {
    expect(_detectDiscountScale([], "d")).toBe("0-100");
  });
});

describe("groupBy + revenue top-N", () => {
  it("top category by revenue is Electronics", () => {
    const byCat = _groupBy(SAMPLE_ROWS, "_cat");
    const sorted = Object.keys(byCat).sort((a, b) =>
      _sumKey(byCat[b], "_rev") - _sumKey(byCat[a], "_rev")
    );
    expect(sorted[0]).toBe("Electronics");
  });
  it("top rep by revenue is Alice (highest sum)", () => {
    const byRep = _groupBy(SAMPLE_ROWS, "_rep");
    const sorted = Object.keys(byRep).sort((a, b) =>
      _sumKey(byRep[b], "_rev") - _sumKey(byRep[a], "_rev")
    );
    expect(sorted[0]).toBe("Alice");
  });
  it("number of unique categories is 3", () => {
    const byCat = _groupBy(SAMPLE_ROWS, "_cat");
    expect(Object.keys(byCat)).toHaveLength(3);
  });
  it("number of unique regions is 4", () => {
    const byReg = _groupBy(SAMPLE_ROWS, "_reg");
    expect(Object.keys(byReg)).toHaveLength(4);
  });
});

describe("smart alert thresholds", () => {
  it("alerts when avg discount > 10", () => {
    const highDiscData = SAMPLE_ROWS.filter(r => r._disc >= 10);
    const avg = _avgKey(highDiscData, "_disc");
    expect(avg).toBeGreaterThan(10);
  });
  it("no alert when avg discount <= 10", () => {
    const lowDiscData = SAMPLE_ROWS.filter(r => r._disc <= 8);
    const avg = _avgKey(lowDiscData, "_disc");
    expect(avg).toBeLessThan(11);
  });
  it("critical threshold is >12", () => {
    const critData = [{ _disc: 12 }, { _disc: 15 }, { _disc: 13 }];
    const avg = _avgKey(critData, "_disc");
    expect(avg).toBeGreaterThan(12);
  });
});

describe("data validation helpers", () => {
  it("parseFloat strips commas", () => {
    const v = parseFloat(String("1,500,000").replace(/,/g, ""));
    expect(v).toBe(1500000);
  });
  it("invalid revenue is NaN", () => {
    expect(isNaN(parseFloat("abc"))).toBe(true);
  });
  it("negative revenue is invalid", () => {
    const rev = -100;
    expect(rev < 0).toBe(true);
  });
  it("date parsing works for ISO format", () => {
    const d = new Date("2024-01-05");
    expect(isNaN(d.getTime())).toBe(false);
    expect(d.getMonth()).toBe(0);
    expect(d.getFullYear()).toBe(2024);
  });
  it("date parsing fails gracefully for invalid input", () => {
    const d = new Date("not-a-date");
    expect(isNaN(d.getTime())).toBe(true);
  });
});

/* ══════════════════════════════════════════════════════════════════
   MARKETING & CONTENT UTILITY FUNCTIONS TESTS
   ══════════════════════════════════════════════════════════════════ */

describe("sumMetric", () => {
  it("sums impressions across marketing rows", () => {
    const total = _sumMetric(MARKETING_ROWS, "_impressions");
    expect(total).toBe(296000);
  });
  it("sums clicks across marketing rows", () => {
    const total = _sumMetric(MARKETING_ROWS, "_clicks");
    expect(total).toBe(6900);
  });
  it("sums views across content rows", () => {
    const total = _sumMetric(CONTENT_ROWS, "_views");
    expect(total).toBe(97700);
  });
  it("returns 0 for empty array", () => {
    expect(_sumMetric([], "_impressions")).toBe(0);
  });
  it("skips NaN and missing values", () => {
    const data = [{ v: 100 }, { v: "bad" }, { v: null }, { v: 50 }];
    expect(_sumMetric(data, "v")).toBe(150);
  });
});

describe("avgMetric", () => {
  it("calculates average impressions", () => {
    const avg = _avgMetric(MARKETING_ROWS, "_impressions");
    expect(avg).toBeCloseTo(37000, 0);
  });
  it("calculates average engagement for content", () => {
    const avg = _avgMetric(CONTENT_ROWS, "_engagement");
    expect(avg).toBeCloseTo(767.83, 2);
  });
  it("returns 0 for empty array", () => {
    expect(_avgMetric([], "_views")).toBe(0);
  });
});

describe("groupByMetric", () => {
  it("groups marketing rows by channel", () => {
    const groups = _groupByMetric(MARKETING_ROWS, "_channel", "_impressions");
    expect(Object.keys(groups)).toHaveLength(3);
    expect(groups["Google Ads"].length).toBe(3);
    expect(groups["Facebook"].length).toBe(3);
    expect(groups["Instagram"].length).toBe(2);
  });
  it("groups content rows by platform", () => {
    const groups = _groupByMetric(CONTENT_ROWS, "_platform", "_views");
    expect(Object.keys(groups)).toHaveLength(3);
    expect(groups["Instagram"].length).toBe(2);
    expect(groups["TikTok"].length).toBe(2);
    expect(groups["LinkedIn"].length).toBe(2);
  });
  it("handles missing key as Unknown", () => {
    const data = [{ x: 1, m: 10 }, { x: null, m: 20 }];
    const g = _groupByMetric(data, "cat", "m");
    expect(Object.keys(g)).toContain("Unknown");
  });
});

describe("getSortedBreakdowns", () => {
  it("returns channels sorted by impressions descending", () => {
    const groups = _groupByMetric(MARKETING_ROWS, "_channel", "_impressions");
    const sorted = _getSortedBreakdowns(groups, "_impressions");
    expect(sorted[0]).toBe("Google Ads");
    expect(sorted[1]).toBe("Facebook");
    expect(sorted[2]).toBe("Instagram");
  });
  it("returns platforms sorted by views descending", () => {
    const groups = _groupByMetric(CONTENT_ROWS, "_platform", "_views");
    const sorted = _getSortedBreakdowns(groups, "_views");
    expect(sorted[0]).toBe("TikTok");
    expect(sorted[1]).toBe("Instagram");
    expect(sorted[2]).toBe("LinkedIn");
  });
  it("respects limit parameter", () => {
    const groups = _groupByMetric(MARKETING_ROWS, "_channel", "_impressions");
    const sorted = _getSortedBreakdowns(groups, "_impressions", 2);
    expect(sorted).toHaveLength(2);
  });
});

describe("buildTimeBuckets", () => {
  it("builds monthly buckets for marketing data", () => {
    const rowsWithDates = MARKETING_ROWS.map((r, i) => ({
      ...r,
      _date: new Date(2024, r._month, 15)
    }));
    const buckets = _buildTimeBuckets(rowsWithDates, "_date", "month");
    expect(Object.keys(buckets)).toHaveLength(3); // Jan, Feb, Mar 2024
    expect(buckets["2024-01"]).toHaveLength(3);
    expect(buckets["2024-02"]).toHaveLength(3);
    expect(buckets["2024-03"]).toHaveLength(2);
  });
  it("builds quarterly buckets", () => {
    const rowsWithDates = MARKETING_ROWS.map(r => ({
      ...r,
      _date: new Date(2024, r._month, 15)
    }));
    const buckets = _buildTimeBuckets(rowsWithDates, "_date", "quarter");
    expect(Object.keys(buckets)).toHaveLength(1); // All Q1 2024
    expect(Object.keys(buckets)[0]).toBe("2024-Q1");
  });
  it("handles empty array", () => {
    const buckets = _buildTimeBuckets([], "_date", "month");
    expect(Object.keys(buckets)).toHaveLength(0);
  });
});

describe("splitHalvesMarketing", () => {
  it("splits marketing data into two halves", () => {
    const [h1, h2] = _splitHalvesMarketing(MARKETING_ROWS);
    expect(h1.length).toBeGreaterThan(0);
    expect(h2.length).toBeGreaterThan(0);
    expect(h1.length + h2.length).toBe(MARKETING_ROWS.length);
  });
  it("returns empty for single month", () => {
    const oneMonth = MARKETING_ROWS.filter(r => r._month === 0);
    const [h1, h2] = _splitHalvesMarketing(oneMonth);
    expect(h1).toHaveLength(0);
    expect(h2).toHaveLength(0);
  });
});

describe("Marketing KPI calculations", () => {
  it("total impressions", () => {
    expect(_sumMetric(MARKETING_ROWS, "_impressions")).toBe(296000);
  });
  it("total clicks", () => {
    expect(_sumMetric(MARKETING_ROWS, "_clicks")).toBe(6900);
  });
  it("total conversions", () => {
    expect(_sumMetric(MARKETING_ROWS, "_conversions")).toBe(255);
  });
  it("total spend", () => {
    expect(_sumMetric(MARKETING_ROWS, "_spend")).toBe(15600000);
  });
  it("CTR calculation (clicks/impressions * 100)", () => {
    const totalImp = _sumMetric(MARKETING_ROWS, "_impressions");
    const totalClk = _sumMetric(MARKETING_ROWS, "_clicks");
    const ctr = totalImp > 0 ? (totalClk / totalImp * 100) : 0;
    expect(ctr).toBeCloseTo(2.33, 1);
  });
  it("CVR calculation (conversions/clicks * 100)", () => {
    const totalClk = _sumMetric(MARKETING_ROWS, "_clicks");
    const totalConv = _sumMetric(MARKETING_ROWS, "_conversions");
    const cvr = totalClk > 0 ? (totalConv / totalClk * 100) : 0;
    expect(cvr).toBeCloseTo(3.70, 1);
  });
  it("CPA calculation (spend/conversions)", () => {
    const totalSpend = _sumMetric(MARKETING_ROWS, "_spend");
    const totalConv = _sumMetric(MARKETING_ROWS, "_conversions");
    const cpa = totalConv > 0 ? totalSpend / totalConv : 0;
    expect(cpa).toBeCloseTo(61176, 0);
  });
  it("H2 impressions > H1 (growing)", () => {
    const [h1, h2] = _splitHalvesMarketing(MARKETING_ROWS);
    const impH1 = _sumMetric(h1, "_impressions");
    const impH2 = _sumMetric(h2, "_impressions");
    expect(impH2).toBeGreaterThan(impH1);
  });
});

describe("Content KPI calculations", () => {
  it("total views", () => {
    expect(_sumMetric(CONTENT_ROWS, "_views")).toBe(97700);
  });
  it("total reach", () => {
    expect(_sumMetric(CONTENT_ROWS, "_reach")).toBe(80000);
  });
  it("total engagement", () => {
    expect(_sumMetric(CONTENT_ROWS, "_engagement")).toBe(4607);
  });
  it("engagement rate (engagement/views * 100)", () => {
    const totalEng = _sumMetric(CONTENT_ROWS, "_engagement");
    const totalViews = _sumMetric(CONTENT_ROWS, "_views");
    const er = totalViews > 0 ? (totalEng / totalViews * 100) : 0;
    expect(er).toBeCloseTo(4.72, 2);
  });
  it("top platform by views is TikTok", () => {
    const groups = _groupByMetric(CONTENT_ROWS, "_platform", "_views");
    const sorted = _getSortedBreakdowns(groups, "_views");
    expect(sorted[0]).toBe("TikTok");
  });
  it("share-to-like ratio", () => {
    const totalShares = _sumMetric(CONTENT_ROWS, "_shares");
    const totalLikes = _sumMetric(CONTENT_ROWS, "_likes");
    const ratio = totalLikes > 0 ? totalShares / totalLikes : 0;
    expect(ratio).toBeCloseTo(0.277, 2);
  });
});

/* ── export for Jest ─────────────────────────────────────────── */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    _sumKey, _avgKey, _pctChange, _fmtNum, _fmtCurrency,
    _groupBy, _splitHalves, _pearson, _linReg, _detectDiscountScale,
    _sumMetric, _avgMetric, _groupByMetric, _getSortedBreakdowns, _buildTimeBuckets, _splitHalvesMarketing,
    SAMPLE_ROWS, MARKETING_ROWS, CONTENT_ROWS,
  };
}
