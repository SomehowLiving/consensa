const SIGNAL_COLOR: Record<"Up" | "Down" | "—", string> = {
  Up: "rgb(var(--color-up))",
  Down: "rgb(var(--color-down))",
  "—": "rgb(var(--color-ink-faint))",
};

type Branch = {
  quant: "Up" | "Down" | "—";
  aiA: "Up" | "Down" | "—";
  aiB: "Up" | "Down" | "—";
  tally: string;
  outcome: string;
  trade: "Trade" | "No trade";
};

const BRANCHES: Branch[] = [
  { quant: "Up", aiA: "Up", aiB: "Down", tally: "2 Up / 1 Down", outcome: "Consensus: Up", trade: "Trade" },
  { quant: "Up", aiA: "Down", aiB: "Down", tally: "1 Up / 2 Down", outcome: "Consensus: Down", trade: "Trade" },
  { quant: "Up", aiA: "—", aiB: "—", tally: "1 Up / 0 Down", outcome: "Below threshold", trade: "No trade" },
];

export function DecisionFlow() {
  return (
    <div className="grid gap-6 sm:grid-cols-3">
      {BRANCHES.map((b, i) => (
        <div key={i} className="flex flex-col items-center gap-2 rounded-card border border-line/70 bg-surface/70 p-5 shadow-card">
          <div className="grid w-full grid-cols-3 gap-1.5 text-center">
            <VoteBadge label="Quant" value={b.quant} />
            <VoteBadge label="AI A" value={b.aiA} />
            <VoteBadge label="AI B" value={b.aiB} />
          </div>
          <DownArrow />
          <div className="font-mono text-xs text-ink-muted">{b.tally}</div>
          <DownArrow />
          <div
            className="rounded-pill border px-3 py-1 text-xs font-semibold"
            style={{
              borderColor: b.trade === "Trade" ? "rgb(var(--color-up) / 0.4)" : "rgb(var(--color-line-2))",
              color: b.trade === "Trade" ? "rgb(var(--color-up))" : "rgb(var(--color-ink-muted))",
            }}
          >
            {b.outcome}
          </div>
          <DownArrow />
          <div
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ color: b.trade === "Trade" ? "rgb(var(--color-up))" : "rgb(var(--color-ink-faint))" }}
          >
            {b.trade}
          </div>
        </div>
      ))}
    </div>
  );
}

function VoteBadge({ label, value }: { label: string; sub?: string; value: "Up" | "Down" | "—" }) {
  return (
    <div className="rounded-lg border border-line/70 bg-surface2/60 px-1.5 py-1.5">
      <div className="text-[9px] uppercase tracking-wide text-ink-faint">{label}</div>
      <div className="mt-0.5 text-xs font-semibold" style={{ color: SIGNAL_COLOR[value] }}>
        {value}
      </div>
    </div>
  );
}

function DownArrow() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-3 w-3 text-ink-faint" aria-hidden="true">
      <path d="M8 2.5V12M8 12L4.5 8.5M8 12l3.5-3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
