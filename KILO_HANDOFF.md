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
