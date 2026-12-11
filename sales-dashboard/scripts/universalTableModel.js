(function attachUniversalTableModel(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.SalesPulseUniversalTableModel = api;
})(typeof window !== "undefined" ? window : globalThis, function createUniversalTableModelApi() {
  "use strict";

  const DATA_TYPES = new Set(["string", "integer", "decimal", "date", "boolean", "unknown"]);
  let sequence = 0;

  function normalizeColumnName(name) {
    return String(name ?? "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function isMissingValue(value) {
    return value === undefined || value === null || (typeof value === "string" && value.trim() === "");
  }

  function isDateValue(value) {
    if (value instanceof Date) return Number.isFinite(value.getTime());
    if (typeof value !== "string") return false;
    const text = value.trim();
    if (!text || !/(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})(?:[T\s].*)?$/.test(text)) return false;
    return Number.isFinite(new Date(text).getTime());
  }

  function numericValue(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value !== "string") return null;
    const text = value.trim();
    // Preserve identifiers such as "0012" as strings; numeric coercion would lose
    // their original representation even though the characters are digits.
    if (/^[+-]?0\d+(?:\.\d*)?$/.test(text)) return null;
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }

  function inferDataType(values) {
    const present = values.filter(value => !isMissingValue(value));
    if (!present.length) return "unknown";
    if (present.every(value => typeof value === "boolean" || (typeof value === "string" && /^(true|false)$/i.test(value.trim())))) return "boolean";
    if (present.every(isDateValue)) return "date";

    const numeric = present.map(numericValue);
    const numericCount = numeric.filter(value => value !== null).length;
    if (numericCount === present.length) {
      return numeric.every(value => Number.isInteger(value)) ? "integer" : "decimal";
    }
    // Infer a numeric physical type only when the column is predominantly numeric;
    // outlying text values then remain visible as invalid cells instead of coercion.
    if (numericCount >= 2 && numericCount / present.length >= 0.6) {
      return numeric.filter(value => value !== null).every(value => Number.isInteger(value)) ? "integer" : "decimal";
    }
    if (present.every(value => typeof value === "string")) return "string";
    return "unknown";
  }

  function classifyCell(value, dataType, exists = true) {
    if (!exists || value === undefined) return "missing";
    if (value === null) return "null";
    if (typeof value === "string" && value.trim() === "") return "empty_string";
    if (dataType === "integer" || dataType === "decimal") {
      const number = numericValue(value);
      if (number === null || (dataType === "integer" && !Number.isInteger(number))) return "invalid";
      if (number === 0) return "zero";
      if (number < 0) return "negative";
      return "valid";
    }
    if (dataType === "date" && !isDateValue(value)) return "invalid";
    if (dataType === "boolean" && !(typeof value === "boolean" || (typeof value === "string" && /^(true|false)$/i.test(value.trim())))) return "invalid";
    return "valid";
  }

  function validateTableStructure(headers, rows) {
    const errors = [];
    const warnings = [];
    if (!Array.isArray(headers) || headers.length === 0) {
      errors.push({ code: "MISSING_HEADERS", message: "The dataset must contain at least one column header." });
      return { valid: false, errors, warnings };
    }
    const names = headers.map(header => String(header ?? "").trim());
    if (names.some(name => !name)) errors.push({ code: "EMPTY_HEADER", message: "Column headers cannot be empty." });
    const normalizedNames = names.map(name => name.toLocaleLowerCase());
    if (new Set(normalizedNames).size !== normalizedNames.length) errors.push({ code: "DUPLICATE_HEADERS", message: "Column headers must be unique, ignoring case and surrounding spaces." });
    if (!Array.isArray(rows) || rows.length === 0) errors.push({ code: "EMPTY_DATASET", message: "The dataset must contain at least one data row." });
    if (Array.isArray(rows)) {
      rows.forEach((row, index) => {
        if (!Array.isArray(row) && (!row || typeof row !== "object")) {
          errors.push({ code: "INVALID_ROW", rowIndex: index, message: `Row ${index + 1} is not a table row.` });
          return;
        }
        if (Array.isArray(row) && row.length !== headers.length) {
          errors.push({ code: "INCONSISTENT_ROW_WIDTH", rowIndex: index, message: `Row ${index + 1} has ${row.length} values; expected ${headers.length}.` });
        }
        if (!Array.isArray(row)) {
          const extraColumns = Object.keys(row).filter(key => !headers.includes(key));
          if (extraColumns.length) errors.push({ code: "INCONSISTENT_ROW_WIDTH", rowIndex: index, message: `Row ${index + 1} contains values for columns absent from the header.` });
        }
        const values = Array.isArray(row) ? row : headers.map(header => Object.prototype.hasOwnProperty.call(row, header) ? row[header] : undefined);
        if (values.every(isMissingValue)) warnings.push({ code: "BLANK_ROW", rowIndex: index, message: `Row ${index + 1} is blank.` });
      });
    }
    return { valid: errors.length === 0, errors, warnings };
  }

  function createUniversalTableModel(options = {}) {
    const headers = Array.isArray(options.headers) ? options.headers.slice() : [];
    const rows = Array.isArray(options.rows) ? options.rows : [];
    const validation = validateTableStructure(headers, rows);
    if (!validation.valid) return { model: null, validation };

    const sourceRows = rows.map(row => Array.isArray(row)
      ? row.slice()
      : headers.map(header => Object.prototype.hasOwnProperty.call(row, header) ? row[header] : undefined));
    const schema = headers.map((header, sourceIndex) => {
      const columnValues = sourceRows.map(row => row[sourceIndex]);
      const dataType = options.schema?.[sourceIndex]?.dataType || inferDataType(columnValues);
      return Object.freeze({
        columnId: `column-${sourceIndex + 1}`,
        originalName: String(header),
        normalizedName: normalizeColumnName(header),
        dataType: DATA_TYPES.has(dataType) ? dataType : "unknown",
        semanticType: options.schema?.[sourceIndex]?.semanticType || null,
        nullable: columnValues.some(value => isMissingValue(value)),
        sourceIndex,
      });
    });
    const modelRows = sourceRows.map((values, rowIndex) => Object.freeze({
      rowIndex,
      values: Object.freeze(values),
      cellStates: Object.freeze(values.map((value, columnIndex) => classifyCell(value, schema[columnIndex].dataType, value !== undefined))),
    }));
    sequence += 1;
    const importedAt = options.importedAt || new Date().toISOString();
    const sourceType = options.sourceType || "unknown";
    const sourceMetadata = options.sourceMetadata ? Object.freeze({ ...options.sourceMetadata }) : null;
    const model = Object.freeze({
      datasetId: options.datasetId || `dataset-${Date.now()}-${sequence}`,
      datasetName: options.datasetName || options.originalFileName || "Untitled dataset",
      sourceType,
      importedAt,
      rowCount: modelRows.length,
      columnCount: schema.length,
      originalFileName: options.originalFileName || null,
      sourceMetadata,
      grain: options.grain || null,
      schema: Object.freeze(schema),
      rows: Object.freeze(modelRows),
    });
    return { model, validation };
  }

  function toSalesAnalyticsRow(model, rowIndex) {
    if (!model || !Array.isArray(model.schema) || !Array.isArray(model.rows) || !model.rows[rowIndex]) return null;
    const row = model.rows[rowIndex];
    const adapted = {};
    model.schema.forEach(column => { adapted[column.originalName] = row.values[column.sourceIndex]; });
    return adapted;
  }

  function toSalesAnalyticsRows(model) {
    if (!model || !Array.isArray(model.rows)) return [];
    return model.rows.map((_row, rowIndex) => toSalesAnalyticsRow(model, rowIndex));
  }

  return {
    DATA_TYPES: Object.freeze([...DATA_TYPES]),
    normalizeColumnName,
    inferDataType,
    classifyCell,
    validateTableStructure,
    createUniversalTableModel,
    toSalesAnalyticsRow,
    toSalesAnalyticsRows,
  };
});
