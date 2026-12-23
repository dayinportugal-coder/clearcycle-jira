import React, { useCallback, useEffect, useState } from "react";
import ForgeReconciler, {
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
  Toggle,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";
import { formatMinutes, StatusLozenge } from "./shared";

interface StatusSummary {
  status: string;
  issueCount: number;
  totalVisits: number;
  totalMinutes: number;
  avgMinutes: number;
  p50Minutes: number;
  p85Minutes: number;
  activeSharePercent: number;
  isExcludedFromBottleneck: boolean;
}

interface TeamSummary {
  mode: "business" | "calendar";
  totalIssues: number;
  completedIssues: number;
  inProgressIssues: number;
  totalReopens: number;
  cycleTime: { avgMinutes: number; p50Minutes: number; p85Minutes: number; sampleSize: number };
  leadTime: { avgMinutes: number; p50Minutes: number; p85Minutes: number; sampleSize: number };
  statusBreakdown: StatusSummary[];
  bottlenecks: StatusSummary[];
  topBottleneck: StatusSummary | null;
}

interface IssueRow {
  issueKey: string;
  summary: string;
  issueType: string;
  currentStatus: string;
  assignee: string;
  isCompleted: boolean;
  reopenCount: number;
  cycleTimeBusinessMinutes: number | null;
  cycleTimeCalendarMinutes: number | null;
  leadTimeBusinessMinutes: number;
  leadTimeCalendarMinutes: number;
  bottleneckStatus: string | null;
}

interface ProjectConfig {
  projectKey: string;
  cycleStartStatuses: string[];
  cycleEndStatuses: string[];
  excludedBottleneckStatuses: string[];
  defaultMode: "business" | "calendar";
  calendar: {
    startHour: number;
    endHour: number;
    timezoneOffsetMinutes: number;
    holidays: string[];
  };
}

interface ReportPayload {
  projectKey: string;
  mode: "business" | "calendar";
  config: ProjectConfig;
  summary: TeamSummary;
  issues: IssueRow[];
  csv: string;
  error?: string;
}

function ProjectPageApp() {
  const context = useProductContext();
  const projectKey =
    (context?.extension as { project?: { key?: string } } | undefined)?.project?.key ?? "";

  const [mode, setMode] = useState<"business" | "calendar">("business");
  const [jqlFilter, setJqlFilter] = useState("");
  const [issueType, setIssueType] = useState("ALL");
  const [days, setDays] = useState("90");
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Settings form fields
  const [startStatusesInput, setStartStatusesInput] = useState("In Progress, In Development");
  const [endStatusesInput, setEndStatusesInput] = useState("Done, Closed, Resolved");
  const [excludedInput, setExcludedInput] = useState("Backlog, To Do, Open, Done, Closed, Resolved");
  const [holidaysInput, setHolidaysInput] = useState("");

  const load = useCallback(async () => {
    if (!projectKey) return;
    setLoading(true);
    setError(null);
    try {
      const res = (await invoke("getProjectCycleReport", {
        projectKey,
        mode,
        jqlFilter,
        issueType,
        days: Number(days) || 90,
      })) as ReportPayload;
      if (res?.error) {
        setError(res.error);
      } else {
        setData(res);
        if (res.config) {
          setStartStatusesInput((res.config.cycleStartStatuses || []).join(", "));
          setEndStatusesInput((res.config.cycleEndStatuses || []).join(", "));
          setExcludedInput((res.config.excludedBottleneckStatuses || []).join(", "));
          setHolidaysInput((res.config.calendar?.holidays || []).join(", "));
        }
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [projectKey, mode, jqlFilter, issueType, days]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveSettings = async () => {
    setSaving(true);
    setSaveMsg(null);
    try {
      const splitList = (raw: string) =>
        raw
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      await invoke("saveProjectSettings", {
        projectKey,
        config: {
          defaultMode: mode,
          cycleStartStatuses: splitList(startStatusesInput),
          cycleEndStatuses: splitList(endStatusesInput),
          excludedBottleneckStatuses: splitList(excludedInput),
          calendar: {
            ...(data?.config?.calendar || {}),
            holidays: splitList(holidaysInput),
          },
        },
      });
      setSaveMsg("Settings saved to Forge Storage.");
      await load();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="medium" />
        <Text>Loading ClearCycle report for {projectKey}...</Text>
      </Inline>
    );
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Could not load ClearCycle report">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  const summary = data?.summary;
  const issues = data?.issues ?? [];
  const isCalendar = mode === "calendar";
  const hoursPerDay = isCalendar ? 24 : 9;

  const issueRows = issues.map((item) => ({
    key: item.issueKey,
    cells: [
      { key: "key", content: item.issueKey },
      { key: "summary", content: item.summary },
      { key: "type", content: item.issueType },
      { key: "status", content: <StatusLozenge status={item.currentStatus} /> },
      {
        key: "cycle",
        content: formatMinutes(
          isCalendar ? item.cycleTimeCalendarMinutes : item.cycleTimeBusinessMinutes,
          hoursPerDay
        ),
      },
      {
        key: "lead",
        content: formatMinutes(
          isCalendar ? item.leadTimeCalendarMinutes : item.leadTimeBusinessMinutes,
          hoursPerDay
        ),
      },
      {
        key: "bottleneck",
        content: item.bottleneckStatus ? (
          <StatusLozenge status={item.bottleneckStatus} isBottleneck />
        ) : (
          "—"
        ),
      },
      { key: "reopens", content: String(item.reopenCount) },
    ],
  }));

  const statusRows = (summary?.statusBreakdown ?? []).map((st) => ({
    key: st.status,
    cells: [
      {
        key: "status",
        content: (
          <StatusLozenge
            status={st.status}
            isBottleneck={summary?.topBottleneck?.status === st.status}
          />
        ),
      },
      { key: "issues", content: String(st.issueCount) },
      { key: "avg", content: formatMinutes(st.avgMinutes, hoursPerDay) },
      { key: "p50", content: formatMinutes(st.p50Minutes, hoursPerDay) },
      { key: "p85", content: formatMinutes(st.p85Minutes, hoursPerDay) },
      { key: "share", content: st.isExcludedFromBottleneck ? "Excluded" : `${st.activeSharePercent}%` },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Stack space="space.050">
          <Heading as="h2">ClearCycle — {projectKey}</Heading>
          <Text>
            Time in Status, Cycle Time, Lead Time &amp; Workflow Bottlenecks (100% Runs on Atlassian)
          </Text>
        </Stack>
        <Inline space="space.100" alignBlock="center">
          <Text>{isCalendar ? "Calendar Hours" : "Business Hours"}</Text>
          <Toggle
            isChecked={!isCalendar}
            onChange={() => setMode(isCalendar ? "business" : "calendar")}
          />
          <Button appearance="primary" onClick={load}>
            Refresh
          </Button>
        </Inline>
      </Inline>

      {summary?.topBottleneck ? (
        <SectionMessage appearance="warning" title="Top Workflow Bottleneck">
          <Text>
            {summary.topBottleneck.status} accounts for {summary.topBottleneck.activeSharePercent}% of active flow time
            (P50: {formatMinutes(summary.topBottleneck.p50Minutes, hoursPerDay)}, P85:{" "}
            {formatMinutes(summary.topBottleneck.p85Minutes, hoursPerDay)}).
          </Text>
        </SectionMessage>
      ) : null}

      <Inline space="space.150">
        <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.050">
            <Text>P50 Cycle Time</Text>
            <Heading as="h3">{formatMinutes(summary?.cycleTime.p50Minutes, hoursPerDay)}</Heading>
          </Stack>
        </Box>
        <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.050">
            <Text>P85 Cycle Time</Text>
            <Heading as="h3">{formatMinutes(summary?.cycleTime.p85Minutes, hoursPerDay)}</Heading>
          </Stack>
        </Box>
        <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.050">
            <Text>Avg Lead Time</Text>
            <Heading as="h3">{formatMinutes(summary?.leadTime.avgMinutes, hoursPerDay)}</Heading>
          </Stack>
        </Box>
        <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.050">
            <Text>Issues Analyzed</Text>
            <Heading as="h3">
              {String(summary?.totalIssues ?? 0)} ({String(summary?.completedIssues ?? 0)} done)
            </Heading>
          </Stack>
        </Box>
      </Inline>

      <Inline space="space.100" alignBlock="end">
        <Textfield
          name="jqlFilter"
          placeholder="Optional JQL filter (e.g. priority = High)"
          value={jqlFilter}
          onChange={(e) => setJqlFilter(e.target.value)}
        />
        <Textfield
          name="issueType"
          placeholder="Issue Type or ALL"
          value={issueType}
          onChange={(e) => setIssueType(e.target.value)}
        />
        <Textfield
          name="days"
          placeholder="Days (e.g. 90)"
          value={days}
          onChange={(e) => setDays(e.target.value)}
        />
        <Button onClick={load}>Apply Filters</Button>
      </Inline>

      <Tabs id="clearcycle-tabs">
        <TabList>
          <Tab>Issues ({issues.length})</Tab>
          <Tab>Status Breakdown ({statusRows.length})</Tab>
          <Tab>CSV Export</Tab>
          <Tab>Settings</Tab>
        </TabList>

        <TabPanel>
          <DynamicTable
            head={{
              cells: [
                { key: "key", content: "Key" },
                { key: "summary", content: "Summary" },
                { key: "type", content: "Type" },
                { key: "status", content: "Status" },
                { key: "cycle", content: "Cycle Time" },
                { key: "lead", content: "Lead Time" },
                { key: "bottleneck", content: "Bottleneck" },
                { key: "reopens", content: "Reopens" },
              ],
            }}
            rows={issueRows}
            rowsPerPage={15}
            emptyView={<Text>No issues matched your filter.</Text>}
          />
        </TabPanel>

        <TabPanel>
          <DynamicTable
            head={{
              cells: [
                { key: "status", content: "Status" },
                { key: "issues", content: "Issues" },
                { key: "avg", content: "Average" },
                { key: "p50", content: "P50 (Median)" },
                { key: "p85", content: "P85" },
                { key: "share", content: "Active Share" },
              ],
            }}
            rows={statusRows}
            emptyView={<Text>No status transitions found.</Text>}
          />
        </TabPanel>

        <TabPanel>
          <Stack space="space.100">
            <Text>
              RFC 4180 CSV export ({isCalendar ? "Calendar" : "Business"} hours) — copy or save directly to a .csv file:
            </Text>
            <TextArea
              name="csvOutput"
              value={data?.csv || ""}
              isReadOnly
              minimumRows={10}
            />
          </Stack>
        </TabPanel>

        <TabPanel>
          <Stack space="space.150">
            {saveMsg ? (
              <SectionMessage appearance="success">
                <Text>{saveMsg}</Text>
              </SectionMessage>
            ) : null}
            <Stack space="space.050">
              <Text>Cycle Start Statuses (comma-separated)</Text>
              <Textfield
                name="startStatuses"
                value={startStatusesInput}
                onChange={(e) => setStartStatusesInput(e.target.value)}
              />
            </Stack>
            <Stack space="space.050">
              <Text>Cycle End / Done Statuses (comma-separated)</Text>
              <Textfield
                name="endStatuses"
                value={endStatusesInput}
                onChange={(e) => setEndStatusesInput(e.target.value)}
              />
            </Stack>
            <Stack space="space.050">
              <Text>Statuses Excluded from Bottleneck Ranking</Text>
              <Textfield
                name="excludedStatuses"
                value={excludedInput}
                onChange={(e) => setExcludedInput(e.target.value)}
              />
            </Stack>
            <Stack space="space.050">
              <Text>Company Holidays (YYYY-MM-DD, comma-separated)</Text>
              <Textfield
                name="holidays"
                placeholder="2026-01-01, 2026-05-01"
                value={holidaysInput}
                onChange={(e) => setHolidaysInput(e.target.value)}
              />
            </Stack>
            <Inline>
              <Button appearance="primary" onClick={handleSaveSettings} isDisabled={saving}>
                {saving ? "Saving..." : "Save Project Settings"}
              </Button>
            </Inline>
          </Stack>
        </TabPanel>
      </Tabs>
    </Stack>
  );
}

ForgeReconciler.render(<ProjectPageApp />);
