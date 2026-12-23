# ClearCycle — Atlassian Marketplace Listing

## Basic Metadata
- **App Name:** ClearCycle
- **Forge App ID:** `ari:cloud:ecosystem::app/00000000-0000-0000-0000-000000000000` *(placeholder — replaced automatically when Pedro runs `forge register`)*
- **Vendor Name:** Pedro Carvalho (Day in Portugal)
- **Host Product:** Jira Cloud (Jira Software & Jira Work Management)
- **Architecture:** 100% Atlassian Forge (`nodejs24.x` + `@forge/kvs`, native UI Kit, **Runs on Atlassian** eligible, zero external egress)
- **License:** Commercial + Bonterms Standard EULA
- **Categories:** Project Management, Reporting, Charts & Diagramming
- **Support Email:** `dayinportugal@gmail.com` (written-only support)

## Public URLs (GitHub Pages on `dayinportugal-coder/clearcycle-jira`)
- **Landing / Vendor URL:** `https://dayinportugal-coder.github.io/clearcycle-jira/`
- **Interactive Live Demo:** `https://dayinportugal-coder.github.io/clearcycle-jira/demo.html`
- **Documentation:** `https://dayinportugal-coder.github.io/clearcycle-jira/docs.html`
- **Privacy Policy:** `https://dayinportugal-coder.github.io/clearcycle-jira/privacy.html`
- **Terms of Service:** `https://dayinportugal-coder.github.io/clearcycle-jira/terms.html`
- **Security & Data Residency:** `https://dayinportugal-coder.github.io/clearcycle-jira/security.html`
- **Support:** `https://dayinportugal-coder.github.io/clearcycle-jira/support.html`
- **Issue Tracker:** `https://github.com/dayinportugal-coder/clearcycle-jira/issues`

---

## Marketplace Copy (Validated Character Limits)

### Tagline (106 / 130 chars)
Time in Status, P50/P85 Cycle Time, Lead Time & Bottlenecks for Jira Cloud — 100% Runs on Atlassian.

### Summary (239 / 250 chars)
See where Jira issues stall in seconds. ClearCycle replays native Jira changelogs to calculate Time in Status, P50/P85 Cycle Time, Lead Time, and workflow bottlenecks in business or calendar hours, with 1-click CSV export — zero egress.

### More Details (898 / 250–1000 chars)
ClearCycle gives engineering and delivery teams fast, accurate flow metrics in Jira Cloud without external servers or enterprise bloat.

Why teams choose ClearCycle:
- Retroactive on day one: Replays native Jira status changelogs so existing issues and past sprints show exact Time in Status immediately after install.
- Multi-reopen accurate: Sums every visit when issues bounce back from QA or Done and surfaces reopen counts clearly.
- P50 & P85 Cycle and Lead Time: Configure which statuses start and finish your cycle and measure median (P50) and 85th-percentile (P85) delivery times instead of noisy averages alone.
- Automatic bottleneck detection: Ranks active workflow states by share of flow time while excluding Backlog and Done.
- Business hours & CSV export: Toggle between 24/7 calendar hours and team working hours (with holidays), filter by JQL or issue type, and export RFC 4180 CSVs in one click.
- 100% Runs on Atlassian: Read-only Jira scope (`read:jira-work`) + Forge Storage, zero external servers.

### Search Keywords
`time in status`, `cycle time`, `lead time`, `bottleneck`, `flow metrics`, `jira reporting`, `p85`, `csv export`, `status duration`, `agile metrics`

---

## Marketplace Highlights

### Highlight 1
- **Title:** Project Cycle Time, P50/P85 & Bottlenecks
- **Body (171 / 220 chars):** Pinpoint which workflow status consumes the most active delivery time, filter by JQL, issue type, or date window, and export RFC 4180 CSVs directly from your Project Page.
- **Image:** `assets/screenshots/01-project-cycle-bottlenecks.png` (1280×800)

### Highlight 2
- **Title:** Status Breakdown with Active Share & Percentiles
- **Body (166 / 220 chars):** Compare Average, P50, and P85 duration across every status in your workflow, excluding Backlog and Done so real handoff bottlenecks stand out immediately.
- **Image:** `assets/screenshots/02-status-breakdown-analytics.png` (1280×800)

### Highlight 3
- **Title:** Live Time in Status Right on Every Jira Issue
- **Body (164 / 220 chars):** Open the native Issue Panel to inspect Cycle Time, Lead Time, reopen counts, and per-status duration (with visit counts) in either Business Hours or Calendar Hours.
- **Image:** `assets/screenshots/03-issue-panel-view.png` (1280×800)

### Additional Screenshot
- **Dashboard Gadget & Business vs Calendar Comparison:** `assets/screenshots/04-dashboard-gadget-calendar.png` (1280×800)

### App Icon
- **SVG:** `assets/icon.svg`
- **PNG (512×512):** `assets/icon-512.png`
- **PNG (144×144):** `assets/logo-144.png`

---

## Cloud Pricing Tiers (Shown in Euros €)

*Note: Atlassian Marketplace processes billing in USD at the configured Atlassian tier equivalent. Prices below are listed in euros (€) per user.*

| Jira Cloud User Tier | Monthly Price (€) | Annual Price (10× Monthly) |
| --- | --- | --- |
| Up to 10 users | **Free (€0)** | **Free (€0)** |
| 11–100 users | **€1.50** / user / month | **€15.00** / user / year |
| 101–250 users | **€1.20** / user / month | **€12.00** / user / year |
| 251–1,000 users | **€0.75** / user / month | **€7.50** / user / year |
| 1,001+ users | **€0.35** / user / month | **€3.50** / user / year |

---

## OAuth Scopes Justification (For Atlassian Review)

| Scope | Justification |
| --- | --- |
| `read:jira-work` | Read-only access to issue metadata and status changelogs (via `api.asUser()`) to compute Time in Status, Cycle Time, Lead Time, and bottlenecks. ClearCycle never creates, edits, or deletes Jira issues. |
| `storage:app` | Stores per-project configuration (Cycle Start/End statuses, excluded bottleneck statuses, default calculation mode, and company holidays) in Atlassian Forge Key-Value Storage. |

- **External egress:** None (`Runs on Atlassian` eligible).
- **Zero overlap with ClearSLA:** ClearCycle tracks flow analytics only (no SLA goals, no breach alerts, no issue labeling or comments).

---

## Pre-Submission Checklist (For Pedro)
- [ ] Run `forge login` (once Atlassian Marketplace vendor verification is approved).
- [ ] Run `forge register` in `/workspace/clearcycle-jira` to replace the placeholder App ID in `manifest.yml`.
- [ ] Run `forge lint` and `forge deploy -e production`, then `forge install` on a test Jira Cloud site to smoke-test.
- [ ] Push `clearcycle-jira` repo to `github.com/dayinportugal-coder/clearcycle-jira` and enable GitHub Pages from `/docs`.
- [ ] Verify live URLs under `https://dayinportugal-coder.github.io/clearcycle-jira/`.
- [ ] Create Marketplace listing using the copy, icon, and screenshots above and submit for Atlassian review.
