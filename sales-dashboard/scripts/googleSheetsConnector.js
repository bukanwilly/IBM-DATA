(function attachGoogleSheetsConnector(root, factory) {
  const connector = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = connector;
  if (root) root.SalesPulseGoogleSheets = connector;
})(typeof window !== "undefined" ? window : globalThis, function createGoogleSheetsConnector() {
  "use strict";

  const MAX_CSV_BYTES = 50 * 1024 * 1024;
  const DEFAULT_TIMEOUT_MS = 15000;
  let sourceSequence = 0;

  class GoogleSheetsConnectorError extends Error {
    constructor(code, message) {
      super(message);
      this.name = "GoogleSheetsConnectorError";
      this.code = code;
    }
  }

  function connectorError(code, message) {
    return new GoogleSheetsConnectorError(code, message);
  }

  function readGidValues(params) {
    const values = params.getAll("gid");
    if (values.length > 1) throw connectorError("INVALID_GID", "The URL contains more than one worksheet gid.");
    if (!values.length) return null;
    if (!/^\d+$/.test(values[0]) || !Number.isSafeInteger(Number(values[0]))) {
      throw connectorError("INVALID_GID", "The worksheet gid must be a non-negative integer.");
    }
    return values[0];
  }

  function parseGoogleSheetsUrl(input) {
    if (typeof input !== "string" || !input.trim()) {
      throw connectorError("INVALID_URL", "Enter a Google Sheets URL.");
    }

    const trimmedInput = input.trim();
    // Google commonly redirects both unsigned HTTP links and account-scoped
    // /spreadsheets/u/0/ links to the canonical HTTPS spreadsheet URL. Normalize
    // only Google's exact host; never use the pasted URL as the fetch endpoint.
    const normalizedInput = trimmedInput
      .replace(/^http:\/\/docs\.google\.com(?=\/)/i, "https://docs.google.com")
      .replace(/^docs\.google\.com(?=\/)/i, "https://docs.google.com")
      .replace(/^(https:\/\/docs\.google\.com\/spreadsheets)\/u\/\d+(?=\/d\/)/i, "$1");

    let parsed;
    try {
      parsed = new URL(normalizedInput);
    } catch (_) {
      throw connectorError("INVALID_URL", "The Google Sheets URL is malformed.");
    }

    if (parsed.protocol !== "https:") throw connectorError("HTTPS_REQUIRED", "Google Sheets links must use HTTPS. Copy the link from Google Sheets, or change http://docs.google.com to https://docs.google.com.");
    if (parsed.hostname !== "docs.google.com" || parsed.port || parsed.username || parsed.password) {
      throw connectorError("UNSUPPORTED_DOMAIN", "This is not a Google Sheets URL. Copy the spreadsheet link from docs.google.com (not a Drive folder or local server URL).");
    }

    const match = parsed.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)\/edit\/?$/);
    if (!match || !match[1]) {
      throw connectorError("UNSUPPORTED_URL", "Use a Google Sheets edit URL in the format /spreadsheets/d/ID/edit.");
    }

    const queryGid = readGidValues(parsed.searchParams);
    const fragment = parsed.hash ? new URLSearchParams(parsed.hash.slice(1)) : new URLSearchParams();
    const fragmentGid = readGidValues(fragment);
    if (queryGid !== null && fragmentGid !== null && queryGid !== fragmentGid) {
      throw connectorError("CONFLICTING_GID", "The URL contains conflicting worksheet gids.");
    }

    return {
      spreadsheetId: match[1],
      gid: queryGid ?? fragmentGid,
      originalUrl: normalizedInput,
    };
  }

  function buildCsvExportUrl(spreadsheetId, gid) {
    const url = new URL(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/export`);
    url.searchParams.set("format", "csv");
    if (gid !== null && gid !== undefined && gid !== "") url.searchParams.set("gid", String(gid));
    return url.toString();
  }

  function parseCsv(csvText, papa) {
    if (!papa || typeof papa.parse !== "function") {
      throw connectorError("PARSER_UNAVAILABLE", "CSV parser is unavailable. Reload the page and try again.");
    }

    let parsed;
    try {
      parsed = papa.parse(csvText, { header: false, skipEmptyLines: false, dynamicTyping: false });
    } catch (_) {
      throw connectorError("INVALID_CSV", "Google returned CSV that could not be parsed.");
    }

    if (!parsed || !Array.isArray(parsed.data) || (parsed.errors || []).length) {
      throw connectorError("INVALID_CSV", "Google returned malformed CSV. Check the spreadsheet values and quotation marks.");
    }

    const matrix = parsed.data;
    if (!matrix.length || !Array.isArray(matrix[0])) {
      throw connectorError("EMPTY_DATASET", "The selected worksheet has no header row or data.");
    }

    const headers = matrix[0].map(value => String(value ?? "").trim());
    if (!headers.length || headers.some(header => !header)) {
      throw connectorError("EMPTY_HEADER", "Every column needs a non-empty header in the first row.");
    }

    const normalizedHeaders = headers.map(header => header.toLocaleLowerCase());
    if (new Set(normalizedHeaders).size !== headers.length) {
      throw connectorError("DUPLICATE_HEADERS", "Column headers must be unique after trimming spaces and ignoring letter case.");
    }

    const rows = [];
    for (let index = 1; index < matrix.length; index++) {
      const values = matrix[index];
      if (!Array.isArray(values)) {
        throw connectorError("INCONSISTENT_ROWS", `CSV row ${index + 1} could not be read.`);
      }
      if (values.every(value => String(value ?? "").trim() === "")) continue;
      if (values.length !== headers.length) {
        throw connectorError("INCONSISTENT_ROWS", `CSV row ${index + 1} has ${values.length} cells; expected ${headers.length}.`);
      }

      const row = {};
      headers.forEach((header, columnIndex) => {
        row[header] = values[columnIndex] === undefined || values[columnIndex] === null
          ? ""
          : String(values[columnIndex]);
      });
      rows.push(row);
    }

    if (!rows.length) throw connectorError("EMPTY_DATASET", "The selected worksheet has headers but no data rows.");
    return { headers, rows };
  }

  function byteLength(text) {
    return typeof TextEncoder !== "undefined" ? new TextEncoder().encode(text).byteLength : text.length;
  }

  function createSourceId() {
    sourceSequence += 1;
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return `google-sheets-${Date.now()}-${sourceSequence}`;
  }

  async function connectPublicGoogleSheet(options = {}) {
    const { url, name, papa } = options;
    const parsedUrl = parseGoogleSheetsUrl(url);
    const sourceName = typeof name === "string" ? name.trim() : "";
    if (!sourceName) throw connectorError("NAME_REQUIRED", "Enter a name for this data source.");

    const fetchImpl = options.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    if (!fetchImpl) throw connectorError("FETCH_UNAVAILABLE", "This browser does not support fetching public spreadsheets.");
    if (typeof AbortController === "undefined") throw connectorError("ABORT_UNAVAILABLE", "This browser does not support request timeouts. Update your browser and try again.");

    const maxBytes = Number.isFinite(options.maxBytes) ? options.maxBytes : MAX_CSV_BYTES;
    const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
    const controller = new AbortController();
    let didTimeout = false;
    const timeout = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);

    let response;
    try {
      response = await fetchImpl(buildCsvExportUrl(parsedUrl.spreadsheetId, parsedUrl.gid), {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        redirect: "follow",
        headers: { Accept: "text/csv" },
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      if (didTimeout || (error && error.name === "AbortError")) {
        throw connectorError("TIMEOUT", "The Google Sheets request timed out. Check your connection and try again.");
      }
      throw connectorError("NETWORK_OR_CORS", "Could not read this sheet. Confirm it is publicly viewable and that the browser allows Google Sheets access (CORS).");
    }

    if (!response || !response.ok) {
      clearTimeout(timeout);
      const status = response && Number.isFinite(response.status) ? response.status : 0;
      if (status === 401 || status === 403) {
        throw connectorError("NOT_PUBLIC", "Google denied access. Set the spreadsheet to Anyone with the link: Viewer, then reconnect.");
      }
      if (status === 404) throw connectorError("SHEET_NOT_FOUND", "Spreadsheet or worksheet was not found. Check the URL and worksheet tab.");
      if (status === 429) throw connectorError("RATE_LIMITED", "Google temporarily limited requests. Wait a moment, then try again.");
      throw connectorError("HTTP_ERROR", `Google Sheets returned HTTP ${status || "unknown"}.`);
    }

    let csvText;
    try {
      csvText = await response.text();
      clearTimeout(timeout);
    } catch (error) {
      clearTimeout(timeout);
      if (didTimeout || (error && error.name === "AbortError")) {
        throw connectorError("TIMEOUT", "The Google Sheets request timed out. Check your connection and try again.");
      }
      throw connectorError("NETWORK_OR_CORS", "The response could not be read. Check public sharing and browser CORS access.");
    }
    if (typeof csvText !== "string" || !csvText.trim()) {
      throw connectorError("EMPTY_RESPONSE", "Google returned an empty response for this worksheet.");
    }
    if (byteLength(csvText) > maxBytes) {
      throw connectorError("DATA_TOO_LARGE", `This worksheet exceeds the ${Math.floor(maxBytes / (1024 * 1024))} MB preview limit.`);
    }

    const normalizedCsv = csvText.replace(/^\uFEFF/, "");
    if (/^\s*</.test(normalizedCsv)) {
      throw connectorError("NOT_PUBLIC", "Google returned a web page instead of CSV. Make sure the spreadsheet is publicly viewable and the URL includes the selected tab's gid.");
    }

    const { headers, rows } = parseCsv(normalizedCsv, papa || (typeof Papa !== "undefined" ? Papa : null));
    const lastFetchedAt = (options.now ? options.now() : new Date()).toISOString();
    const source = {
      id: options.idFactory ? options.idFactory() : createSourceId(),
      name: sourceName,
      provider: "google_sheets",
      accessType: "public",
      spreadsheetId: parsedUrl.spreadsheetId,
      worksheetGid: parsedUrl.gid,
      worksheetSelection: parsedUrl.gid === null ? "first_sheet_default" : "explicit_gid",
      sourceUrl: parsedUrl.originalUrl,
      status: "connected",
      lastFetchedAt,
      rowCount: rows.length,
      columnCount: headers.length,
    };

    return {
      source,
      headers,
      rows,
      previewRows: rows.slice(0, 10),
      responseBytes: byteLength(csvText),
    };
  }

  return {
    MAX_CSV_BYTES,
    GoogleSheetsConnectorError,
    parseGoogleSheetsUrl,
    buildCsvExportUrl,
    parseCsv,
    connectPublicGoogleSheet,
  };
});
