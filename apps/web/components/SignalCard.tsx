import { SIGNAL_META, type SignalCardState } from "@/lib/types";
import { formatAddress, formatConfidence, formatTxHash } from "@/lib/format";
import { Identicon } from "./Identicon";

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

  const statusLabel = signal.revealed ? "Revealed" : signal.committed ? "Committed" : "Awaiting commit";

  return (
    <div className="flex flex-col rounded-card border border-line bg-surface shadow-card">
      <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
        <div>
          <div className="text-sm font-medium text-ink">{meta.label}</div>
          <div className="mt-0.5 text-xs text-ink-faint">{meta.description}</div>
        </div>
        <StatusPill label={statusLabel} tone={signal.revealed ? "done" : signal.committed ? "pending" : "idle"} />
      </div>

      <div className="px-4 pb-4">
        {signal.revealed && signal.vote ? (
          <div className="flex items-baseline gap-2.5">
            <span
              className={[
                "inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold",
                signal.vote === "Up" ? "bg-up/10 text-up" : "bg-down/10 text-down",
              ].join(" ")}
            >
              {signal.vote}
            </span>
            {signal.confidence !== undefined && (
              <span className="text-xs text-ink-muted">{formatConfidence(signal.confidence)} confidence</span>
            )}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-line-2 px-3 py-2.5 text-xs text-ink-faint">
            {signal.committed ? "Hash committed — hidden until reveal" : "No commitment yet"}
          </div>
        )}

        {signal.rationale && signal.revealed && (
          <p className="mt-3 border-l-2 border-line-2 pl-3 text-xs leading-relaxed text-ink-muted">
            {signal.rationale}
          </p>
        )}
      </div>

      <div className="mt-auto space-y-1 border-t border-line px-4 py-3 font-mono text-2xs text-ink-faint">
        <div className="flex items-center justify-between gap-2">
          <span>Signer</span>
          <span className="flex items-center gap-1.5">
            {signal.signerAddress && <Identicon address={signal.signerAddress} size={14} />}
            {formatAddress(signal.signerAddress)}
          </span>
        </div>
        {signal.commitTxHash && (
          <div className="flex justify-between gap-2">
            <span>Commit</span>
            <span>{formatTxHash(signal.commitTxHash)}</span>
          </div>
        )}
        {signal.revealTxHash && (
          <div className="flex justify-between gap-2">
            <span>Reveal</span>
            <span>{formatTxHash(signal.revealTxHash)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusPill({ label, tone }: { label: string; tone: "idle" | "pending" | "done" }) {
  const toneClasses = {
    idle: "text-ink-faint",
    pending: "text-live",
    done: "text-accent",
  }[tone];

  return <span className={`shrink-0 text-2xs font-medium uppercase tracking-wide ${toneClasses}`}>{label}</span>;
}
