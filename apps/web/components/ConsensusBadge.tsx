import type { OutcomeName } from "@/lib/types";

interface ConsensusBadgeProps {
  outcome: OutcomeName;
  upVotes: number;
  downVotes: number;
  threshold: number;
}

const OUTCOME_STYLE: Record<OutcomeName, { label: string; classes: string; sub: string }> = {
  Pending: {
    label: "AWAITING CONSENSUS",
    classes: "border-ink-600 bg-ink-900 text-ink-400",
    sub: "Vote in progress — badge lights up once threshold is met.",
  },
  Up: {
    label: "CONSENSUS: UP",
    classes: "border-up/60 bg-up/10 text-up shadow-[0_0_24px_-4px_rgba(52,211,153,0.5)]",
    sub: "Threshold met — trade fires on Up.",
  },
  Down: {
    label: "CONSENSUS: DOWN",
    classes: "border-down/60 bg-down/10 text-down shadow-[0_0_24px_-4px_rgba(248,113,113,0.5)]",
    sub: "Threshold met — trade fires on Down.",
  },
  NoConsensus: {
    label: "NO CONSENSUS",
    classes: "border-teal-500/60 bg-teal-500/10 text-teal-300",
    sub: "Threshold not met — no trade. This is the system working correctly, not an error.",
  },
};

export function ConsensusBadge({ outcome, upVotes, downVotes, threshold }: ConsensusBadgeProps) {
  const style = OUTCOME_STYLE[outcome];

  return (
    <div className={`flex flex-col items-center gap-2 rounded-xl border-2 px-8 py-6 text-center ${style.classes}`}>
      <div className="font-display text-2xl font-bold tracking-wide">{style.label}</div>
      <div className="font-mono text-xs">
        {upVotes} Up · {downVotes} Down · threshold {threshold} of 3
      </div>
      <div className="max-w-xs text-[11px] text-ink-400">{style.sub}</div>
    </div>
  );
}
