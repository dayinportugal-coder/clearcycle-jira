import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROJECT_CONFIG,
  average,
  computeIssueMetrics,
  computeTeamMetrics,
  escapeCsvCell,
  extractStatusIntervals,
  generateCsv,
  percentile,
} from "../src/cycleEngine.js";

function makeIssue({
  key = "ENG-101",
  summary = "Implement OAuth token refresh",
  issueType = "Story",
  status = "Done",
  created = "2026-10-05T09:00:00Z",
  histories = [],
} = {}) {
  return {
    key,
    fields: {
      summary,
      issuetype: { name: issueType },
      priority: { name: "High" },
      assignee: { displayName: "Ana Silva" },
      status: { name: status },
      created,
    },
    changelog: { histories },
  };
}

describe("cycleEngine", () => {
  it("handles an issue with zero status transitions", () => {
    const issue = makeIssue({
      key: "ENG-1",
      status: "Backlog",
      created: "2026-10-05T09:00:00Z",
      histories: [],
    });
    const nowMs = Date.parse("2026-10-05T13:00:00Z");
    const m = computeIssueMetrics(issue, DEFAULT_PROJECT_CONFIG, nowMs);

    expect(m.timeInStatus["Backlog"].businessMinutes).toBe(240);
    expect(m.timeInStatus["Backlog"].calendarMinutes).toBe(240);
    expect(m.timeInStatus["Backlog"].visits).toBe(1);
    expect(m.isCompleted).toBe(false);
    expect(m.cycleTimeBusinessMinutes).toBeNull();
    expect(m.leadTimeBusinessMinutes).toBe(240);
    expect(m.bottleneckStatus).toBeNull(); // Backlog is excluded from bottleneck ranking
  });

  it("sorts unsorted changelog histories and ignores non-status field changes", () => {
    const issue = makeIssue({
      key: "ENG-2",
      status: "Done",
      created: "2026-10-05T09:00:00Z",
      histories: [
        // Out of order intentionally
        {
          created: "2026-10-05T15:00:00Z",
          items: [{ field: "status", fromString: "In Review", toString: "Done" }],
        },
        {
          created: "2026-10-05T11:00:00Z",
          items: [{ field: "assignee", fromString: "A", toString: "B" }],
        },
        {
          created: "2026-10-05T10:00:00Z",
          items: [{ field: "status", fromString: "To Do", toString: "In Progress" }],
        },
        {
          created: "2026-10-05T12:00:00Z",
          items: [{ field: "status", fromString: "In Progress", toString: "In Review" }],
        },
      ],
    });

    const nowMs = Date.parse("2026-10-05T18:00:00Z");
    const { intervals } = extractStatusIntervals(issue, nowMs);
    expect(intervals.map((i) => i.status)).toEqual(["To Do", "In Progress", "In Review", "Done"]);

    const m = computeIssueMetrics(issue, DEFAULT_PROJECT_CONFIG, nowMs);
    expect(m.timeInStatus["To Do"].businessMinutes).toBe(60);
    expect(m.timeInStatus["In Progress"].businessMinutes).toBe(120);
    expect(m.timeInStatus["In Review"].businessMinutes).toBe(180);
    expect(m.cycleTimeBusinessMinutes).toBe(300); // 10:00 -> 15:00
    expect(m.leadTimeBusinessMinutes).toBe(360); // 09:00 -> 15:00
    expect(m.bottleneckStatus).toBe("In Review");
    expect(m.isCompleted).toBe(true);
    expect(m.reopenCount).toBe(0);
  });

  it("accumulates time across multi-reopen transitions and counts reopens accurately", () => {
    const issue = makeIssue({
      key: "ENG-3",
      status: "Done",
      created: "2026-10-05T09:00:00Z", // Mon 09:00
      histories: [
        {
          created: "2026-10-05T10:00:00Z",
          items: [{ field: "status", fromString: "To Do", toString: "In Progress" }],
        },
        {
          created: "2026-10-05T12:00:00Z",
          items: [{ field: "status", fromString: "In Progress", toString: "Done" }],
        },
        // Reopen #1
        {
          created: "2026-10-05T13:00:00Z",
          items: [{ field: "status", fromString: "Done", toString: "In Progress" }],
        },
        {
          created: "2026-10-05T14:30:00Z",
          items: [{ field: "status", fromString: "In Progress", toString: "QA Testing" }],
        },
        {
          created: "2026-10-05T16:30:00Z",
          items: [{ field: "status", fromString: "QA Testing", toString: "Done" }],
        },
        // Reopen #2
        {
          created: "2026-10-05T17:00:00Z",
          items: [{ field: "status", fromString: "Done", toString: "QA Testing" }],
        },
        {
          created: "2026-10-05T18:00:00Z",
          items: [{ field: "status", fromString: "QA Testing", toString: "Done" }],
        },
      ],
    });

    const nowMs = Date.parse("2026-10-06T09:00:00Z");
    const m = computeIssueMetrics(issue, DEFAULT_PROJECT_CONFIG, nowMs);

    expect(m.reopenCount).toBe(2);
    // In Progress: 10:00-12:00 (120m) + 13:00-14:30 (90m) = 210m, 2 visits
    expect(m.timeInStatus["In Progress"].businessMinutes).toBe(210);
    expect(m.timeInStatus["In Progress"].visits).toBe(2);
    // QA Testing: 14:30-16:30 (120m) + 17:00-18:00 (60m) = 180m, 2 visits
    expect(m.timeInStatus["QA Testing"].businessMinutes).toBe(180);
    expect(m.timeInStatus["QA Testing"].visits).toBe(2);
    // Cycle time: first In Progress (10:00) -> final Done entry (18:00) = 480m
    expect(m.cycleTimeBusinessMinutes).toBe(480);
    // Lead time: created (09:00) -> final Done entry (18:00) = 540m
    expect(m.leadTimeBusinessMinutes).toBe(540);
    expect(m.bottleneckStatus).toBe("In Progress");
  });

  it("distinguishes business hours from calendar hours across a weekend", () => {
    const issue = makeIssue({
      key: "ENG-4",
      status: "Done",
      created: "2026-10-02T15:00:00Z", // Friday 15:00 UTC
      histories: [
        {
          created: "2026-10-02T16:00:00Z",
          items: [{ field: "status", fromString: "Backlog", toString: "In Progress" }],
        },
        {
          created: "2026-10-05T11:00:00Z", // Monday 11:00 UTC
          items: [{ field: "status", fromString: "In Progress", toString: "Done" }],
        },
      ],
    });

    const nowMs = Date.parse("2026-10-05T12:00:00Z");
    const m = computeIssueMetrics(issue, DEFAULT_PROJECT_CONFIG, nowMs);

    // Fri 16:00-18:00 (2h) + Mon 09:00-11:00 (2h) = 4h = 240m business
    expect(m.cycleTimeBusinessMinutes).toBe(240);
    // Calendar: 67h = 4020m
    expect(m.cycleTimeCalendarMinutes).toBe(4020);
  });

  it("computes P50, P85, and averages accurately including edge cases", () => {
    expect(percentile([], 50)).toBe(0);
    expect(percentile([42], 85)).toBe(42);
    expect(percentile([10, 20, 30, 40, 50], 50)).toBe(30);
    expect(percentile([10, 20, 30, 40, 50], 85)).toBe(44);
    expect(average([10, 20, 30])).toBe(20);
    expect(average([])).toBe(0);
  });

  it("ranks team bottlenecks and calculates status share percentages", () => {
    const nowMs = Date.parse("2026-10-08T18:00:00Z");
    const issues = [
      makeIssue({
        key: "ENG-10",
        status: "Done",
        created: "2026-10-05T09:00:00Z",
        histories: [
          { created: "2026-10-05T10:00:00Z", items: [{ field: "status", fromString: "Backlog", toString: "In Progress" }] },
          { created: "2026-10-05T12:00:00Z", items: [{ field: "status", fromString: "In Progress", toString: "In Review" }] },
          { created: "2026-10-05T17:00:00Z", items: [{ field: "status", fromString: "In Review", toString: "Done" }] },
        ],
      }),
      makeIssue({
        key: "ENG-11",
        status: "Done",
        created: "2026-10-06T09:00:00Z",
        histories: [
          { created: "2026-10-06T09:30:00Z", items: [{ field: "status", fromString: "Backlog", toString: "In Progress" }] },
          { created: "2026-10-06T11:30:00Z", items: [{ field: "status", fromString: "In Progress", toString: "In Review" }] },
          { created: "2026-10-06T17:30:00Z", items: [{ field: "status", fromString: "In Review", toString: "Done" }] },
        ],
      }),
    ];

    const metrics = issues.map((i) => computeIssueMetrics(i, DEFAULT_PROJECT_CONFIG, nowMs));
    const team = computeTeamMetrics(metrics, { mode: "business" });

    expect(team.totalIssues).toBe(2);
    expect(team.completedIssues).toBe(2);
    expect(team.topBottleneck.status).toBe("In Review");
    // In Review total = 300 + 360 = 660m; In Progress total = 120 + 120 = 240m; Total active = 900m
    // In Review share = 660 / 900 = 73.3%
    expect(team.topBottleneck.activeSharePercent).toBe(73.3);
    expect(team.cycleTime.p50Minutes).toBe(450); // avg of 420 and 480
    expect(team.cycleTime.p85Minutes).toBe(471); // 420 + 0.85*(480-420) = 471
  });

  it("escapes CSV cells per RFC 4180 and neutralizes formula injection", () => {
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(escapeCsvCell("Line1\nLine2")).toBe('"Line1\nLine2"');
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+1+2")).toBe("'+1+2");
    expect(escapeCsvCell("-10")).toBe("'-10");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
  });

  it("generates complete RFC 4180 CSV with dynamic status columns", () => {
    const issue = makeIssue({
      key: "ENG-99",
      summary: 'Fix "billing", export & =formula',
      status: "Done",
      created: "2026-10-05T09:00:00Z",
      histories: [
        { created: "2026-10-05T10:00:00Z", items: [{ field: "status", fromString: "To Do", toString: "In Progress" }] },
        { created: "2026-10-05T13:00:00Z", items: [{ field: "status", fromString: "In Progress", toString: "Done" }] },
      ],
    });
    const m = computeIssueMetrics(issue, DEFAULT_PROJECT_CONFIG, Date.parse("2026-10-05T15:00:00Z"));
    const csv = generateCsv([m], { mode: "business", unit: "hours" });
    const lines = csv.split("\r\n");

    expect(lines.length).toBe(2);
    expect(lines[0]).toContain("Issue Key,Summary,Issue Type,Current Status");
    expect(lines[0]).toContain("Cycle Time (Business h)");
    expect(lines[0]).toContain("Status: In Progress (h)");
    expect(lines[1]).toContain('ENG-99,"Fix ""billing"", export & =formula"');
    expect(lines[1]).toContain(",3,4,In Progress,");
  });
});
