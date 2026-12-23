# ClearCycle for Jira Cloud

**Time in Status, Cycle Time, Lead Time & Workflow Bottlenecks — 100% Runs on Atlassian Forge.**

- **Read-only Jira access:** Only requests `read:jira-work` and `storage:app`. Zero external servers, zero egress.
- **Modules:**
  - **Jira Issue Panel** (`jira:issueContext`): Cycle Time, Lead Time, reopen count, and per-status duration (with visit counts) on every issue.
  - **Jira Project Page** (`jira:projectPage`): P50/P85 Cycle Time, Avg Lead Time, top bottleneck highlight, JQL/type/date filters, status breakdown, settings, and RFC 4180 CSV export.
  - **Jira Dashboard Gadget** (`jira:dashboardGadget`): Live P50/P85 cycle time and top slowest workflow statuses on Jira Dashboards.

## Local Development & Verification

```bash
npm install
npm test          # Vitest unit & manifest tests
npm run typecheck # TypeScript verification across src/
```

## Interactive Demo & Docs

Static GitHub Pages site lives in `docs/` (including the standalone interactive demo at `docs/demo.html`).

## Vendor & Support

Built by **Pedro Carvalho** (**Day in Portugal**) · Support: `dayinportugal@gmail.com`
