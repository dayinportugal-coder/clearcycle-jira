import React, { useCallback, useEffect, useState } from "react";
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Toggle,
  useProductContext,
} from "@forge/react";
import { invoke } from "@forge/bridge";
import { formatMinutes, StatusLozenge } from "./shared";

interface StatusEntry {
  status: string;
  calendarMinutes: number;
  businessMinutes: number;
  visits: number;
}

interface IssueMetrics {
  issueKey: string;
  currentStatus: string;
  isCompleted: boolean;
  reopenCount: number;
  cycleTimeCalendarMinutes: number | null;
  cycleTimeBusinessMinutes: number | null;
  leadTimeCalendarMinutes: number;
  leadTimeBusinessMinutes: number;
  bottleneckStatus: string | null;
  timeInStatus: Record<string, StatusEntry>;
}

interface IssuePayload {
  issueKey: string;
  projectKey: string;
  mode: "business" | "calendar";
  metrics: IssueMetrics;
  error?: string;
}

function IssueContextApp() {
  const context = useProductContext();
  const issueKey =
    (context?.extension as { issue?: { key?: string } } | undefined)?.issue?.key ?? "";

  const [mode, setMode] = useState<"business" | "calendar">("business");
  const [data, setData] = useState<IssuePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (selectedMode: "business" | "calendar") => {
      if (!issueKey) return;
      setLoading(true);
      setError(null);
      try {
        const res = (await invoke("getIssueCycleMetrics", {
          issueKey,
          mode: selectedMode,
        })) as IssuePayload;
        if (res?.error) setError(res.error);
        else setData(res);
      } catch (e) {
        setError(String(e));
      } finally {
        setLoading(false);
      }
    },
    [issueKey]
  );

  useEffect(() => {
    load(mode);
  }, [load, mode]);

  if (loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Calculating time in status...</Text>
      </Inline>
    );
  }

  if (error || !data?.metrics) {
    return (
      <SectionMessage appearance="error" title="Could not load ClearCycle metrics">
        <Text>{error || "No data returned."}</Text>
      </SectionMessage>
    );
  }

  const m = data.metrics;
  const isCalendar = mode === "calendar";
  const hoursPerDay = isCalendar ? 24 : 9;
  const cycleMin = isCalendar ? m.cycleTimeCalendarMinutes : m.cycleTimeBusinessMinutes;
  const leadMin = isCalendar ? m.leadTimeCalendarMinutes : m.leadTimeBusinessMinutes;

  const entries = Object.values(m.timeInStatus || {}).sort((a, b) => {
    const av = isCalendar ? a.calendarMinutes : a.businessMinutes;
    const bv = isCalendar ? b.calendarMinutes : b.businessMinutes;
    return bv - av;
  });

  return (
    <Stack space="space.150">
      <Inline spread="space-between" alignBlock="center">
        <Heading as="h4">Cycle &amp; Status Time</Heading>
        <Inline space="space.100" alignBlock="center">
          <Text>{isCalendar ? "Calendar" : "Business"}</Text>
          <Toggle
            isChecked={!isCalendar}
            onChange={() => setMode(isCalendar ? "business" : "calendar")}
          />
          <Button appearance="subtle" onClick={() => load(mode)}>
            Refresh
          </Button>
        </Inline>
      </Inline>

      <Box padding="space.150" backgroundColor="color.background.neutral.subtle">
        <Stack space="space.075">
          <Inline spread="space-between">
            <Text>Cycle Time</Text>
            <Text>{formatMinutes(cycleMin, hoursPerDay)}</Text>
          </Inline>
          <Inline spread="space-between">
            <Text>Lead Time</Text>
            <Text>{formatMinutes(leadMin, hoursPerDay)}</Text>
          </Inline>
          <Inline spread="space-between">
            <Text>Reopens</Text>
            <Lozenge appearance={m.reopenCount > 0 ? "moved" : "default"}>
              {String(m.reopenCount)}
            </Lozenge>
          </Inline>
        </Stack>
      </Box>

      <Stack space="space.075">
        <Heading as="h5">Time per Status</Heading>
        {entries.map((entry) => {
          const mins = isCalendar ? entry.calendarMinutes : entry.businessMinutes;
          const isBottleneck = m.bottleneckStatus === entry.status;
          return (
            <Inline key={entry.status} spread="space-between" alignBlock="center">
              <StatusLozenge status={entry.status} isBottleneck={isBottleneck} />
              <Text>
                {formatMinutes(mins, hoursPerDay)}
                {entry.visits > 1 ? ` (${entry.visits}x)` : ""}
              </Text>
            </Inline>
          );
        })}
      </Stack>
    </Stack>
  );
}

ForgeReconciler.render(<IssueContextApp />);
