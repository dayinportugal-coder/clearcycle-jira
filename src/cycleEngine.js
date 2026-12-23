/**
 * ClearCycle Core Engine:
 * - Jira changelog status transition replay
 * - Time in Status (calendar & business hours, multi-reopen accumulation)
 * - Cycle Time & Lead Time calculation
 * - P50 / P85 / Average percentiles
 * - Bottleneck ranking
 * - RFC 4180 CSV export with formula-injection protection
 */

import {
  DEFAULT_CALENDAR,
  computeBusinessMinutes,
  computeCalendarMinutes,
  roundMinutes,
} from "./timeCalendar.js";

export const DEFAULT_PROJECT_CONFIG = {
  projectKey: "",
  cycleStartStatuses: ["In Progress", "In Development", "Doing"],
  cycleEndStatuses: ["Done", "Closed", "Resolved"],
  excludedBottleneckStatuses: ["Backlog", "To Do", "Open", "Done", "Closed", "Resolved"],
  defaultMode: "business", // "business" | "calendar"
  calendar: { ...DEFAULT_CALENDAR },
};

function normStatus(name) {
  return String(name || "").trim().toLowerCase();
}

function toMs(iso) {
  if (typeof iso === "number" && Number.isFinite(iso)) return iso;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : NaN;
}

/**
 * Extracts chronological status intervals from a Jira issue + changelog.
 * Each interval: { status, enteredAtMs, exitedAtMs, isCurrent }
 */
export function extractStatusIntervals(issue, nowMs = Date.now()) {
  const createdMs = toMs(issue?.fields?.created);
  const currentStatus = String(issue?.fields?.status?.name || "Unknown").trim() || "Unknown";

  if (!Number.isFinite(createdMs)) {
    return { intervals: [], transitions: [], reopenCount: 0, initialStatus: currentStatus };
  }

  const effectiveNow = Math.max(nowMs, createdMs);
  const rawHistories = Array.isArray(issue?.changelog?.histories)
    ? issue.changelog.histories
    : [];

  // Pull only status field changes with valid timestamps
  const statusChanges = [];
  for (let i = 0; i < rawHistories.length; i += 1) {
    const h = rawHistories[i];
    const ts = toMs(h?.created);
    if (!Number.isFinite(ts)) continue;
    const items = Array.isArray(h?.items) ? h.items : [];
    for (const item of items) {
      if (String(item?.field || "").toLowerCase() === "status") {
        statusChanges.push({
          timestampMs: ts,
          orderIndex: i,
          fromStatus: String(item.fromString || "").trim(),
          toStatus: String(item.toString || "").trim(),
        });
      }
    }
  }

  // Sort chronologically (tie-break by original order)
  statusChanges.sort((a, b) =>
    a.timestampMs !== b.timestampMs
      ? a.timestampMs - b.timestampMs
      : a.orderIndex - b.orderIndex
  );

  // If no status changes ever happened, the issue spent all time in its current status
  if (statusChanges.length === 0) {
    return {
      initialStatus: currentStatus,
      transitions: [],
      reopenCount: 0,
      intervals: [
        {
          status: currentStatus,
          enteredAtMs: createdMs,
          exitedAtMs: effectiveNow,
          isCurrent: true,
        },
      ],
    };
  }

  const initialStatus = statusChanges[0].fromStatus || currentStatus;
  const intervals = [];
  let cursorStatus = initialStatus;
  let cursorStart = createdMs;

  for (const ch of statusChanges) {
    const changeMs = Math.max(cursorStart, Math.min(ch.timestampMs, effectiveNow));
    intervals.push({
      status: cursorStatus,
      enteredAtMs: cursorStart,
      exitedAtMs: changeMs,
      isCurrent: false,
    });
    cursorStatus = ch.toStatus || cursorStatus;
    cursorStart = changeMs;
  }

  // Final open interval up to now
  intervals.push({
    status: cursorStatus || currentStatus,
    enteredAtMs: cursorStart,
    exitedAtMs: effectiveNow,
    isCurrent: true,
  });

  return {
    initialStatus,
    transitions: statusChanges,
    intervals,
  };
}

/**
 * Computes full Time in Status, Cycle Time, Lead Time, reopen count, and bottleneck for one issue.
 */
export function computeIssueMetrics(
  issue,
  config = DEFAULT_PROJECT_CONFIG,
  nowMs = Date.now()
) {
  const cfg = { ...DEFAULT_PROJECT_CONFIG, ...(config || {}) };
  const calendar = cfg.calendar || DEFAULT_CALENDAR;
  const startSet = new Set((cfg.cycleStartStatuses || []).map(normStatus));
  const endSet = new Set((cfg.cycleEndStatuses || []).map(normStatus));
  const excludedBottleneckSet = new Set(
    (cfg.excludedBottleneckStatuses || []).map(normStatus)
  );

  const createdMs = toMs(issue?.fields?.created);
  const effectiveNow = Number.isFinite(createdMs) ? Math.max(nowMs, createdMs) : nowMs;
  const { intervals, transitions } = extractStatusIntervals(issue, effectiveNow);

  // Accumulate time per status across all visits (handles multi-reopen loops)
  const timeInStatus = {};
  for (const iv of intervals) {
    const calMin = computeCalendarMinutes(iv.enteredAtMs, iv.exitedAtMs);
    const bizMin = computeBusinessMinutes(iv.enteredAtMs, iv.exitedAtMs, calendar);

    if (!timeInStatus[iv.status]) {
      timeInStatus[iv.status] = {
        status: iv.status,
        calendarMinutes: 0,
        businessMinutes: 0,
        visits: 0,
      };
    }
    timeInStatus[iv.status].calendarMinutes = roundMinutes(
      timeInStatus[iv.status].calendarMinutes + calMin
    );
    timeInStatus[iv.status].businessMinutes = roundMinutes(
      timeInStatus[iv.status].businessMinutes + bizMin
    );
    timeInStatus[iv.status].visits += 1;
  }

  // Count reopens: transitions leaving a cycleEndStatus back to a non-end status
  let reopenCount = 0;
  for (const tr of transitions) {
    if (endSet.has(normStatus(tr.fromStatus)) && !endSet.has(normStatus(tr.toStatus))) {
      reopenCount += 1;
    }
  }

  // Cycle start: first entry into any cycleStartStatus
  let cycleStartMs = null;
  for (const iv of intervals) {
    if (startSet.has(normStatus(iv.status))) {
      cycleStartMs = iv.enteredAtMs;
      break;
    }
  }

  // Completion: if current status is an end status, find the entry time of the final contiguous end block
  const currentStatus = String(issue?.fields?.status?.name || "Unknown").trim() || "Unknown";
  const isCompleted = endSet.has(normStatus(currentStatus));
  let completedAtMs = null;
  if (isCompleted && intervals.length > 0) {
    // Walk backwards while status is in endSet to find when it entered the final Done state
    let idx = intervals.length - 1;
    while (idx > 0 && endSet.has(normStatus(intervals[idx - 1].status))) {
      idx -= 1;
    }
    completedAtMs = intervals[idx].enteredAtMs;
  }

  // If completed directly without ever hitting a cycleStartStatus, fall back to createdMs for cycle start
  if (cycleStartMs === null && isCompleted && Number.isFinite(createdMs)) {
    cycleStartMs = createdMs;
  }

  const cycleEndPointMs = isCompleted ? completedAtMs : effectiveNow;
  const leadEndPointMs = isCompleted ? completedAtMs : effectiveNow;

  const cycleTimeCalendarMinutes =
    cycleStartMs !== null && cycleEndPointMs !== null && cycleEndPointMs >= cycleStartMs
      ? computeCalendarMinutes(cycleStartMs, cycleEndPointMs)
      : null;

  const cycleTimeBusinessMinutes =
    cycleStartMs !== null && cycleEndPointMs !== null && cycleEndPointMs >= cycleStartMs
      ? computeBusinessMinutes(cycleStartMs, cycleEndPointMs, calendar)
      : null;

  const leadTimeCalendarMinutes =
    Number.isFinite(createdMs) && leadEndPointMs !== null
      ? computeCalendarMinutes(createdMs, leadEndPointMs)
      : 0;

  const leadTimeBusinessMinutes =
    Number.isFinite(createdMs) && leadEndPointMs !== null
      ? computeBusinessMinutes(createdMs, leadEndPointMs, calendar)
      : 0;

  // Determine per-issue bottleneck status (excluding configured terminal/backlog statuses)
  const bottleneckCandidates = Object.values(timeInStatus).filter(
    (s) => !excludedBottleneckSet.has(normStatus(s.status))
  );
  const modeKey = cfg.defaultMode === "calendar" ? "calendarMinutes" : "businessMinutes";
  bottleneckCandidates.sort((a, b) => b[modeKey] - a[modeKey]);
  const bottleneckStatus =
    bottleneckCandidates.length > 0 && bottleneckCandidates[0][modeKey] > 0
      ? bottleneckCandidates[0].status
      : null;

  return {
    issueKey: String(issue?.key || ""),
    summary: String(issue?.fields?.summary || ""),
    issueType: String(issue?.fields?.issuetype?.name || "Task"),
    priority: String(issue?.fields?.priority?.name || "Medium"),
    assignee: String(issue?.fields?.assignee?.displayName || "Unassigned"),
    currentStatus,
    created: issue?.fields?.created || null,
    isCompleted,
    completedAt: completedAtMs ? new Date(completedAtMs).toISOString() : null,
    reopenCount,
    timeInStatus,
    cycleTimeCalendarMinutes,
    cycleTimeBusinessMinutes,
    leadTimeCalendarMinutes,
    leadTimeBusinessMinutes,
    bottleneckStatus,
    transitionCount: transitions.length,
  };
}

/**
 * Computes the p-th percentile (0..100) using linear interpolation (R-7 / Excel PERCENTILE.INC).
 */
export function percentile(values, p) {
  const nums = (values || [])
    .filter((v) => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);

  if (nums.length === 0) return 0;
  if (nums.length === 1) return roundMinutes(nums[0]);

  const clampedP = Math.max(0, Math.min(100, Number(p) || 0)) / 100;
  const idx = clampedP * (nums.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return roundMinutes(nums[lower]);

  const weight = idx - lower;
  return roundMinutes(nums[lower] + weight * (nums[upper] - nums[lower]));
}

export function average(values) {
  const nums = (values || []).filter((v) => typeof v === "number" && Number.isFinite(v));
  if (nums.length === 0) return 0;
  const sum = nums.reduce((acc, v) => acc + v, 0);
  return roundMinutes(sum / nums.length);
}

/**
 * Aggregates team-level Cycle Time, Lead Time, per-status breakdown, and ranked bottlenecks.
 */
export function computeTeamMetrics(
  issueMetricsList,
  { mode = "business", excludedBottleneckStatuses = DEFAULT_PROJECT_CONFIG.excludedBottleneckStatuses } = {}
) {
  const list = Array.isArray(issueMetricsList) ? issueMetricsList : [];
  const isCalendar = mode === "calendar";
  const timeField = isCalendar ? "calendarMinutes" : "businessMinutes";
  const cycleField = isCalendar ? "cycleTimeCalendarMinutes" : "cycleTimeBusinessMinutes";
  const leadField = isCalendar ? "leadTimeCalendarMinutes" : "leadTimeBusinessMinutes";
  const excludedSet = new Set((excludedBottleneckStatuses || []).map(normStatus));

  const completed = list.filter((m) => m.isCompleted);
  // Prefer completed issues for cycle/lead time percentiles; fall back to all issues with cycle time if none completed
  const cycleSource = completed.length > 0 ? completed : list;
  const cycleValues = cycleSource
    .map((m) => m[cycleField])
    .filter((v) => typeof v === "number" && Number.isFinite(v));
  const leadValues = cycleSource
    .map((m) => m[leadField])
    .filter((v) => typeof v === "number" && Number.isFinite(v));

  // Per-status aggregation
  const statusMap = {};
  for (const issue of list) {
    const map = issue.timeInStatus || {};
    for (const [statusName, entry] of Object.entries(map)) {
      if (!statusMap[statusName]) {
        statusMap[statusName] = {
          status: statusName,
          values: [],
          totalMinutes: 0,
          totalVisits: 0,
          issueCount: 0,
          isExcludedFromBottleneck: excludedSet.has(normStatus(statusName)),
        };
      }
      const mins = Number(entry[timeField] || 0);
      statusMap[statusName].values.push(mins);
      statusMap[statusName].totalMinutes = roundMinutes(
        statusMap[statusName].totalMinutes + mins
      );
      statusMap[statusName].totalVisits += Number(entry.visits || 1);
      statusMap[statusName].issueCount += 1;
    }
  }

  const activeTotalMinutes = Object.values(statusMap)
    .filter((s) => !s.isExcludedFromBottleneck)
    .reduce((acc, s) => acc + s.totalMinutes, 0);

  const statusBreakdown = Object.values(statusMap).map((s) => ({
    status: s.status,
    issueCount: s.issueCount,
    totalVisits: s.totalVisits,
    totalMinutes: s.totalMinutes,
    avgMinutes: average(s.values),
    p50Minutes: percentile(s.values, 50),
    p85Minutes: percentile(s.values, 85),
    isExcludedFromBottleneck: s.isExcludedFromBottleneck,
    activeSharePercent:
      !s.isExcludedFromBottleneck && activeTotalMinutes > 0
        ? Math.round((s.totalMinutes / activeTotalMinutes) * 1000) / 10
        : 0,
  }));

  statusBreakdown.sort((a, b) => b.totalMinutes - a.totalMinutes);

  const bottlenecks = statusBreakdown
    .filter((s) => !s.isExcludedFromBottleneck && s.totalMinutes > 0)
    .sort((a, b) => b.totalMinutes - a.totalMinutes);

  const totalReopens = list.reduce((acc, m) => acc + (m.reopenCount || 0), 0);

  return {
    mode: isCalendar ? "calendar" : "business",
    totalIssues: list.length,
    completedIssues: completed.length,
    inProgressIssues: list.length - completed.length,
    totalReopens,
    cycleTime: {
      avgMinutes: average(cycleValues),
      p50Minutes: percentile(cycleValues, 50),
      p85Minutes: percentile(cycleValues, 85),
      sampleSize: cycleValues.length,
    },
    leadTime: {
      avgMinutes: average(leadValues),
      p50Minutes: percentile(leadValues, 50),
      p85Minutes: percentile(leadValues, 85),
      sampleSize: leadValues.length,
    },
    statusBreakdown,
    bottlenecks,
    topBottleneck: bottlenecks.length > 0 ? bottlenecks[0] : null,
  };
}

/**
 * Escapes a single CSV field per RFC 4180 and neutralizes spreadsheet formula injection.
 */
export function escapeCsvCell(value) {
  let str = value === null || value === undefined ? "" : String(value);
  // Neutralize Excel/Sheets formula injection if cell starts with =, +, -, @, tab, or CR
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC 4180 CSV export of issue Time-in-Status, Cycle Time, Lead Time, and Bottleneck.
 */
export function generateCsv(issueMetricsList, { mode = "business", unit = "hours" } = {}) {
  const list = Array.isArray(issueMetricsList) ? issueMetricsList : [];
  const isCalendar = mode === "calendar";
  const timeField = isCalendar ? "calendarMinutes" : "businessMinutes";
  const cycleField = isCalendar ? "cycleTimeCalendarMinutes" : "cycleTimeBusinessMinutes";
  const leadField = isCalendar ? "leadTimeCalendarMinutes" : "leadTimeBusinessMinutes";

  // Collect all unique statuses in deterministic alphabetical order
  const statusSet = new Set();
  for (const issue of list) {
    for (const statusName of Object.keys(issue.timeInStatus || {})) {
      statusSet.add(statusName);
    }
  }
  const statuses = Array.from(statusSet).sort((a, b) => a.localeCompare(b));

  const fmtVal = (mins) => {
    if (mins === null || mins === undefined || !Number.isFinite(mins)) return "";
    if (unit === "minutes") return String(Math.round(mins * 100) / 100);
    return String(Math.round((mins / 60) * 100) / 100);
  };

  const unitLabel = unit === "minutes" ? "min" : "h";
  const modeLabel = isCalendar ? "Calendar" : "Business";

  const headers = [
    "Issue Key",
    "Summary",
    "Issue Type",
    "Current Status",
    "Assignee",
    "Completed",
    "Reopens",
    `Cycle Time (${modeLabel} ${unitLabel})`,
    `Lead Time (${modeLabel} ${unitLabel})`,
    "Bottleneck Status",
    ...statuses.map((s) => `Status: ${s} (${unitLabel})`),
  ];

  const rows = [headers.map(escapeCsvCell).join(",")];

  for (const issue of list) {
    const row = [
      issue.issueKey,
      issue.summary,
      issue.issueType,
      issue.currentStatus,
      issue.assignee,
      issue.isCompleted ? "Yes" : "No",
      issue.reopenCount,
      fmtVal(issue[cycleField]),
      fmtVal(issue[leadField]),
      issue.bottleneckStatus || "",
      ...statuses.map((s) => fmtVal(issue.timeInStatus?.[s]?.[timeField] ?? 0)),
    ];
    rows.push(row.map(escapeCsvCell).join(","));
  }

  return rows.join("\r\n");
}
