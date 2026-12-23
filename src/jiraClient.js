import api, { route } from "@forge/api";

const ISSUE_FIELDS = [
  "summary",
  "status",
  "issuetype",
  "priority",
  "created",
  "assignee",
  "project",
];

export async function getIssueWithChangelog(issueKey) {
  const fieldsParam = ISSUE_FIELDS.join(",");
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?expand=changelog&fields=${fieldsParam}`,
    { headers: { Accept: "application/json" } }
  );
  if (!res.ok) {
    throw new Error(`Jira getIssue failed (${res.status}) for ${issueKey}`);
  }
  return res.json();
}

export async function searchProjectIssues(
  projectKey,
  { jqlFilter = "", issueType = "", days = 90, maxResults = 100 } = {}
) {
  const safeKey = String(projectKey || "").replace(/[^A-Za-z0-9_]/g, "");
  if (!safeKey) return [];

  const clauses = [`project = "${safeKey}"`];

  const numericDays = Number(days);
  if (Number.isFinite(numericDays) && numericDays > 0 && numericDays <= 730) {
    clauses.push(`updated >= -${Math.floor(numericDays)}d`);
  }

  if (issueType && issueType !== "ALL") {
    const safeType = String(issueType).replace(/["\\]/g, "");
    clauses.push(`issuetype = "${safeType}"`);
  }

  const trimmedCustom = String(jqlFilter || "").trim();
  if (trimmedCustom) {
    clauses.push(`(${trimmedCustom})`);
  }

  const jql = `${clauses.join(" AND ")} ORDER BY updated DESC`;

  const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jql,
      maxResults: Math.min(Math.max(1, Number(maxResults) || 100), 100),
      fields: ISSUE_FIELDS,
      expand: "changelog",
    }),
  });

  if (!res.ok) {
    throw new Error(`Jira search failed (${res.status}) for project ${safeKey}`);
  }
  const data = await res.json();
  return Array.isArray(data.issues) ? data.issues : [];
}

export async function listProjects() {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/project/search?maxResults=50`,
    { headers: { Accept: "application/json" } }
  );
  if (!res.ok) {
    throw new Error(`Jira listProjects failed (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data.values)
    ? data.values.map((p) => ({ id: p.id, key: p.key, name: p.name }))
    : [];
}
