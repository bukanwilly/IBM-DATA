const {
  GoogleSheetsConnectorError,
  parseGoogleSheetsUrl,
  buildCsvExportUrl,
  connectPublicGoogleSheet,
} = require("../scripts/googleSheetsConnector");
const {
  state: productionState,
  buildPipeline,
  calculateTransactionMetrics,
  setParsedDataset,
} = require("../script");

const SHEET_URL = "https://docs.google.com/spreadsheets/d/sales_123-ABC/edit#gid=2468";
const CSV_MATRIX = [
  ["Order Date", "Revenue", "Order ID"],
  ["2024-01-02", "100", "A"],
  ["2024-01-03", "", "B"],
];
const VALID_PIPELINE_MATRIX = [
  ["Order Date", "Revenue", "Order ID"],
  ["2024-01-02", "100", "A"],
  ["2024-01-03", "50", "B"],
];

function makePapa(result = { data: CSV_MATRIX, errors: [] }) {
  return { parse: jest.fn(() => result) };
}

function makeFetch(response = { ok: true, status: 200, text: async () => "csv response" }) {
  return jest.fn(async () => response);
}

function makeOptions(overrides = {}) {
  return {
    url: SHEET_URL,
    name: "Q1 Sales",
    papa: makePapa(),
    fetchImpl: makeFetch(),
    now: () => new Date("2026-01-02T03:04:05.000Z"),
    idFactory: () => "source-1",
    ...overrides,
  };
}

describe("Google Sheets URL parser", () => {
  it("extracts spreadsheet ID and gid from the fragment", () => {
    expect(parseGoogleSheetsUrl(SHEET_URL)).toEqual({
      spreadsheetId: "sales_123-ABC",
      gid: "2468",
      originalUrl: SHEET_URL,
    });
  });

  it("extracts gid from query parameters and tolerates relevant extras", () => {
    const url = "https://docs.google.com/spreadsheets/d/id_1/edit?usp=sharing&gid=0#gid=0";
    expect(parseGoogleSheetsUrl(url)).toMatchObject({ spreadsheetId: "id_1", gid: "0", originalUrl: url });
  });

  it.each([
    ["HTTP Google URL", "http://docs.google.com/spreadsheets/d/id_1/edit#gid=0"],
    ["scheme-less Google URL", "docs.google.com/spreadsheets/d/id_1/edit#gid=0"],
    ["account-scoped Google URL", "https://docs.google.com/spreadsheets/u/0/d/id_1/edit#gid=0"],
  ])("normalizes %s to the supported secure sheet URL", (_case, url) => {
    expect(parseGoogleSheetsUrl(url)).toMatchObject({
      spreadsheetId: "id_1",
      gid: "0",
      originalUrl: "https://docs.google.com/spreadsheets/d/id_1/edit#gid=0",
    });
  });

  it("allows a valid URL with no gid so the UI can explain tab selection", () => {
    expect(parseGoogleSheetsUrl("https://docs.google.com/spreadsheets/d/id_1/edit").gid).toBeNull();
  });

  it.each([
    ["unknown domain", "https://docs.google.com.evil.invalid/spreadsheets/d/id/edit#gid=0", "UNSUPPORTED_DOMAIN"],
    ["non-Google HTTPS protocol", "http://sheets.example.com/spreadsheets/d/id/edit#gid=0", "HTTPS_REQUIRED"],
    ["unsupported path", "https://docs.google.com/spreadsheets/d/id/export?format=csv&gid=0", "UNSUPPORTED_URL"],
    ["empty ID", "https://docs.google.com/spreadsheets/d//edit#gid=0", "UNSUPPORTED_URL"],
    ["malformed path encoding", "https://docs.google.com/spreadsheets/d/%ZZ/edit#gid=0", "UNSUPPORTED_URL"],
    ["invalid gid", "https://docs.google.com/spreadsheets/d/id/edit#gid=-1", "INVALID_GID"],
    ["conflicting gids", "https://docs.google.com/spreadsheets/d/id/edit?gid=1#gid=2", "CONFLICTING_GID"],
  ])("rejects %s", (_case, url, code) => {
    expect(() => parseGoogleSheetsUrl(url)).toThrow(expect.objectContaining({ code }));
  });

  it("builds only the fixed Google CSV export endpoint", () => {
    expect(buildCsvExportUrl("id_1", "42")).toBe("https://docs.google.com/spreadsheets/d/id_1/export?format=csv&gid=42");
  });
});

describe("public Google Sheets connector", () => {
  it("fetches a public CSV without credentials and returns validated preview metadata", async () => {
    const options = makeOptions();
    const result = await connectPublicGoogleSheet(options);
    const [requestUrl, requestOptions] = options.fetchImpl.mock.calls[0];

    expect(requestUrl).toBe("https://docs.google.com/spreadsheets/d/sales_123-ABC/export?format=csv&gid=2468");
    expect(requestOptions).toMatchObject({ method: "GET", mode: "cors", credentials: "omit", redirect: "follow" });
    expect(requestOptions.headers).toEqual({ Accept: "text/csv" });
    expect(result.source).toEqual({
      id: "source-1",
      name: "Q1 Sales",
      provider: "google_sheets",
      accessType: "public",
      spreadsheetId: "sales_123-ABC",
      worksheetGid: "2468",
      sourceUrl: SHEET_URL,
      status: "connected",
      worksheetSelection: "explicit_gid",
      lastFetchedAt: "2026-01-02T03:04:05.000Z",
      rowCount: 2,
      columnCount: 3,
    });
    expect(result.previewRows).toHaveLength(2);
    expect(result.rows[1].Revenue).toBe("");
  });

  it("accepts a regular Share link without gid and defaults to the first worksheet", async () => {
    const url = "https://docs.google.com/spreadsheets/d/id_1/edit?usp=drive_link";
    const options = makeOptions({ url });
    const result = await connectPublicGoogleSheet(options);
    expect(options.fetchImpl.mock.calls[0][0]).toBe("https://docs.google.com/spreadsheets/d/id_1/export?format=csv");
    expect(result.source).toMatchObject({ worksheetGid: null, worksheetSelection: "first_sheet_default" });
  });

  it.each([
    [403, "NOT_PUBLIC"],
    [404, "SHEET_NOT_FOUND"],
    [429, "RATE_LIMITED"],
    [500, "HTTP_ERROR"],
  ])("maps HTTP %i to a clear connector error", async (status, code) => {
    await expect(connectPublicGoogleSheet(makeOptions({ fetchImpl: makeFetch({ ok: false, status }) })))
      .rejects.toMatchObject({ code });
  });

  it("handles empty, HTML, and oversized responses", async () => {
    await expect(connectPublicGoogleSheet(makeOptions({ fetchImpl: makeFetch({ ok: true, status: 200, text: async () => "  " }) })))
      .rejects.toMatchObject({ code: "EMPTY_RESPONSE" });
    await expect(connectPublicGoogleSheet(makeOptions({ fetchImpl: makeFetch({ ok: true, status: 200, text: async () => "<!doctype html><html>Sign in</html>" }) })))
      .rejects.toMatchObject({ code: "NOT_PUBLIC" });
    await expect(connectPublicGoogleSheet(makeOptions({ maxBytes: 3 })))
      .rejects.toMatchObject({ code: "DATA_TOO_LARGE" });
  });

  it("rejects malformed CSV, empty or duplicate headers, empty data, and inconsistent rows", async () => {
    await expect(connectPublicGoogleSheet(makeOptions({ papa: makePapa({ data: [], errors: [{ code: "MissingQuotes" }] }) })))
      .rejects.toMatchObject({ code: "INVALID_CSV" });
    await expect(connectPublicGoogleSheet(makeOptions({ papa: makePapa({ data: [["Date", "  "], ["2026-01-01", "1"]], errors: [] }) })))
      .rejects.toMatchObject({ code: "EMPTY_HEADER" });
    await expect(connectPublicGoogleSheet(makeOptions({ papa: makePapa({ data: [["Date", " date "], ["2026-01-01", "1"]], errors: [] }) })))
      .rejects.toMatchObject({ code: "DUPLICATE_HEADERS" });
    await expect(connectPublicGoogleSheet(makeOptions({ papa: makePapa({ data: [["Date", "Revenue"]], errors: [] }) })))
      .rejects.toMatchObject({ code: "EMPTY_DATASET" });
    await expect(connectPublicGoogleSheet(makeOptions({ papa: makePapa({ data: [["Date", "Revenue"], ["2026-01-01"]], errors: [] }) })))
      .rejects.toMatchObject({ code: "INCONSISTENT_ROWS" });
  });

  it("reports network/CORS failure and timeout", async () => {
    await expect(connectPublicGoogleSheet(makeOptions({ fetchImpl: jest.fn().mockRejectedValue(new TypeError("Failed to fetch")) })))
      .rejects.toMatchObject({ code: "NETWORK_OR_CORS" });

    const slowFetch = jest.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      }, { once: true });
    }));
    await expect(connectPublicGoogleSheet(makeOptions({ fetchImpl: slowFetch, timeoutMs: 5 })))
      .rejects.toMatchObject({ code: "TIMEOUT" });
  });
});

describe("Google Sheets handoff to the existing analytics pipeline", () => {
  beforeEach(() => {
    productionState.mapping = {};
    productionState.rawHeaders = [];
    productionState.rawRows = [];
    productionState.rawData = [];
    productionState.universalTable = null;
    productionState.universalValidation = { valid: false, errors: [], warnings: [] };
    productionState.filtered = [];
    productionState.dqReport = {};
    productionState.activeDataSource = null;
  });

  it("loads validated rows into the shared mapping and production pipeline state", async () => {
    const connected = await connectPublicGoogleSheet(makeOptions({ papa: makePapa({ data: VALID_PIPELINE_MATRIX, errors: [] }) }));
    setParsedDataset({
      headers: connected.headers,
      rows: connected.rows,
      fileName: connected.source.name,
      fileSize: connected.responseBytes,
      sheets: [`gid:${connected.source.worksheetGid}`],
      activeSheet: `gid:${connected.source.worksheetGid}`,
      source: connected.source,
    });
    productionState.mapping = { revenue: "Revenue", order_id: "Order ID" };
    buildPipeline();

    expect(productionState.activeDataSource).toMatchObject({ provider: "google_sheets", accessType: "public" });
    expect(productionState.rawHeaders).toEqual(["Order Date", "Revenue", "Order ID"]);
    expect(productionState.rawData).toHaveLength(2);
    expect(calculateTransactionMetrics(productionState.rawData, "order_id")).toEqual({ transactions: 2, aov: 75 });
  });
});
