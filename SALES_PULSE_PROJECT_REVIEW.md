# SalesPulse BI — Feature Review, Strengths, Gaps, and Benchmark Plan

**Review date:** 2026-12-15
**Review scope:** `sales-dashboard/` implementation in the `fix-github-action-failures` worktree
**Purpose:** give a future GPT reviewer enough product and technical context to improve features safely without rebuilding the project from zero.

## 1. Executive assessment

SalesPulse BI is already a credible client-side Sales BI prototype with a strong ingestion/validation foundation, a usable dashboard shell, evidence-based Sales insights, and several advanced analytics modules. Its strongest differentiator is data-integrity discipline for transaction grain and missing/invalid values.

It is not yet an enterprise analytics platform. The largest gaps are governed semantic modeling across multiple sources, reusable workbooks/dashboards, collaboration and permissions, scheduled distribution, domain-specific Marketing/Content analytics, conversational AI, lineage, and production-grade browser/integration testing.

**Recommended product direction:** evolve from a strong single-dataset Sales dashboard into a small governed decision-intelligence workspace. Keep the current client-side simplicity, but add a semantic metric catalog, multi-source dataset management, reusable dashboard views, explainable insights, and explicit evidence/action workflows.

## 2. Current feature inventory

| Capability | Current state | Strength | Main limitation |
|---|---|---:|---|
| CSV/Excel upload | Implemented | Strong | One active imported table at a time |
| Public Google Sheets connector | Implemented | Medium | Public/CORS constraints; no OAuth/private sheet support in browser |
| Scheduled Google Sheets sync | Implemented as workflow/script | Medium | Requires repository secrets and external workflow success |
| Universal table model | Implemented | Strong | Joins, profiling, and multi-table grain are future work |
| Schema detection and mapping | Implemented | Strong | Synonym coverage and confidence scoring need broader fixtures |
| Automatic/Guided Analysis Setup | Implemented | Strong foundation | Marketing/Content setup does not yet render domain dashboards |
| Data validation and quality | Implemented | Strong | Needs richer issue drill-down and remediation actions |
| Transaction/AOV integrity | Implemented | Strong | Rules need more UI explanation for non-technical users |
| Sales KPIs | Implemented | Strong | Profit/margin depends on mapped source fields |
| Core charts | Implemented | Medium-strong | Fixed dashboard composition limits self-service exploration |
| Insights and recommendations | Implemented | Medium | Rules are deterministic and Sales-specific; no feedback loop |
| Forecasting | Implemented | Medium | Linear trend only; no seasonality, intervals, or backtesting |
| Cohort analysis | Implemented | Medium | Segment/month cohort is not a true first-purchase cohort |
| Basket/cross-sell | Implemented | Medium | Basket definition uses available date/salesperson grouping |
| What-if simulator | Implemented | Medium | Simplified assumptions; not a governed scenario model |
| Filtering and drill interaction | Implemented | Strong | Filter state is local/URL-based, not shared workspace state |
| CSV/PNG export | Implemented | Medium | No scheduled delivery, report subscriptions, or governed export catalog |
| Dark mode/responsive UI | Implemented | Strong prototype UX | Needs visual regression coverage across browsers/devices |
| CI/CD and report automation | Implemented | Medium | Workflow health depends on GitHub permissions/secrets |
| Roles, permissions, sharing | Not implemented | Weak | No authentication, row-level security, or collaboration model |
| Semantic metric layer | Partial | Weak-to-medium | Universal schema exists, but business definitions are not centralized and reusable |
| Natural-language analytics | Not implemented | Weak | No question answering, AI assistant, or explainable narrative generation |

## 3. Application workflow

```text
Source selection
  ├─ CSV / Excel upload
  └─ Public Google Sheets connect + preview
        ↓
Universal Table Model
  → source metadata
  → schema and physical types
  → raw immutable values
  → cell-state classification
        ↓
Analysis Setup + Mapping
  → automatic domain recommendation
  → guided Sales/Marketing/Content selection
  → semantic role mapping
        ↓
Validation and normalization
  → invalid/missing/negative checks
  → duplicate and outlier signals
  → discount-scale normalization
  → transaction-grain validation
        ↓
Sales analytics pipeline
  → active filtered dataset
  → KPI calculations
  → charts
  → insights and recommendations
  → advanced analytics
  → detail table and exports
```

## 4. What is strong

### Data integrity

- The project distinguishes missing, invalid, zero, negative, and valid values.
- AOV is not calculated when the transaction denominator is unreliable.
- Row count is not silently treated as transaction count.
- Duplicate Order IDs and order-line behavior are explicitly tested.
- The universal model does not force Sales-specific Revenue requirements onto every source.

### Product UX foundation

- The three-screen flow is easy to explain: Upload → Mapping → Dashboard.
- Mapping is user-correctable instead of trusting automatic detection blindly.
- Dashboard sections are navigable and collapsible.
- Empty/filter-result states are represented instead of showing fabricated values.
- Dark mode, responsive breakpoints, accessible labels, and client-side privacy messaging are already present.

### Decision-support orientation

- Insights contain evidence and actions rather than only decorative charts.
- Alerts and recommendations use thresholds and active filter context.
- Forecast, cohort, basket, and what-if features move the product beyond static reporting.

### Maintainability and verification

- The universal model and Analysis Setup are separated into reusable modules.
- Jest, ESLint, syntax checks, and GitHub Actions provide a repeatable baseline.
- The project keeps a delivery-report generator instead of relying on manually edited counts.

## 5. What is weak or risky

### Product and analytics gaps

1. **Single-dataset limitation** — no dataset catalog, joins, relationships, or multi-source semantic model.
2. **Sales-centric engine** — Marketing and Content setup exists, but domain dashboards are deferred.
3. **Limited forecasting** — linear regression is useful for trend direction, not a production forecast.
4. **Cohort semantics** — segment/month grouping is not customer-retention cohort analysis unless first-purchase logic is added.
5. **Deterministic recommendations** — no recommendation feedback, owner, status, or outcome tracking.
6. **No governance layer** — definitions, lineage, certification, ownership, and versioning are not first-class objects.

### Platform and operational gaps

1. No authentication, user roles, row-level security, or shared workspaces.
2. No server-side persistence for datasets, saved dashboards, or audit history.
3. No scheduled email/report distribution from the application.
4. Google Sheets automation depends on GitHub secrets and external workflow permissions.
5. Browser QA is not equivalent to a full Playwright/Cypress regression suite.
6. Large-data performance has not been proven; rendering and filtering remain browser-memory bound.

### Documentation risks

1. Historical phase labels exist in changelog/handoff and may conflict with the current roadmap.
2. Generated reports can become stale if the generator is not run after local changes.
3. Git status and branch state must be checked before any agent commits.
4. The repository contains dependency-tree artifacts in some worktrees; agents must not sweep these into feature commits.

## 6. Benchmarking: Oracle Analytics and Strategy One

This is a **pattern benchmark**, not a request to copy enterprise branding or proprietary implementation.

### Oracle Analytics patterns to learn from

Oracle positions Analytics Cloud around data connectivity, preparation, data flows, semantic modeling, visualization, discovery, collaboration, governed analytics, and augmented analytics. Its official documentation also highlights Explain, auto-insights, natural language, machine learning, semantic models, and enterprise dashboards.

Sources:

- [Oracle Analytics Cloud — features](https://docs.oracle.com/en/cloud/paas/analytics-cloud/acsgs/features-oracle-analytics-cloud.html)
- [Oracle Analytics Cloud — visualize data](https://docs.oracle.com/en/cloud/paas/analytics-cloud/visualize-data.html)
- [Oracle Analytics Cloud — feature comparison](https://docs.oracle.com/en/cloud/paas/analytics-cloud/acmgb/feature-availability-and-comparison.html)

**Mini patterns appropriate for SalesPulse:**

| Oracle pattern | SalesPulse mini-version |
|---|---|
| Data preparation and quality insights | Dataset Quality Center with issue counts, sample rows, severity, and remediation guidance |
| Semantic model | Certified metric catalog for Revenue, Transactions, AOV, Discount, Profit, and Growth |
| Explain/auto-insights | “Explain this KPI” panel showing calculation, filters, comparison, evidence, and limitations |
| Data flows | Reusable import/cleaning recipe saved with a dataset |
| Governed dashboards | Saved dashboard views with owner, version, source, and metric definitions |
| Storytelling | Executive narrative generated from verified insight cards, never from unsupported guesses |
| Predictive analytics | Forecast with confidence band, backtest score, minimum-data warning, and model version |

### Strategy One patterns to learn from

Strategy One emphasizes a unified semantic layer, self-service analytics, AI-powered analytics, dashboards, enterprise reporting, data connectors, embedded analytics, and governed business definitions. Strategy also describes AI agents, AI dashboards, AI storytelling, AI insights, and HyperIntelligence cards.

Sources:

- [Strategy One platform](https://www.strategy.com/software/strategyone)
- [Strategy One AI analytics](https://www.strategy.com/software/strategyone/ai-analytics)
- [Strategy semantic layer](https://www.strategy.com/software/strategyone/semantic-layer)
- [HyperIntelligence cards](https://www2.strategy.com/producthelp/current/Hyper/en-us/Content/intro_hyperintelligence.htm)

**Mini patterns appropriate for SalesPulse:**

| Strategy pattern | SalesPulse mini-version |
|---|---|
| Universal semantic layer | One business-definition registry consumed by KPIs, charts, insights, and exports |
| Auto dashboards | Guided dashboard templates selected from detected domain and available fields |
| AI agents/conversational analytics | Later-phase “Ask SalesPulse” constrained to verified dataset metadata and metric definitions |
| HyperIntelligence cards | Context cards for a product, region, salesperson, or customer when selected in the dashboard |
| Enterprise reporting | Reusable executive report snapshot with filters, evidence, limitations, and export metadata |
| Embedded analytics | Embeddable read-only dashboard mode for a future portal or portfolio page |
| Governance and traceability | Every insight links to source dataset, active filters, metric formula, and calculation timestamp |

## 7. Recommended roadmap

### Priority 1 — Trust and governance

- Create a metric-definition registry used by every KPI and insight.
- Add an “Explain” drawer for each KPI and recommendation.
- Add dataset profile, validation issue drill-down, and source lineage.
- Add saved dataset metadata and reproducible import configuration.

### Priority 2 — Reusable analytics workspace

- Add saved views/dashboard presets.
- Add multi-dataset catalog and relationship mapping.
- Add configurable chart/table blocks while retaining the curated Sales dashboard.
- Add export manifests containing dataset ID, filters, formulas, and generated timestamp.

### Priority 3 — Broader domain support

- Implement Marketing dashboard: campaign, spend, reach, clicks, conversions, CTR, CPA/ROAS where valid.
- Implement Content dashboard: views, reach, engagement, engagement rate, platform/content breakdown.
- Reuse the universal model and Analysis Setup instead of adding separate ingestion paths.

### Priority 4 — Advanced decision intelligence

- Add forecast confidence intervals and backtesting.
- Replace segment/month cohort with first-purchase/customer cohorts when Customer ID is available.
- Add scenario save/compare and recommendation outcome tracking.
- Add alerts with acknowledgement, owner, status, and history.

### Priority 5 — Collaboration and AI

- Add authentication and role-based access only when a backend is approved.
- Add constrained conversational analytics grounded in the semantic metric registry.
- Add embedded/read-only views and scheduled report delivery.

## 8. Instructions for a future GPT reviewer

Before changing code:

1. Inspect `git status --short --branch` and preserve unrelated changes.
2. Read this document plus `KILO_HANDOFF.md`, `DEVELOPMENT_LOG.md`, and `sales-dashboard/README.md`.
3. Verify the relevant behavior in source and tests; do not treat a UI label as proof of implementation.
4. Prioritize data accuracy, business logic, stability, and regression safety over adding surface-level features.
5. For each proposed change, provide acceptance criteria, affected files, edge cases, tests, and rollback risk.
6. Run `npm test`, `npm run lint`, and `npm run check:syntax` after implementation.
7. Do not introduce a backend, authentication, external AI service, or destructive data migration without explicit Product Owner approval.

## 9. Review status

This document is a planning and review baseline. It does not claim that the benchmark features are implemented. The next agent must verify the current worktree and update this document when a feature moves from **planned** to **implemented** or **validated**.
