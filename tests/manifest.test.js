import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const rootDir = path.resolve(import.meta.dirname, "..");

describe("manifest.yml validation", () => {
  const raw = fs.readFileSync(path.join(rootDir, "manifest.yml"), "utf8");

  it("declares Runs-on-Atlassian native UI Kit modules and nodejs24.x runtime", () => {
    expect(raw).toContain("jira:issueContext:");
    expect(raw).toContain("jira:projectPage:");
    expect(raw).toContain("jira:dashboardGadget:");
    expect(raw).toContain("render: native");
    expect(raw).toContain("name: nodejs24.x");
    expect(raw).toContain("enabled: true");
  });

  it("requests only minimal read-only Jira scopes plus storage:app (zero external egress)", () => {
    expect(raw).toContain("- read:jira-work");
    expect(raw).toContain("- storage:app");
    expect(raw).not.toContain("write:jira-work");
    expect(raw).not.toContain("external:");
    expect(raw).not.toContain("fetch:");
  });

  it("points all resource paths to existing files or directories", () => {
    const pathMatches = [...raw.matchAll(/path:\s*([^\s#]+)/g)].map((m) => m[1]);
    expect(pathMatches.length).toBeGreaterThanOrEqual(4);
    for (const rel of pathMatches) {
      expect(fs.existsSync(path.join(rootDir, rel))).toBe(true);
    }
  });
});
