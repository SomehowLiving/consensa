"use client";

import { useMemo } from "react";
import { useChainAuditLog } from "@/lib/hooks/useChainAuditLog";

/** The one part of this page that's live rather than static prose — reads
 * the real resolved-window count from chain instead of hardcoding a number
 * that would go stale the moment another window resolves. */
export function VerificationStats() {
  const auditQuery = useChainAuditLog();
  const stats = useMemo(() => {
    const entries = auditQuery.data ?? [];
    return { total: entries.length, executed: entries.filter((e) => e.executed).length };
  }, [auditQuery.data]);

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Stat value={auditQuery.isLoading ? "…" : String(stats.total)} label="Windows resolved on-chain" />
      <Stat value={auditQuery.isLoading ? "…" : String(stats.executed)} label="Trades correctly executed" />
      <Stat value="14 / 14" label="Contract tests passing" />
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-card border border-line/70 bg-surface/70 p-4">
      <div className="font-mono text-xl font-medium tabular-nums text-ink">{value}</div>
      <div className="mt-1 text-2xs text-ink-muted">{label}</div>
    </div>
  );
}
