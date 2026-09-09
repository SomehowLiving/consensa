import type { WindowView } from "../types";
import { formatUnixSeconds } from "../format";

/**
 * Client-side CSV export for one window's audit record. Per phases.md
 * Phase 3 scope, a real backend export endpoint is explicitly out of scope
 * for the hackathon build — this is a browser-only convenience, not a
 * compliance-grade pipeline (see docs/frontend.md "Testing strategy" /
 * "Future extension points" for what a real B2B export product would need).
 */
export function windowToCsv(window: WindowView): string {
  const rows: string[][] = [
    ["Consensa audit export" + (window.isDemo ? " (DEMO DATA)" : "")],
    [],
    ["Window ID", window.windowId],
    ["Asset", window.asset],
    ["First commit at", formatUnixSeconds(window.firstCommitAt)],
    ["Commit deadline", formatUnixSeconds(window.commitDeadline)],
    ["Reveal deadline", formatUnixSeconds(window.revealDeadline)],
    ["Threshold", `${window.threshold} of 3`],
    ["Outcome", window.outcome],
    ["Up votes", String(window.upVotes)],
    ["Down votes", String(window.downVotes)],
    ["Executed", window.execution ? "yes" : "no"],
    ["DreamDEX order id", window.execution ? window.execution.dreamdexOrderId.toString() : ""],
    ["DreamDEX tx hash", window.execution ? window.execution.dreamdexTxHash : ""],
    ["Settlement status", window.settlement?.status ?? ""],
    ["Settlement note", window.settlement?.payoutNote ?? ""],
    [],
    ["Signal", "Signer address", "Committed", "Revealed", "Vote", "Confidence", "Rationale"],
    ...window.signals.map((s) => [
      s.methodology,
      s.signerAddress ?? "",
      s.committed ? "yes" : "no",
      s.revealed ? "yes" : "no",
      s.vote ?? "",
      s.confidence !== undefined ? `${Math.round(s.confidence * 100)}%` : "",
      s.rationale ?? "",
    ]),
  ];

  return rows
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
