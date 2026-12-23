/**
 * Calendar-hours and business-hours duration engine.
 * All timestamps are UTC epoch milliseconds; durations are returned in fractional minutes (rounded to 2 decimals).
 */

export const DEFAULT_CALENDAR = {
  id: "default",
  name: "Standard Business Hours (Mon–Fri, 09:00–18:00 UTC)",
  workdays: [1, 2, 3, 4, 5], // 0 = Sun ... 6 = Sat
  startHour: 9,
  startMinute: 0,
  endHour: 18,
  endMinute: 0,
  timezoneOffsetMinutes: 0,
  holidays: [], // YYYY-MM-DD in calendar local date
};

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

export function roundMinutes(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 0) return 0;
  return Math.round(minutes * 100) / 100;
}

export function computeCalendarMinutes(startMs, endMs) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }
  return roundMinutes((endMs - startMs) / MS_PER_MINUTE);
}

function formatUtcDateKey(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Computes exact elapsed business minutes between startMs and endMs
 * under the provided working-hours calendar.
 */
export function computeBusinessMinutes(startMs, endMs, calendar = DEFAULT_CALENDAR) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }

  const cal = { ...DEFAULT_CALENDAR, ...(calendar || {}) };
  const workdays = new Set(
    Array.isArray(cal.workdays) && cal.workdays.length > 0
      ? cal.workdays.map(Number)
      : [1, 2, 3, 4, 5]
  );
  const holidays = new Set(
    Array.isArray(cal.holidays) ? cal.holidays.map((h) => String(h).trim()) : []
  );

  const offsetMs = Number(cal.timezoneOffsetMinutes || 0) * MS_PER_MINUTE;
  const workStartMin = Number(cal.startHour ?? 9) * 60 + Number(cal.startMinute ?? 0);
  const workEndMin = Number(cal.endHour ?? 18) * 60 + Number(cal.endMinute ?? 0);

  if (workEndMin <= workStartMin) {
    return 0;
  }

  // Shift both endpoints into calendar-local wall-clock UTC space
  const localStart = startMs + offsetMs;
  const localEnd = endMs + offsetMs;

  // Midnight UTC of the starting local day
  let dayCursor = Math.floor(localStart / MS_PER_DAY) * MS_PER_DAY;
  const lastDay = Math.floor((localEnd - 1) / MS_PER_DAY) * MS_PER_DAY;

  let totalMs = 0;

  // Guard against absurdly huge spans (> 10 years)
  const maxDays = 3660;
  let daysVisited = 0;

  while (dayCursor <= lastDay && daysVisited < maxDays) {
    const d = new Date(dayCursor);
    const dow = d.getUTCDay();
    const dateKey = formatUtcDateKey(dayCursor);

    if (workdays.has(dow) && !holidays.has(dateKey)) {
      const windowStart = dayCursor + workStartMin * MS_PER_MINUTE;
      const windowEnd = dayCursor + workEndMin * MS_PER_MINUTE;
      const overlapStart = Math.max(localStart, windowStart);
      const overlapEnd = Math.min(localEnd, windowEnd);
      if (overlapEnd > overlapStart) {
        totalMs += overlapEnd - overlapStart;
      }
    }

    dayCursor += MS_PER_DAY;
    daysVisited += 1;
  }

  return roundMinutes(totalMs / MS_PER_MINUTE);
}

/**
 * Formats minutes as a compact human-readable duration (e.g. "2d 4h", "6h 30m", "45m").
 * When businessHoursPerDay is provided (default 8h for business, 24h for calendar),
 * days are scaled accordingly.
 */
export function formatDuration(minutes, { hoursPerDay = 24 } = {}) {
  const m = Math.round(Number(minutes) || 0);
  if (m <= 0) return "0m";
  const minsPerDay = Math.max(60, Math.round(hoursPerDay * 60));
  const days = Math.floor(m / minsPerDay);
  const remAfterDays = m % minsPerDay;
  const hours = Math.floor(remAfterDays / 60);
  const mins = remAfterDays % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (days === 0 && mins > 0) parts.push(`${mins}m`);
  return parts.length > 0 ? parts.join(" ") : "0m";
}
