import Link from "next/link";
import type { AuditLogEntry } from "@/lib/types";
import { formatTxHash, formatUnixSeconds } from "@/lib/format";

const OUTCOME_DOT: Record<AuditLogEntry["outcome"], string> = {
  Pending: "bg-ink-500",
  Up: "bg-up",
  Down: "bg-down",
  NoConsensus: "bg-teal-400",
};

export function AuditLog({ entries, isDemo }: { entries: AuditLogEntry[]; isDemo: boolean }) {
  if (entries.length === 0) {
    return <p className="text-sm text-ink-500">No resolved windows yet.</p>;
  }

  return (
    <div className="max-h-96 overflow-y-auto rounded-lg border border-ink-700">
      <table className="w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 bg-ink-900 font-mono uppercase tracking-wide text-ink-500">
          <tr>
            <th className="px-3 py-2">Closed</th>
            <th className="px-3 py-2">Asset</th>
            <th className="px-3 py-2">Outcome</th>
            <th className="px-3 py-2">Tally</th>
            <th className="px-3 py-2">Executed</th>
            <th className="px-3 py-2">Tx</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-800">
          {entries.map((e) => (
            <tr key={e.windowId} className="transition hover:bg-ink-900/60">
              <td className="whitespace-nowrap px-3 py-2 font-mono text-ink-300">{formatUnixSeconds(e.closedAt)}</td>
              <td className="px-3 py-2 text-ink-300">{e.asset}</td>
              <td className="px-3 py-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className={`h-1.5 w-1.5 rounded-full ${OUTCOME_DOT[e.outcome]}`} />
                  {e.outcome}
                </span>
              </td>
              <td className="whitespace-nowrap px-3 py-2 font-mono text-ink-400">
                {e.upVotes}U / {e.downVotes}D
              </td>
              <td className="px-3 py-2 text-ink-400">{e.executed ? "yes" : "no"}</td>
              <td className="px-3 py-2 font-mono text-ink-500">{formatTxHash(e.dreamdexTxHash)}</td>
              <td className="px-3 py-2 text-right">
                <Link
                  href={`/window/${e.windowId}${isDemo ? "?demo=1" : ""}`}
                  className="font-mono text-teal-400 hover:text-teal-300"
                >
                  detail →
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
