import Link from "next/link";
import type { ExecutionInfo, OutcomeName, SettlementInfo } from "@/lib/types";
import { formatTxHash } from "@/lib/format";

interface PositionTicketProps {
  windowId: string;
  outcome: OutcomeName;
  execution: ExecutionInfo | null;
  settlement: SettlementInfo | null;
  isDemo: boolean;
}

const SETTLEMENT_LABEL: Record<NonNullable<SettlementInfo>["status"], string> = {
  pending: "Settlement pending",
  "resolved-won": "Settled — paid out",
  "resolved-lost": "Settled — no payout",
  voided: "Voided — 0.5/0.5 refund",
  "not-applicable": "No position (no consensus)",
};

/** Appears only once `ExecutionRecorded` has fired for the window — i.e.
 * `execution` is non-null. Rendering nothing otherwise is deliberate: no
 * trade means no ticket, not a placeholder ticket. */
export function PositionTicket({ windowId, outcome, execution, settlement, isDemo }: PositionTicketProps) {
  if (!execution) return null;

  return (
    <div className="rounded-lg border border-teal-600/50 bg-teal-500/5 p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-widest text-teal-300">Position ticket</span>
        {settlement && (
          <span className="rounded bg-ink-800 px-2 py-0.5 font-mono text-[10px] text-ink-300">
            {SETTLEMENT_LABEL[settlement.status]}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="font-display text-lg text-ink-100">
            Direction: <span className={outcome === "Up" ? "text-up" : "text-down"}>{outcome}</span>
          </div>
          <div className="font-mono text-xs text-ink-400">
            DreamDEX order #{execution.dreamdexOrderId.toString()} · tx {formatTxHash(execution.dreamdexTxHash)}
          </div>
        </div>
        <Link
          href={`/window/${windowId}${isDemo ? "?demo=1" : ""}`}
          className="rounded border border-ink-600 px-3 py-1.5 font-mono text-xs text-ink-200 transition hover:border-teal-500 hover:text-teal-200"
        >
          View audit trail →
        </Link>
      </div>
      {settlement?.payoutNote && <p className="mt-2 text-xs text-ink-400">{settlement.payoutNote}</p>}
    </div>
  );
}
