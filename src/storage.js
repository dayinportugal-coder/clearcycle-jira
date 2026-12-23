import { kvs } from "@forge/kvs";
import { DEFAULT_PROJECT_CONFIG } from "./cycleEngine.js";
import { DEFAULT_CALENDAR } from "./timeCalendar.js";

const projectConfigKey = (projectKey) =>
  `clearcycle:project:${String(projectKey || "").trim().toUpperCase()}`;

const KEY_SAVED_PROJECTS = "clearcycle:projects";

export async function getProjectConfig(projectKey) {
  const upper = String(projectKey || "").trim().toUpperCase();
  if (!upper) {
    return { ...DEFAULT_PROJECT_CONFIG, calendar: { ...DEFAULT_CALENDAR } };
  }

  const stored = await kvs.get(projectConfigKey(upper));
  if (stored && typeof stored === "object") {
    return {
      ...DEFAULT_PROJECT_CONFIG,
      ...stored,
      projectKey: upper,
      calendar: {
        ...DEFAULT_CALENDAR,
        ...(stored.calendar || {}),
      },
    };
  }

  return {
    ...DEFAULT_PROJECT_CONFIG,
    projectKey: upper,
    calendar: { ...DEFAULT_CALENDAR },
  };
}

export async function saveProjectConfig(projectKey, updates) {
  const upper = String(projectKey || "").trim().toUpperCase();
  if (!upper) {
    throw new Error("projectKey is required");
  }

  const current = await getProjectConfig(upper);
  const next = {
    ...current,
    ...updates,
    projectKey: upper,
    cycleStartStatuses: Array.isArray(updates?.cycleStartStatuses)
      ? updates.cycleStartStatuses.map((s) => String(s).trim()).filter(Boolean)
      : current.cycleStartStatuses,
    cycleEndStatuses: Array.isArray(updates?.cycleEndStatuses)
      ? updates.cycleEndStatuses.map((s) => String(s).trim()).filter(Boolean)
      : current.cycleEndStatuses,
    excludedBottleneckStatuses: Array.isArray(updates?.excludedBottleneckStatuses)
      ? updates.excludedBottleneckStatuses.map((s) => String(s).trim()).filter(Boolean)
      : current.excludedBottleneckStatuses,
    defaultMode: updates?.defaultMode === "calendar" ? "calendar" : "business",
    calendar: {
      ...DEFAULT_CALENDAR,
      ...(current.calendar || {}),
      ...(updates?.calendar || {}),
      workdays: Array.isArray(updates?.calendar?.workdays)
        ? updates.calendar.workdays.map(Number)
        : current.calendar.workdays,
      holidays: Array.isArray(updates?.calendar?.holidays)
        ? updates.calendar.holidays.map((h) => String(h).trim()).filter(Boolean)
        : current.calendar.holidays,
    },
  };

  await kvs.set(projectConfigKey(upper), next);

  const known = (await kvs.get(KEY_SAVED_PROJECTS)) || [];
  if (Array.isArray(known) && !known.includes(upper)) {
    await kvs.set(KEY_SAVED_PROJECTS, [...known, upper]);
  }

  return next;
}
