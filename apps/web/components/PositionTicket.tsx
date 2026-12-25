import Link from "next/link";
import type { ExecutionInfo, OutcomeName, SettlementInfo } from "@/lib/types";
import { formatTxHash } from "@/lib/format";
import { ArrowUpRightIcon } from "./icons";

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
    <div className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-2xs font-medium uppercase tracking-wide text-ink-faint">Position ticket</span>
        {settlement && (
          <span className="rounded-full bg-surface2 px-2.5 py-1 text-2xs text-ink-muted">
            {SETTLEMENT_LABEL[settlement.status]}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-base font-medium text-ink">
            Direction <span className={outcome === "Up" ? "text-up" : "text-down"}>{outcome}</span>
          </div>
          <div className="mt-0.5 font-mono text-2xs text-ink-faint">
            DreamDEX order #{execution.dreamdexOrderId.toString()} · {formatTxHash(execution.dreamdexTxHash)}
          </div>
        </div>
        <Link
          href={`/window?id=${windowId}${isDemo ? "&demo=1" : ""}`}
          className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-2 hover:text-ink"
        >
          View audit trail
          <ArrowUpRightIcon className="h-3 w-3" />
        </Link>
      </div>
      {settlement?.payoutNote && <p className="mt-3 text-xs text-ink-muted">{settlement.payoutNote}</p>}
    </div>
  );
}
