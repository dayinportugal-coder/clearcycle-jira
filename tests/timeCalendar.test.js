import { describe, expect, it } from "vitest";
import {
  DEFAULT_CALENDAR,
  computeBusinessMinutes,
  computeCalendarMinutes,
  formatDuration,
} from "../src/timeCalendar.js";

describe("timeCalendar", () => {
  it("computes calendar minutes accurately and guards invalid ranges", () => {
    const start = Date.parse("2026-10-05T09:00:00Z");
    const end = Date.parse("2026-10-05T11:30:00Z");
    expect(computeCalendarMinutes(start, end)).toBe(150);
    expect(computeCalendarMinutes(end, start)).toBe(0);
    expect(computeCalendarMinutes(NaN, end)).toBe(0);
  });

  it("computes same-day business minutes clipped to working window", () => {
    // Monday 07:00 -> 19:30 UTC under 09:00-18:00 UTC = 9h = 540 min
    const start = Date.parse("2026-10-05T07:00:00Z");
    const end = Date.parse("2026-10-05T19:30:00Z");
    expect(computeBusinessMinutes(start, end, DEFAULT_CALENDAR)).toBe(540);
  });

  it("excludes weekends completely from business minutes", () => {
    // Friday 16:00 UTC -> Monday 11:00 UTC = 2h Fri + 2h Mon = 240 min
    const fri = Date.parse("2026-10-02T16:00:00Z");
    const mon = Date.parse("2026-10-05T11:00:00Z");
    expect(computeBusinessMinutes(fri, mon, DEFAULT_CALENDAR)).toBe(240);
    // Calendar hours across that weekend = 67h = 4020 min
    expect(computeCalendarMinutes(fri, mon)).toBe(4020);
  });

  it("excludes configured holiday dates", () => {
    // Mon 09:00 -> Wed 18:00 with Tuesday 2026-10-06 as holiday = 2 working days = 1080 min
    const start = Date.parse("2026-10-05T09:00:00Z");
    const end = Date.parse("2026-10-07T18:00:00Z");
    const cal = { ...DEFAULT_CALENDAR, holidays: ["2026-10-06"] };
    expect(computeBusinessMinutes(start, end, cal)).toBe(1080);
  });

  it("respects timezoneOffsetMinutes when evaluating local working hours", () => {
    // UTC+2 (offset +120 min): 07:00 UTC = 09:00 local, 10:00 UTC = 12:00 local => 180 min
    const cal = { ...DEFAULT_CALENDAR, timezoneOffsetMinutes: 120 };
    const start = Date.parse("2026-10-05T07:00:00Z");
    const end = Date.parse("2026-10-05T10:00:00Z");
    expect(computeBusinessMinutes(start, end, cal)).toBe(180);
  });

  it("formats durations cleanly for calendar and business day scales", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(150)).toBe("2h 30m");
    expect(formatDuration(540, { hoursPerDay: 9 })).toBe("1d");
    expect(formatDuration(1440, { hoursPerDay: 24 })).toBe("1d");
    expect(formatDuration(1560, { hoursPerDay: 24 })).toBe("1d 2h");
  });
});
