import React, { useCallback, useEffect, useState } from "react";
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from "@forge/react";
import { invoke } from "@forge/bridge";
import { formatMinutes, StatusLozenge } from "./shared";

interface GadgetPayload {
  projectKey: string;
  mode: "business" | "calendar";
  summary: {
    totalIssues: number;
    completedIssues: number;
    cycleTime: { avgMinutes: number; p50Minutes: number; p85Minutes: number };
    leadTime: { avgMinutes: number; p50Minutes: number; p85Minutes: number };
    bottlenecks: Array<{
      status: string;
      avgMinutes: number;
      p85Minutes: number;
      activeSharePercent: number;
    }>;
    topBottleneck: {
      status: string;
      activeSharePercent: number;
      p85Minutes: number;
    } | null;
  } | null;
}

function DashboardGadgetApp() {
  const [data, setData] = useState<GadgetPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = (await invoke("getDashboardBottlenecks", { days: 60 })) as GadgetPayload;
      setData(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Loading bottlenecks...</Text>
      </Inline>
    );
  }

  if (error || !data?.summary) {
    return (
      <SectionMessage appearance="information" title="ClearCycle Bottlenecks">
        <Text>{error || "No project issues available yet."}</Text>
      </SectionMessage>
    );
  }

  const s = data.summary;
  const hoursPerDay = data.mode === "calendar" ? 24 : 9;

  return (
    <Stack space="space.150">
      <Inline spread="space-between" alignBlock="center">
        <Heading as="h4">ClearCycle · {data.projectKey}</Heading>
        <Button appearance="subtle" onClick={load}>
          Refresh
        </Button>
      </Inline>

      <Inline space="space.150">
        <Box padding="space.100" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.025">
            <Text>P50 Cycle</Text>
            <Heading as="h4">{formatMinutes(s.cycleTime.p50Minutes, hoursPerDay)}</Heading>
          </Stack>
        </Box>
        <Box padding="space.100" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.025">
            <Text>P85 Cycle</Text>
            <Heading as="h4">{formatMinutes(s.cycleTime.p85Minutes, hoursPerDay)}</Heading>
          </Stack>
        </Box>
        <Box padding="space.100" backgroundColor="color.background.neutral.subtle">
          <Stack space="space.025">
            <Text>Avg Lead</Text>
            <Heading as="h4">{formatMinutes(s.leadTime.avgMinutes, hoursPerDay)}</Heading>
          </Stack>
        </Box>
      </Inline>

      <Stack space="space.075">
        <Heading as="h5">Top Slowest Statuses</Heading>
        {s.bottlenecks.slice(0, 4).map((b, idx) => (
          <Inline key={b.status} spread="space-between" alignBlock="center">
            <StatusLozenge status={b.status} isBottleneck={idx === 0} />
            <Text>
              {b.activeSharePercent}% · P85 {formatMinutes(b.p85Minutes, hoursPerDay)}
            </Text>
          </Inline>
        ))}
      </Stack>
    </Stack>
  );
}

ForgeReconciler.render(<DashboardGadgetApp />);
