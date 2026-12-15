# SalesPulse BI — Handoff for Kilo

Current branch head: `f1e7ece` (`Add guided and automatic analysis setup`).

## Product roadmap

The Product Owner's current roadmap overrides the older Phase 2 label in the repo changelog:

1. Phase 1 — Universal Data Foundation
2. Phase 2 — Analysis Setup: Guided and Automatic Analytics
3. Phase 3 — Dynamic Analytics Engine
4. Phase 4 — Multi-Source Manager
5. Phase 5 — Advanced BI & Insights
6. Phase 6 — Predictive Analytics & Product Maturity

## Completed in Phase 2 so far

- Added schema-based Automatic recommendations and Guided setup for Sales, Marketing, and Content.
- Setup state is scoped to the active dataset; switching datasets resets the mode and saved setup.
- Marketing and Content dashboard rendering is deliberately deferred to Phase 3.
- Local checks passed: 120 Jest tests, lint, syntax check, and `git diff --check`.
- Commit `f1e7ece` was pushed to `main`; the custom Pages validation/deploy workflow passed.

## Current follow-up

- Google Sheets sync is blocked because `GOOGLE_SHEET_ID` and `GOOGLE_SERVICE_ACCOUNT_KEY` are not configured in repository Actions Secrets. Never put the private key in source control or chat; ask the owner to set it in GitHub Settings, then rerun the workflow.
- The separate default Jekyll Pages run failed while scanning the tracked `sales-dashboard/node_modules` tree. Root `_config.yml` now excludes that path; verify the next Jekyll workflow run.
- Preserve any existing Kilo or owner working-tree changes. Review `git status` before staging; do not sweep untracked files into commits.
- Continue Phase 2 requirements and acceptance with the Product Owner before starting Phase 3 visualizations.

---

## Current Verified Snapshot — 2026-12-15

> The historical handoff above is intentionally preserved. This section is the current working context for the next GPT/Kilo review and supersedes stale commit references when they conflict with the actual workspace.

### Workspace and source of truth

- Target worktree: `fix-github-action-failures`.
- Read `git status --short --branch` before editing or staging. Preserve unrelated owner/Kilo changes, especially changes under `.kilo/` and generated dependency files.
- The product implementation is under `sales-dashboard/`.
- The most authoritative functional sources are `sales-dashboard/index.html`, `sales-dashboard/script.js`, and `sales-dashboard/style.css`. Use `sales-dashboard/README.md`, `CHANGELOG.md`, and `DEVELOPMENT_LOG.md` as supporting documentation, not as a substitute for source verification.
- Do not assume the historical `Current branch head` above is still current. Resolve the actual `HEAD`, remote state, and working-tree changes before reporting status or creating a commit.

### Implemented product surface

The current website contains three primary screens:

1. **Upload** — CSV/Excel drag-and-drop or browse, public Google Sheets connector, progress/error feedback, privacy messaging, and demo-data loading.
2. **Mapping** — data preview, automatic column detection, manual mapping correction, validation warnings, and Analysis Setup.
3. **Dashboard** — navigation sidebar, global filters, KPI cards, insights, charts, recommendations, advanced analytics, detail table, and data quality panel.

The implemented analytics scope includes:

- Universal source-neutral table model for CSV, Excel, and Google Sheets.
- Physical type detection and explicit cell states for missing, null, empty, invalid, zero, negative, and valid values.
- Sales mapping for date, revenue, transactions, quantity, discount, profit, product, category, region, salesperson, channel, segment, order ID, and customer ID.
- Transaction-grain safeguards: valid Transactions values or distinct Order IDs are required for Transactions/AOV; row count is never used as a transaction proxy.
- Revenue, AOV, Transactions, Quantity, Discount, Profit, and H1/H2 Growth KPIs.
- Revenue trend, category, region, product, salesperson, channel, and discount/revenue visualizations.
- Evidence-based insights, discount alerts, prioritized recommendations, and data-quality warnings.
- Forecasting with linear regression and R², segment/month cohort analysis, basket/cross-sell analysis, and a volume/price/discount what-if simulator.
- CSV export with formula-injection protection and chart PNG export.
- URL/localStorage filter persistence, filter badges, sorting/searching, collapsible sections, and light/dark mode.
- Automatic and Guided Analysis Setup for Sales, Marketing, and Content. Marketing and Content setup is available, but their domain-specific dashboards are intentionally deferred.

### End-to-end application flow

```text
Upload or Google Sheets
  → parse source
  → universal table model
  → schema/type detection
  → Analysis Setup and column mapping
  → validation and data-quality warnings
  → normalization and Sales compatibility adapter
  → active filtered dataset
  → KPI calculations
  → charts, insights, recommendations, advanced analytics
  → detail table and exports
```

### Design system summary

- Vanilla HTML/CSS/JavaScript with Chart.js, PapaParse, and SheetJS loaded from CDN.
- Inter/Segoe UI/system font stack, navy topbar/sidebar, blue primary action color, semantic green/amber/red status colors, white/light cards, and dark-theme variants.
- Reusable CSS variables for page/card/input backgrounds, borders, text levels, semantic colors, radii, shadows, and typography sizes.
- Responsive layout breakpoints at approximately 1100px, 760px, 600px, and 520px.
- Component patterns include upload hero/drop zone, mapping cards, filter bar, KPI cards, chart cards, insight/recommendation cards, data tables, advanced-analysis panels, and sheet-selection modal.

### Engineering and verification

- Jest suites cover analytics helpers, transaction/AOV rules, universal table ingestion, Google Sheets connector behavior, and Analysis Setup.
- `npm test`, `npm run lint`, and `npm run check:syntax` are the baseline checks before any delivery claim.
- `npm run report` regenerates the delivery report after successful tests.
- GitHub Actions workflows cover Pages validation/deployment, scheduled Google Sheets sync, and delivery-report generation.
- Google Sheets scheduled sync requires `GOOGLE_SHEET_ID` and `GOOGLE_SERVICE_ACCOUNT_KEY` in GitHub Actions Secrets. Never place either value in source control or chat.

### Review instructions for the next GPT/Kilo agent

1. Inspect Git status and the actual branch/remote before making assumptions.
2. Read this handoff, then inspect the implementation files and tests referenced above.
3. Treat the feature review in `SALES_PULSE_PROJECT_REVIEW.md` as the prioritization baseline, not as proof that every feature is complete.
4. Preserve the existing Sales pipeline, data-integrity rules, responsive UI, dark mode, and historical handoff sections unless the Product Owner explicitly changes scope.
5. For every proposed improvement, state the affected files, business rationale, acceptance criteria, edge cases, test plan, and regression risk.
6. Do not start Marketing/Content dashboard work or new predictive features until the Product Owner confirms the Phase 3 acceptance criteria.
