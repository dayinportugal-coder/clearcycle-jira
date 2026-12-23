import React from "react";
import { Lozenge } from "@forge/react";

export function formatMinutes(minutes: number | null | undefined, hoursPerDay = 8): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "—";
  }
  const m = Math.round(minutes);
  if (m <= 0) return "0m";
  const minsPerDay = Math.max(60, Math.round(hoursPerDay * 60));
  const days = Math.floor(m / minsPerDay);
  const rem = m % minsPerDay;
  const hours = Math.floor(rem / 60);
  const mins = rem % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (days === 0 && mins > 0) parts.push(`${mins}m`);
  return parts.length > 0 ? parts.join(" ") : "0m";
}

export function StatusLozenge({
  status,
  isBottleneck = false,
}: {
  status: string;
  isBottleneck?: boolean;
}) {
  if (isBottleneck) {
    return <Lozenge appearance="removed">{status} · Bottleneck</Lozenge>;
  }
  const lower = String(status || "").toLowerCase();
  if (lower.includes("done") || lower.includes("closed") || lower.includes("resolved")) {
    return <Lozenge appearance="success">{status}</Lozenge>;
  }
  if (lower.includes("review") || lower.includes("qa") || lower.includes("test") || lower.includes("wait")) {
    return <Lozenge appearance="moved">{status}</Lozenge>;
  }
  if (lower.includes("progress") || lower.includes("dev") || lower.includes("doing")) {
    return <Lozenge appearance="inprogress">{status}</Lozenge>;
  }
  return <Lozenge appearance="default">{status}</Lozenge>;
}
