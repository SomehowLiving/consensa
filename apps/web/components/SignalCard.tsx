import { SIGNAL_META, type SignalCardState } from "@/lib/types";
import { formatAddress, formatConfidence, formatTxHash } from "@/lib/format";

interface SignalCardProps {
  signal: SignalCardState;
}

/**
 * Renders exactly what the trust model allows us to honestly show:
 * - Not committed yet: "awaiting commit"
 * - Committed, not revealed: "committed" ONLY — a commit hash is a
 *   keccak256 digest, not human-meaningful, and decoding it is impossible
 *   by design until reveal. Showing anything more here would fake
 *   transparency the system deliberately doesn't have yet.
 * - Revealed: the actual vote.
 */
export function SignalCard({ signal }: SignalCardProps) {
  const meta = SIGNAL_META[signal.methodology];

  const statusLabel = signal.revealed
    ? "Revealed"
    : signal.committed
    ? "Committed — hidden until reveal"
    : "Awaiting commit";

  const statusColor = signal.revealed ? "text-teal-300" : signal.committed ? "text-amber-400" : "text-ink-400";

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-ink-700 bg-ink-900/80 p-4 shadow-panel">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-display text-lg text-ink-100">{meta.label}</div>
          <div className="text-xs text-ink-400">{meta.description}</div>
        </div>
        <span className={`shrink-0 font-mono text-[10px] uppercase tracking-wide ${statusColor}`}>{statusLabel}</span>
      </div>

      <div className="flex items-baseline gap-2">
        {signal.revealed && signal.vote ? (
          <span
            className={[
              "rounded px-3 py-1 font-mono text-sm font-bold uppercase tracking-wide",
              signal.vote === "Up" ? "bg-up/15 text-up" : "bg-down/15 text-down",
            ].join(" ")}
          >
            {signal.vote}
          </span>
        ) : (
          <span className="rounded border border-dashed border-ink-600 px-3 py-1 font-mono text-sm text-ink-500">
            {signal.committed ? "hash committed — not yet human-readable" : "no commitment yet"}
          </span>
        )}
        {signal.confidence !== undefined && signal.revealed && (
          <span className="font-mono text-xs text-ink-400">confidence {formatConfidence(signal.confidence)}</span>
        )}
      </div>

      {signal.rationale && signal.revealed && (
        <p className="text-xs italic leading-snug text-ink-300">&ldquo;{signal.rationale}&rdquo;</p>
      )}

      <div className="mt-auto space-y-1 border-t border-ink-800 pt-2 font-mono text-[10px] text-ink-500">
        <div>signer: {formatAddress(signal.signerAddress)}</div>
        {signal.commitTxHash && <div>commit tx: {formatTxHash(signal.commitTxHash)}</div>}
        {signal.revealTxHash && <div>reveal tx: {formatTxHash(signal.revealTxHash)}</div>}
      </div>
    </div>
  );
}
