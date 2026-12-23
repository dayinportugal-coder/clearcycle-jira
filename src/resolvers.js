import Resolver from "@forge/resolver";
import {
  computeIssueMetrics,
  computeTeamMetrics,
  generateCsv,
} from "./cycleEngine.js";
import { getProjectConfig, saveProjectConfig } from "./storage.js";
import {
  getIssueWithChangelog,
  searchProjectIssues,
  listProjects,
} from "./jiraClient.js";

const resolver = new Resolver();

resolver.define("getIssueCycleMetrics", async ({ payload, context }) => {
  const issueKey = payload?.issueKey || context?.extension?.issue?.key;
  if (!issueKey) {
    return { error: "Missing issueKey" };
  }

  const issue = await getIssueWithChangelog(issueKey);
  const projectKey = issue?.fields?.project?.key || issueKey.split("-")[0];
  const config = await getProjectConfig(projectKey);
  const mode = payload?.mode || config.defaultMode || "business";

  const metrics = computeIssueMetrics(issue, { ...config, defaultMode: mode });

  return {
    issueKey,
    projectKey,
    mode,
    config,
    metrics,
  };
});

resolver.define("getProjectCycleReport", async ({ payload, context }) => {
  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  if (!projectKey) {
    return { error: "Missing projectKey" };
  }

  const config = await getProjectConfig(projectKey);
  const mode = payload?.mode || config.defaultMode || "business";
  const issues = await searchProjectIssues(projectKey, {
    jqlFilter: payload?.jqlFilter || "",
    issueType: payload?.issueType || "ALL",
    days: payload?.days ?? 90,
    maxResults: payload?.maxResults ?? 100,
  });

  const issueMetrics = issues.map((issue) =>
    computeIssueMetrics(issue, { ...config, defaultMode: mode })
  );

  const summary = computeTeamMetrics(issueMetrics, {
    mode,
    excludedBottleneckStatuses: config.excludedBottleneckStatuses,
  });

  const csv = generateCsv(issueMetrics, { mode, unit: "hours" });

  return {
    projectKey,
    mode,
    config,
    summary,
    issues: issueMetrics,
    csv,
  };
});

resolver.define("saveProjectSettings", async ({ payload, context }) => {
  const projectKey = payload?.projectKey || context?.extension?.project?.key;
  if (!projectKey) {
    return { error: "Missing projectKey" };
  }
  const saved = await saveProjectConfig(projectKey, payload?.config || {});
  return { ok: true, config: saved };
});

resolver.define("getDashboardBottlenecks", async ({ payload }) => {
  const projects = await listProjects();
  const targetKey = payload?.projectKey || projects[0]?.key || "";
  if (!targetKey) {
    return { projects: [], projectKey: "", summary: null };
  }

  const config = await getProjectConfig(targetKey);
  const mode = payload?.mode || config.defaultMode || "business";
  const issues = await searchProjectIssues(targetKey, {
    days: payload?.days ?? 60,
    maxResults: 100,
  });

  const issueMetrics = issues.map((issue) =>
    computeIssueMetrics(issue, { ...config, defaultMode: mode })
  );
  const summary = computeTeamMetrics(issueMetrics, {
    mode,
    excludedBottleneckStatuses: config.excludedBottleneckStatuses,
  });

  return {
    projects,
    projectKey: targetKey,
    mode,
    summary,
  };
});

export const handler = resolver.getDefinitions();
