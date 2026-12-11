const {
  createUniversalTableModel,
} = require("../scripts/universalTableModel");
const {
  createAnalysisSetup,
  detectDomain,
  suggestProfile,
} = require("../scripts/analysisSetup");
const { state, setParsedDataset } = require("../script");

function model(headers, row) {
  return createUniversalTableModel({ headers, rows: [row] }).model;
}

describe("Phase 2 analysis setup", () => {
  it.each([
    ["Sales", ["Order Date", "Product", "Revenue", "Transactions", "Region"], { "Order Date": "2026-01-01", Product: "Pen", Revenue: 50, Transactions: 1, Region: "North" }, "sales"],
    ["Marketing", ["Date", "Campaign", "Impressions", "Clicks", "Ad Spend", "Conversions"], { Date: "2026-01-01", Campaign: "Launch", Impressions: 1000, Clicks: 50, "Ad Spend": 25, Conversions: 5 }, "marketing"],
    ["Content", ["Published At", "Title", "Platform", "Views", "Likes", "Comments"], { "Published At": "2026-01-01", Title: "Guide", Platform: "Web", Views: 500, Likes: 30, Comments: 4 }, "content"],
  ])("detects %s and proposes compatible fields", (_label, headers, row, expectedDomain) => {
    const dataset = model(headers, row);
    const detected = detectDomain(dataset);
    const profile = suggestProfile(dataset);
    expect(detected.domain).toBe(expectedDomain);
    expect(profile.domain).toBe(expectedDomain);
    expect(profile.suggestedMetric).toBeTruthy();
    expect(profile.suggestedDate).toBeTruthy();
    expect(profile.suggestedDimension).toBeTruthy();
    expect(createAnalysisSetup(dataset).valid).toBe(true);
  });

  it("does not guess a business domain for an unfamiliar schema", () => {
    const dataset = model(["Code", "Score", "Note"], { Code: "x-1", Score: 0.75, Note: "sample" });
    const detected = detectDomain(dataset);
    expect(detected.domain).toBe("general");
    expect(detected.confidence).toBe("low");
    expect(createAnalysisSetup(dataset).errors.map(error => error.code)).toContain("NO_DOMAIN_MATCH");
  });

  it("lets Guided mode select a supported domain and available columns", () => {
    const dataset = model(["Date", "Campaign", "Clicks", "Spend", "Channel"], { Date: "2026-01-01", Campaign: "Launch", Clicks: 12, Spend: 5, Channel: "Search" });
    const setup = createAnalysisSetup(dataset, { mode: "guided", domain: "marketing", metricColumn: "Clicks", dateColumn: "Date", breakdownColumn: "Channel" });
    expect(setup).toMatchObject({ mode: "guided", domain: "marketing", metricColumn: "Clicks", dateColumn: "Date", breakdownColumn: "Channel", valid: true });
  });

  it("rejects missing, nonnumeric, or unavailable guided measures", () => {
    const dataset = model(["Date", "Campaign", "Clicks"], { Date: "2026-01-01", Campaign: "Launch", Clicks: 12 });
    expect(createAnalysisSetup(dataset, { mode: "guided", domain: "marketing" }).errors[0].code).toBe("MISSING_METRIC");
    expect(createAnalysisSetup(dataset, { mode: "guided", domain: "marketing", metricColumn: "Campaign" }).errors[0].code).toBe("INVALID_METRIC");
    expect(createAnalysisSetup(dataset, { mode: "guided", domain: "marketing", metricColumn: "Unknown" }).errors[0].code).toBe("INVALID_METRIC");
  });

  it("keeps zero and negative numeric values as available measures without coercing the source", () => {
    const input = { Date: "2026-01-01", Revenue: 0, Transactions: -1 };
    const dataset = model(Object.keys(input), input);
    expect(createAnalysisSetup(dataset).metricColumn).toBe("Revenue");
    expect(dataset.rows[0].values).toEqual(["2026-01-01", 0, -1]);
  });

  it("binds a saved setup to the dataset it was created for", () => {
    const dataset = model(["Date", "Revenue"], { Date: "2026-01-01", Revenue: 10 });
    expect(createAnalysisSetup(dataset).datasetId).toBe(dataset.datasetId);
  });

  it("does not save a profile when the dataset has no numeric measure", () => {
    const dataset = model(["Date", "Revenue"], { Date: "2026-01-01", Revenue: "unknown" });
    expect(createAnalysisSetup(dataset).errors.map(error => error.code)).toContain("NO_NUMERIC_MEASURE");
  });

  it("clears a previous dataset's saved analysis choices on import", () => {
    state.analysisMode = "guided";
    state.analysisSetup = { domain: "marketing", metricColumn: "Spend" };
    state.analysisDraft = { domain: "marketing", metricColumn: "Spend", dateColumn: "Date", breakdownColumn: "Channel", initialized: true };
    setParsedDataset({ headers: ["Date", "Revenue"], rows: [{ Date: "2026-01-01", Revenue: 10 }], fileName: "sales.csv" });
    expect(state.analysisMode).toBe("automatic");
    expect(state.analysisSetup).toBeNull();
    expect(state.analysisDraft.initialized).toBe(false);
  });
});
