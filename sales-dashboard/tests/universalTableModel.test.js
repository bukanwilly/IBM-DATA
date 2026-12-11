const {
  createUniversalTableModel,
  validateTableStructure,
  inferDataType,
  classifyCell,
  toSalesAnalyticsRows,
} = require("../scripts/universalTableModel");
const {
  state,
  setParsedDataset,
  buildPipeline,
  calculateTransactionMetrics,
} = require("../script");

const domainDatasets = [
  ["sales", "csv", ["Date", "Product", "Region", "Revenue", "Transactions", "Quantity"], [{ Date: "2026-01-01", Product: "Pen", Region: "East", Revenue: 10, Transactions: 1, Quantity: 2 }]],
  ["marketing", "csv", ["Date", "Campaign", "Impressions", "Clicks", "Spend", "Conversions"], [{ Date: "2026-01-01", Campaign: "Launch", Impressions: 1000, Clicks: 40, Spend: 25.5, Conversions: 3 }]],
  ["content", "excel", ["Content ID", "Platform", "Content Type", "Views", "Likes", "Comments", "Shares"], [{ "Content ID": "c-1", Platform: "Web", "Content Type": "Article", Views: 100, Likes: 8, Comments: 2, Shares: 1 }]],
  ["finance", "csv", ["Date", "Department", "Income", "Expense", "Cash Flow", "Budget"], [{ Date: "2026-01-01", Department: "Ops", Income: 100, Expense: -40, "Cash Flow": 60, Budget: 75 }]],
  ["operations", "google_sheets", ["Date", "Department", "Activity", "Processing Time", "Status", "Completion"], [{ Date: "2026-01-01", Department: "Ops", Activity: "Review", "Processing Time": 4, Status: "Done", Completion: true }]],
  ["unknown columns", "provider_x", ["Mystery", "Free text", "Score"], [{ Mystery: "x", "Free text": "preserved", Score: 7 }]],
];

describe("Universal Table Model contract", () => {
  it.each(domainDatasets)("represents %s data without sales-specific requirements", (_name, sourceType, headers, rows) => {
    const result = createUniversalTableModel({ headers, rows, sourceType, datasetId: "test-id", importedAt: "2026-01-01T00:00:00.000Z" });
    expect(result.validation.valid).toBe(true);
    expect(result.model).toMatchObject({ sourceType, datasetId: "test-id", rowCount: 1, columnCount: headers.length });
    expect(result.model.schema.map(column => column.originalName)).toEqual(headers);
    expect(result.model.rows[0].values).toEqual(headers.map(header => rows[0][header]));
  });

  it("keeps physical types separate from unset semantic types", () => {
    expect(inferDataType([1, 2, 3])).toBe("integer");
    expect(inferDataType([1.25, 2])).toBe("decimal");
    expect(inferDataType(["2026-01-01", "2026-01-02"])).toBe("date");
    expect(inferDataType([true, false])).toBe("boolean");
    expect(inferDataType([null, ""])).toBe("unknown");
    const { model } = createUniversalTableModel({ headers: ["Revenue", "CTR", "Customer ID"], rows: [{ Revenue: 12, CTR: 0.2, "Customer ID": "001" }] });
    expect(model.schema.map(column => column.dataType)).toEqual(["integer", "decimal", "string"]);
    expect(model.schema.map(column => column.semanticType)).toEqual([null, null, null]);
  });

  it("distinguishes missing, null, empty, invalid, zero, negative, and valid cells", () => {
    expect(classifyCell(undefined, "integer", false)).toBe("missing");
    expect(classifyCell(null, "integer")).toBe("null");
    expect(classifyCell("  ", "integer")).toBe("empty_string");
    expect(classifyCell("not a number", "integer")).toBe("invalid");
    expect(classifyCell(0, "integer")).toBe("zero");
    expect(classifyCell(-2, "integer")).toBe("negative");
    expect(classifyCell(2, "integer")).toBe("valid");
  });

  it("preserves original names and raw values while recording normalized schema names", () => {
    const input = [{ "Campaign Name": "  Spring Launch  ", Spend: "0", "Custom Field!": "=SUM(A1:A2)" }];
    const { model } = createUniversalTableModel({ headers: ["Campaign Name", "Spend", "Custom Field!"], rows: input });
    expect(model.schema.map(column => column.normalizedName)).toEqual(["campaign_name", "spend", "custom_field"]);
    expect(model.schema.map(column => column.originalName)).toEqual(["Campaign Name", "Spend", "Custom Field!"]);
    expect(model.rows[0].values).toEqual(["  Spring Launch  ", "0", "=SUM(A1:A2)"]);
    expect(input[0]["Campaign Name"]).toBe("  Spring Launch  ");
    expect(Object.isFrozen(model)).toBe(true);
    expect(Object.isFrozen(model.rows[0].values)).toBe(true);
  });

  it("marks cells without coercing original values", () => {
    const { model } = createUniversalTableModel({
      headers: ["Amount", "Comment", "Date"],
      rows: [
        { Amount: 1, Comment: null, Date: "2026-01-01" },
        { Amount: 0, Comment: "", Date: "bad-date" },
        { Amount: -2, Date: "2026-01-03" },
        { Amount: "oops", Comment: "ok", Date: "2026-01-04" },
      ],
      schema: [{ dataType: "integer" }, { dataType: "string" }, { dataType: "date" }],
    });
    expect(model.rows[0].cellStates).toEqual(["valid", "null", "valid"]);
    expect(model.rows[1].cellStates).toEqual(["zero", "empty_string", "invalid"]);
    expect(model.rows[2].cellStates).toEqual(["negative", "missing", "valid"]);
    expect(model.rows[3].cellStates).toEqual(["invalid", "valid", "valid"]);
    expect(model.rows[0].values[0]).toBe(1);
  });

  it("reports empty, duplicate, and inconsistent structure as errors and blank rows as warnings", () => {
    expect(validateTableStructure([], [{ a: 1 }]).errors[0].code).toBe("MISSING_HEADERS");
    expect(validateTableStructure(["A"], []).errors[0].code).toBe("EMPTY_DATASET");
    expect(validateTableStructure(["A", "a"], [{ A: 1, a: 2 }]).errors[0].code).toBe("DUPLICATE_HEADERS");
    expect(validateTableStructure(["A", "B"], [[1]]).errors[0].code).toBe("INCONSISTENT_ROW_WIDTH");
    expect(validateTableStructure(["A"], [{ A: 1, Extra: 2 }]).errors[0].code).toBe("INCONSISTENT_ROW_WIDTH");
    const blank = validateTableStructure(["A"], [{ A: "" }]);
    expect(blank.valid).toBe(true);
    expect(blank.warnings[0].code).toBe("BLANK_ROW");
  });

  it("adapts universal rows back to the original column names for Sales Analytics", () => {
    const { model } = createUniversalTableModel({ headers: ["Revenue", "Order ID", "Unused"], rows: [{ Revenue: "12", "Order ID": "o-1", Unused: "keep" }] });
    expect(toSalesAnalyticsRows(model)).toEqual([{ Revenue: "12", "Order ID": "o-1", Unused: "keep" }]);
  });
});

describe("shared ingestion model and Sales compatibility adapter", () => {
  beforeEach(() => {
    state.rawHeaders = [];
    state.rawRows = [];
    state.universalTable = null;
    state.universalValidation = { valid: false, errors: [], warnings: [] };
    state.mapping = {};
    state.rawData = [];
    state.filtered = [];
    state.dqReport = {};
  });

  it.each([
    ["csv", "monthly.csv", null],
    ["excel", "workbook.xlsx", null],
    ["google_sheets", "Public Sheet", { provider: "google_sheets", accessType: "public" }],
  ])("routes %s through the universal model and retains the Sales analytics adapter", (sourceType, fileName, source) => {
    const rows = [
      { Date: "2026-01-01", Revenue: "100", "Order ID": "o-1", Notes: "original" },
      { Date: "2026-01-02", Revenue: "50", "Order ID": "o-2", Notes: "kept" },
    ];
    setParsedDataset({ headers: Object.keys(rows[0]), rows, fileName, source, sourceType });
    expect(state.universalTable.sourceType).toBe(sourceType);
    expect(state.universalTable.sourceMetadata).toEqual(source);
    expect(state.rawRows).toBe(rows);
    expect(state.universalTable.rows[0].values).toEqual(Object.values(rows[0]));

    state.mapping = { date: "Date", revenue: "Revenue", order_id: "Order ID" };
    buildPipeline();
    expect(state.rawData).toHaveLength(2);
    expect(state.rawData.reduce((sum, row) => sum + row._rev, 0)).toBe(150);
    expect(calculateTransactionMetrics(state.filtered, "order_id")).toEqual({ transactions: 2, aov: 75 });
    expect(state.rawRows[0].Notes).toBe("original");
  });

  it("accepts a Marketing table without Revenue while marking Sales analytics unavailable", () => {
    setParsedDataset({
      headers: ["Date", "Campaign", "Clicks", "Spend"],
      rows: [{ Date: "2026-01-01", Campaign: "Launch", Clicks: 12, Spend: 5 }],
      fileName: "marketing.csv",
    });
    expect(state.universalValidation.valid).toBe(true);
    expect(state.universalTable.schema.map(column => column.originalName)).toEqual(["Date", "Campaign", "Clicks", "Spend"]);
    buildPipeline();
    expect(state.universalTable.rowCount).toBe(1);
    expect(state.rawData).toEqual([]);
    expect(state.dqReport.status).toBe("unavailable");
  });

  it("does not let invalid universal structure enter the Sales pipeline", () => {
    setParsedDataset({ headers: ["Revenue", " revenue "], rows: [{ Revenue: 1, " revenue ": 2 }], fileName: "bad.csv" });
    state.mapping = { revenue: "Revenue" };
    expect(state.universalTable).toBeNull();
    expect(state.universalValidation.errors[0].code).toBe("DUPLICATE_HEADERS");
    buildPipeline();
    expect(state.rawData).toEqual([]);
    expect(state.dqReport.status).toBe("fail");
  });

  it("continues past invalid Sales rows through the universal-to-Sales adapter", () => {
    setParsedDataset({
      headers: ["Date", "Revenue"],
      rows: [
        { Date: "not-a-date", Revenue: "10" },
        { Date: "2026-01-02", Revenue: "20" },
      ],
      fileName: "sales.csv",
    });
    state.mapping = { date: "Date", revenue: "Revenue" };
    buildPipeline();
    expect(state.rawData).toHaveLength(1);
    expect(state.rawData[0]._rev).toBe(20);
    expect(state.dqReport.invalidRows).toBe(1);
  });
});
