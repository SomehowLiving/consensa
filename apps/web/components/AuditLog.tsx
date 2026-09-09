import Link from "next/link";
import type { AuditLogEntry } from "@/lib/types";
import { formatTxHash, formatUnixSeconds } from "@/lib/format";
import { ArrowUpRightIcon } from "./icons";

const OUTCOME_DOT: Record<AuditLogEntry["outcome"], string> = {
  Pending: "bg-ink-faint",
  Up: "bg-up",
  Down: "bg-down",
  NoConsensus: "bg-accent",
};

export function AuditLog({ entries, isDemo }: { entries: AuditLogEntry[]; isDemo: boolean }) {
  if (entries.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-line-2 px-4 py-10 text-center text-sm text-ink-faint">
        No resolved windows yet.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="max-h-96 overflow-y-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-surface2 text-2xs font-medium uppercase tracking-wide text-ink-faint">
            <tr>
              <th className="px-4 py-2.5 font-medium">Closed</th>
              <th className="px-4 py-2.5 font-medium">Asset</th>
              <th className="px-4 py-2.5 font-medium">Outcome</th>
              <th className="px-4 py-2.5 font-medium">Tally</th>
              <th className="px-4 py-2.5 font-medium">Executed</th>
              <th className="px-4 py-2.5 font-medium">Tx</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((e) => (
              <tr key={e.windowId} className="transition-colors hover:bg-surface2/60">
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-ink-muted">
                  {formatUnixSeconds(e.closedAt)}
                </td>
                <td className="px-4 py-2.5 text-ink-muted">{e.asset}</td>
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-ink">
                    <span className={`h-1.5 w-1.5 rounded-full ${OUTCOME_DOT[e.outcome]}`} />
                    {e.outcome}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-ink-muted">
                  {e.upVotes}U / {e.downVotes}D
                </td>
                <td className="px-4 py-2.5 text-ink-muted">{e.executed ? "Yes" : "No"}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-ink-faint">{formatTxHash(e.dreamdexTxHash)}</td>
                <td className="px-4 py-2.5 text-right">
                  <Link
                    href={`/window/${e.windowId}${isDemo ? "?demo=1" : ""}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:opacity-80"
                  >
                    View
                    <ArrowUpRightIcon className="h-3 w-3" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
