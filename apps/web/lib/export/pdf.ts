import { jsPDF } from "jspdf";
import type { WindowView } from "../types";
import { formatUnixSeconds } from "../format";

/**
 * Client-side PDF export for one window's audit record — same scope caveat
 * as csv.ts: a hackathon-appropriate convenience, not the real compliance
 * export product described in HACKATHON-STRATEGY.md's business model.
 */
export function downloadWindowPdf(window: WindowView): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const marginX = 40;
  let y = 50;
  const lineHeight = 16;

  const heading = (text: string, size = 16) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(size);
    doc.text(text, marginX, y);
    y += lineHeight + 6;
  };
  const line = (label: string, value: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`${label}: ${value}`, marginX, y);
    y += lineHeight;
  };
  const paragraph = (text: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    const wrapped = doc.splitTextToSize(text, 515);
    doc.text(wrapped, marginX, y);
    y += wrapped.length * 11 + 6;
  };

  heading("Consensa — Decision Audit Record");
  if (window.isDemo) {
    doc.setTextColor(200, 100, 0);
    doc.setFontSize(11);
    doc.text("DEMO DATA — not a real trading decision", marginX, y);
    doc.setTextColor(0, 0, 0);
    y += lineHeight + 6;
  }

  line("Window ID", window.windowId);
  line("Asset", window.asset);
  line("First commit at", formatUnixSeconds(window.firstCommitAt));
  line("Commit deadline", formatUnixSeconds(window.commitDeadline));
  line("Reveal deadline", formatUnixSeconds(window.revealDeadline));
  line("Threshold", `${window.threshold} of 3 signers`);
  line("Outcome", window.outcome);
  line("Vote tally", `${window.upVotes} Up / ${window.downVotes} Down`);
  line("Executed on DreamDEX", window.execution ? "yes" : "no");
  if (window.execution) {
    line("DreamDEX order id", window.execution.dreamdexOrderId.toString());
    line("DreamDEX tx hash", window.execution.dreamdexTxHash);
  }
  if (window.settlement) {
    line("Settlement status", window.settlement.status);
    if (window.settlement.payoutNote) paragraph(window.settlement.payoutNote);
  }

  y += 8;
  heading("Signal detail", 13);
  for (const s of window.signals) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(s.methodology.toUpperCase(), marginX, y);
    y += lineHeight;
    line("Signer", s.signerAddress ?? "unknown");
    line("Committed", s.committed ? "yes" : "no");
    line("Revealed", s.revealed ? "yes" : "no");
    if (s.revealed) line("Vote", s.vote ?? "unknown");
    if (s.confidence !== undefined) line("Confidence (demo only)", `${Math.round(s.confidence * 100)}%`);
    if (s.rationale) paragraph(`Rationale (demo only): ${s.rationale}`);
    y += 6;
  }

  doc.save(`consensa-window-${window.windowId.slice(0, 10)}.pdf`);
}
