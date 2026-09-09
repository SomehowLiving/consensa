import type { OutcomeName } from "@/lib/types";

interface ConsensusBadgeProps {
  outcome: OutcomeName;
  upVotes: number;
  downVotes: number;
  threshold: number;
}

const OUTCOME_STYLE: Record<OutcomeName, { label: string; classes: string; sub: string }> = {
  Pending: {
    label: "Awaiting consensus",
    classes: "border-line bg-surface2 text-ink-muted",
    sub: "Vote in progress — resolves once threshold is met.",
  },
  Up: {
    label: "Consensus: Up",
    classes: "border-up/25 bg-up/[0.06] text-up",
    sub: "Threshold met — trade fires on Up.",
  },
  Down: {
    label: "Consensus: Down",
    classes: "border-down/25 bg-down/[0.06] text-down",
    sub: "Threshold met — trade fires on Down.",
  },
  NoConsensus: {
    label: "No consensus",
    classes: "border-accent/25 bg-accent/[0.06] text-accent",
    sub: "Threshold not met — no trade. This is the system working correctly, not an error.",
  },
};

export function ConsensusBadge({ outcome, upVotes, downVotes, threshold }: ConsensusBadgeProps) {
  const style = OUTCOME_STYLE[outcome];

  return (
    <div className={`flex h-full flex-col items-center justify-center gap-1.5 rounded-card border px-6 py-5 text-center ${style.classes}`}>
      <div className="text-lg font-semibold tracking-tight">{style.label}</div>
      <div className="font-mono text-2xs text-ink-muted">
        {upVotes} Up · {downVotes} Down · threshold {threshold} of 3
      </div>
      <div className="max-w-[26ch] text-2xs text-ink-faint">{style.sub}</div>
    </div>
  );
}
