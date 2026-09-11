import type { AuditLogEntry } from "@/lib/types";
import { formatUnixSeconds } from "@/lib/format";

/**
 * A real chart, not decoration: each resolved window as one segment, ordered
 * oldest-to-newest, colored by its actual outcome. This is a categorical/
 * status form (identity over a sequence), not a magnitude chart — there is
 * no meaningful "amount" to plot per window, only which of three states it
 * landed in, so a status strip is the honest form here (see the dataviz
 * skill's "choosing a form" guidance), not a bar chart pretending outcomes
 * are quantities.
 *
 * Colors are the dataviz skill's validated status palette (good/critical)
 * plus categorical slot 7 for NoConsensus — the same hexes as the rest of
 * this app's dark theme (app/globals.css), not a separate chart palette.
 * Legend is always shown (3 categories) per that skill's accessibility
 * rule; each segment carries a native title tooltip, since a full
 * crosshair layer is overkill for a single categorical row.
 */
const OUTCOME_COLOR: Record<AuditLogEntry["outcome"], string> = {
  Pending: "bg-ink-faint/30",
  Up: "bg-up",
  Down: "bg-down",
  NoConsensus: "bg-accent",
};

function outcomeColor(entry: AuditLogEntry): string {
  if (entry.outcome !== "NoConsensus") return OUTCOME_COLOR[entry.outcome];
  return entry.noConsensusReason === "split-votes" ? "bg-live" : "bg-accent";
}

export function OutcomeHistory({ entries }: { entries: AuditLogEntry[] }) {
  const ordered = [...entries].sort((a, b) => a.closedAt - b.closedAt).slice(-40);

  if (ordered.length === 0) {
    return <div className="flex h-16 items-center justify-center text-xs text-ink-faint">No resolved windows yet.</div>;
  }

  return (
    <div>
      <div className="flex h-16 items-end gap-1">
        {ordered.map((e) => (
          <div
            key={e.windowId}
            title={`${e.outcome}${e.noConsensusReason ? ` (${e.noConsensusReason.replace("-", " ")})` : ""} · ${e.upVotes}U/${e.downVotes}D · ${formatUnixSeconds(e.closedAt)}`}
            className={`w-full min-w-[3px] flex-1 rounded-t-sm transition-opacity hover:opacity-80 ${outcomeColor(e)}`}
            style={{ height: e.outcome === "NoConsensus" ? "35%" : "100%" }}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-4 text-2xs text-ink-muted">
        <Legend swatch="bg-up" label="Up" />
        <Legend swatch="bg-down" label="Down" />
        <Legend swatch="bg-accent" label="Insufficient votes" />
        <Legend swatch="bg-live" label="Split votes" />
      </div>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-2 w-2 rounded-full ${swatch}`} />
      {label}
    </span>
  );
}
