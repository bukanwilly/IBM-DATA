# SalesPulse BI

**Interactive, client-side Business Intelligence Sales Dashboard**  
Upload CSV / Excel → Auto-detect columns → KPIs, Charts, Insights, Forecasts, Advanced Analytics — entirely in the browser.

[![Deploy to GitHub Pages](https://github.com/your-org/sales-dashboard/actions/workflows/pages.yml/badge.svg)](https://github.com/your-org/sales-dashboard/actions/workflows/pages.yml)
[![Sheets Sync](https://github.com/your-org/sales-dashboard/actions/workflows/refresh-sheets.yml/badge.svg)](https://github.com/your-org/sales-dashboard/actions/workflows/refresh-sheets.yml)

> **No SalesPulse backend. Uploaded files stay in your browser; public Google Sheets are fetched directly from Google. No API keys are used by the browser connector.**

## Universal Table Model

Every accepted CSV, Excel worksheet, or public Google Sheet is represented by the same source-neutral table model before Sales-specific processing. The model stores dataset metadata (`datasetId`, name, source type, import time, dimensions, original filename, source metadata, and a reserved grain field), a schema, and immutable row snapshots indexed by source column.

Schema columns keep their original name and source index, a normalized lookup name, a physical data type (`string`, `integer`, `decimal`, `date`, `boolean`, or `unknown`), an optional semantic type, and nullability. Semantic type is not guessed from numbers; for example, the system does not assume that a decimal is currency or a percentage. Raw cell values remain unchanged, while parallel cell states distinguish missing, null, empty string, invalid, zero, negative, and valid values.

Structural checks cover empty datasets, missing/empty/duplicate headers, invalid rows, inconsistent array row widths, and blank-row warnings. No business column such as Revenue is required by the universal model. The existing Sales dashboard still requires a mapped Revenue column; when absent, its Sales KPIs are unavailable while the universal dataset remains accepted. The Sales adapter maps universal rows back to their original column names and passes them into the existing KPI pipeline.

The current implementation holds one active table per import. Grain detection, joins, profiling, and non-Sales dashboards are future work; row count is not treated as transaction count.

## Phase 2 — Analysis Setup

The mapping step offers **Automatic** and **Guided** setup for Sales, Marketing, and Content datasets. Automatic mode recommends a domain, numeric measure, date field, breakdown, and candidate KPIs from the universal schema. Guided mode lets the user choose the domain and available fields. The app reports low-confidence or unavailable choices instead of inventing fields or values.

Saving a setup stores only its selections in the active browser session and binds them to the current dataset ID. It does not upload data or create a domain dashboard. Sales continues through the existing Sales pipeline and Revenue mapping. Marketing and Content setup is retained for the Dynamic Analytics Engine in Phase 3; their dashboards are not implemented yet.

---

## ✨ Feature Matrix

| Layer | Feature |
|-------|---------|
| **Upload** | Drag-drop or browse · CSV (PapaParse) · Excel .xlsx/.xls (SheetJS) · 50 MB limit |
| **Schema** | Auto-detects 16 column roles (EN + ID synonyms) · User-correctable mapping UI |
| **Phase 2 — Analysis Setup** | Guided and Automatic domain and field setup for Sales, Marketing, and Content |
| **Validation** | Outlier flagging (±3σ revenue) · Duplicate detection · Discount scale auto-detect (0–1 vs 0–100) |
| **KPIs** | Revenue · AOV · Transactions · Qty Sold · Avg Discount · H1→H2 Growth · Profit |

| **Charts** | Revenue Trend (daily/weekly/monthly/quarterly) · Category Doughnut · Region Bar · Top 10 Products · Salesperson Leaderboard · Channel Doughnut · Discount Scatter |
| **Insights** | Max 5 evidence-based cards · Smart alerts (discount ≥ 10% / ≥ 12%) |
| **Recommendations** | Prioritised action cards with KPI metrics and timelines |
| **Filters** | Period (Quarter) · Region · Category · Segment · Channel · Sales Rep |
| **Click-to-filter** | Click any bar/slice → instantly filter the entire dashboard |
| **Phase 3** | Revenue Forecast (3-month linear regression + R²) |
| **Phase 3** | Customer Cohort Heatmap (Segment × Month · 5-level intensity) |
| **Phase 3** | Cross-Sell / Basket Analysis (support % + lift coefficient) |
| **Phase 3** | What-If Revenue Simulator (volume × price × discount sliders) |
| **Export** | CSV export (formula-injection safe) · Chart PNG export (per-chart button) |
| **Bookmark** | Filter state persisted to URL (`?f-region=North&f-cat=Electronics`) and `localStorage` |
| **UX** | Dark mode · Collapsible sections · Sortable/searchable detail table · Accessible (WCAG AA) |
| **Google Sheets** | Scheduled daily sync via `scripts/syncSheets.js` + GitHub Actions |
| **CI/CD** | Automated test + deploy to GitHub Pages via `.github/workflows/pages.yml` |

### Transaction and AOV rules

- If a valid `Transactions` column is mapped, the KPI sums its positive numeric values. If any included row has a missing, invalid, zero, or negative transaction count, Transactions and AOV are unavailable for that filtered view.
- Otherwise, if `Order ID` is mapped, Transactions is the distinct count of non-empty Order IDs in the active filtered rows. Repeated IDs (order lines) count once; if any included row lacks an ID, Transactions and AOV are unavailable.
- Row count is never used as a transaction proxy. Without either usable source, Transactions and AOV are unavailable. AOV is `SUM(revenue) / Transactions` only when the denominator is valid and greater than zero.
- Zero revenue is valid; negative or unparseable revenue rows are excluded by the pipeline. Revenue remains independently calculated when transaction data is unavailable.

---

## 📁 Project Structure

```
sales-dashboard/
├── index.html                   ← Main app (Upload / Mapping / Dashboard screens)
├── style.css                    ← Design system — light + dark mode, fully responsive
├── script.js                    ← All analytic + UX logic (~2200 lines, no build step)
├── package.json                 ← Project metadata + Jest config
├── .nojekyll                    ← Disables Jekyll processing on GitHub Pages
├── CHANGELOG.md                 ← Version history
├── README.md                    ← This file
│
├── data/
│   ├── sales_data.csv           ← 156-row FY2024 demo dataset (auto-loaded on startup)
│   ├── sample.csv               ← 20-row Q1 test dataset
│   └── sheet.json               ← Output of Google Sheets sync (created by CI)
│
├── scripts/
│   ├── syncSheets.js            ← Node.js Google Sheets → data/sheet.json sync script
│   ├── googleSheetsConnector.js ← Public Google Sheets browser connector
│   └── universalTableModel.js   ← Source-neutral table contract and Sales adapter
│
├── tests/
│   ├── unit.test.js             ← Analytics unit tests (Jest + browser compatible)
│   ├── googleSheetsConnector.test.js ← Connector and production pipeline integration tests
│   ├── universalTableModel.test.js ← Universal model contract and ingestion regression tests
│   └── test-runner.html         ← Browser test UI (no install required)
│
└── .github/
    └── workflows/
        ├── pages.yml            ← CI: validate + deploy to GitHub Pages on push to main
        └── refresh-sheets.yml   ← Scheduled daily Google Sheets sync
```

---

## 🚀 Running Locally

### Option A — Python (zero install)
cd sales-dashboard
python -m http.server 8080
# Open: http://localhost:8080
```

### Option B — Node serve
```bash
npx serve sales-dashboard -p 8080
# Open: http://localhost:8080
```

### Option C — VS Code Live Server
1. Install **Live Server** extension (ritwickdey.LiveServer)
2. Right-click `index.html` → **Open with Live Server**

> ⚠️ **Must use a local server** — `file://` protocol blocks `fetch()` for auto-loading demo CSV.

---

## 🧪 Running Tests

### Browser (no install required)
Open in browser:  sales-dashboard/tests/test-runner.html
Expected: **60+ tests, 0 failures**, green ✅ banner.
### Jest (requires Node ≥ 18)
cd sales-dashboard
npm install        # installs Jest
npm test           # runs all tests/*.test.js files
Expected output:
PASS  tests/unit.test.js
  sumKey              ✓ (3 tests)
  avgKey              ✓ (2 tests)
  pctChange           ✓ (4 tests)
  fmtNum              ✓ (5 tests)
  fmtCurrency         ✓ (3 tests)
  groupBy             ✓ (2 tests)
  splitHalves         ✓ (4 tests)
  KPI calculations    ✓ (6 tests)
  pearson correlation ✓ (4 tests)
  linReg forecasting  ✓ (4 tests)
  discount scale      ✓ (3 tests)
  groupBy + top-N     ✓ (4 tests)
  smart alert thresholds ✓ (3 tests)
  data validation     ✓ (5 tests)

Tests: all discovered Jest tests must pass (no pass-with-no-tests override)
```

---

## 🌐 Publishing to GitHub Pages

### Automatic (recommended)
The workflow `.github/workflows/pages.yml` deploys on every push to `main`:
1. Runs Jest unit tests
2. Checks HTML validity, JS brace balance, no `eval()`, no hardcoded secrets
3. Deploys to GitHub Pages (requires Pages enabled in repo settings)

### Enable GitHub Pages
1. Go to **Repository → Settings → Pages**
2. Source: **GitHub Actions**
3. Push to `main` → workflow triggers automatically

### Live URL
```
https://<your-github-username>.github.io/<repo-name>/
```

---

## 🔗 URL Filter Sharing (Bookmark)

When any filter is applied, the URL updates automatically:
```
https://your-site.com/?f-region=North&f-cat=Electronics&f-date=Q3
```

Share this URL with colleagues to open the dashboard pre-filtered to that exact view.  
Filter state also persists in `localStorage` — refreshing the page restores your last selection.

To clear all filters and URL params: click **✕ Reset** in the filter bar.

---

## 📊 Chart PNG Export

Every chart card has a small **↓ PNG** button (appears after data is loaded).  
Clicking it downloads the chart as a PNG image with a white (or dark) background matching your current theme.

---

## 🖱️ Click-to-Filter on Charts

Click any bar or doughnut slice on these charts to instantly filter the whole dashboard:

| Chart | Filters |
|-------|---------|
| Revenue by Category | Category filter |
| Regional Performance | Region filter |
| Sales Channel | Channel filter |
| Salesperson Leaderboard | Sales Rep filter |

Click the same element again to toggle the filter off (resets to "All").

---

## 🔄 Google Sheets Integration

### Connect a public sheet in the dashboard

1. Copy the spreadsheet link using Google Sheets' **Share** button and paste it. If the URL has no tab `gid`, SalesPulse imports the first worksheet by default. To import a different tab, copy the URL while viewing that tab.
2. Set General access to **Anyone with the link — Viewer**. Private sheets and OAuth sign-in are not supported by this browser connector.
3. In SalesPulse BI, enter a source name and the sheet URL, choose **Connect**, review the metadata and preview (up to 10 rows), then choose **Use This Data**.
4. The sheet enters the same column-mapping, validation, and analytics flow as CSV/Excel. Empty cells stay empty for normal validation; they are not converted to zero or a transaction.

The connector validates the Google Sheets URL and rejects non-CSV responses, empty data, missing/duplicate headers, inconsistent rows, oversized responses (over 50 MB), and network/CORS or HTTP errors. It shows whether the first worksheet was selected by default or a specific tab was selected from the link. Public Sheets are fetched directly from Google in the browser and are not sent to a SalesPulse server. Browser CORS or Google sharing settings can prevent a connection even when a sheet link opens for you.

This one-time browser connector is separate from the scheduled GitHub Actions sync documented below. That sync uses its service-account key only in GitHub Actions Secrets; it is not used by the browser connector.

### One-time setup

1. **Create a Google Cloud Service Account**
   - Go to [console.cloud.google.com](https://console.cloud.google.com) → IAM → Service Accounts → Create
   - Grant it no project roles (it only needs Sheet-level access)
   - Create a JSON key → download it

2. **Share your Google Sheet**
   - Open your Google Sheet → Share → Paste the service account email
   - Grant: **Viewer**

3. **Add GitHub Secrets**
   - Repository → Settings → Secrets and variables → Actions → New repository secret:
     - `GOOGLE_SHEET_ID` — the ID from the sheet URL  
       (`https://docs.google.com/spreadsheets/d/**<ID>**/edit`)
     - `GOOGLE_SERVICE_ACCOUNT_KEY` — the full JSON content of the downloaded key

4. **Optional: set tab name**
   - Repository → Settings → Variables → New variable:
     - `GOOGLE_SHEET_NAME` = `Sheet1` (or your actual tab name, default: `Sheet1`)

### How it works

```
Google Sheets ──fetch──► scripts/syncSheets.js ──write──► data/sheet.json
                                                               │
                                                         GitHub Pages
                                                               │
                                                    index.html (dashboard)
```

The workflow `.github/workflows/refresh-sheets.yml` runs daily at 06:00 UTC and after pushes to `main` that change `sales-dashboard/**`. It commits `data/sheet.json` to the repo. It can also be started manually from GitHub Actions; use its dry-run option to preview without writing the JSON file.

### Loading sheet.json in the dashboard

To load `data/sheet.json` instead of the default CSV, add the URL parameter `?source=sheet`:
```
https://your-site.com/?source=sheet
```
The dashboard will `fetch("data/sheet.json")` and process it automatically.

> **Privacy:** `GOOGLE_SERVICE_ACCOUNT_KEY` is only used inside GitHub Actions — it never appears in any browser-facing file.

### Manual sync
```bash
# Set env vars locally then run:
export GOOGLE_SHEET_ID="your-sheet-id"
export GOOGLE_SERVICE_ACCOUNT_KEY="$(cat service-account.json)"
node scripts/syncSheets.js

# Dry run (no file written):
DRY_RUN=true node scripts/syncSheets.js
```

---

## 📐 Supported Column Synonyms (Auto-Detection)

The dashboard tries to detect 16 data roles automatically. If detection is wrong, correct it in the Mapping screen.

| Role | Detected column names (partial list) |
|------|--------------------------------------|
| Date | date, tanggal, order date, transaction date, invoice date |
| Revenue | revenue, sales, amount, total, pendapatan, gross sales |
| Transactions | transactions, orders, order count, jumlah transaksi |
| Quantity | quantity, qty, units sold, kuantitas |
| Discount | discount, discount rate, discount %, diskon |
| Profit | profit, net profit, laba, keuntungan |
| Category | category, product category, kategori |
| Product | product, product name, item, sku, nama produk |
| Salesperson | salesperson, sales rep, agent, karyawan |
| Region | region, territory, area, wilayah, branch, cabang |
| Channel | channel, sales channel, medium, saluran |
| Segment | segment, customer segment, tipe pelanggan |
| Payment | payment, payment method, cara bayar |
| Order ID | order id, transaction id, invoice id, id transaksi |
| Customer ID | customer id, client id, id pelanggan |

---

## 🔒 Security

- No `eval()` anywhere in the codebase (enforced by CI check)
- No hardcoded secrets (enforced by CI regex scan)
- CSV export uses formula-injection guard (`=`, `+`, `-`, `@` prefixed cells are escaped)
- All uploaded file data processed in-browser — nothing is transmitted to any server
- `GOOGLE_SERVICE_ACCOUNT_KEY` stored only as a GitHub Actions Secret, never in any file

---

## 🛠️ Data Quality Rules

| Check | Behaviour |
|-------|-----------|
| Missing revenue | Row skipped (invalid revenue = unparseable or negative) |
| Missing / unparseable date | Row skipped from date-dependent features; KPIs still computed |
| Discount in 0–1 range | Auto-multiplied ×100 and stored as 0–100 |
| Discount clamped | Forced to 0–100 range after scale conversion |
| Duplicate rows | Flagged in Data Quality panel (duplicate = same date + product + salesperson) |
| Revenue outliers | Flagged ±3σ in Data Quality panel |
| >30% invalid rows | Sync script aborts with exit code 1 |

---

## 📅 Changelog

See [CHANGELOG.md](CHANGELOG.md) for version history.

---

## 📜 License

MIT — see LICENSE file (if present) or package.json.

---

*SalesPulse BI — Client-side analytics. Your data never leaves your browser.*
