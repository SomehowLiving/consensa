type Box = { label: string; sub?: string; color?: string };

const OFF_CHAIN: Box[] = [
  { label: "Market data", sub: "Spot price feed" },
  { label: "Quant", sub: "Deterministic formula", color: "#F2B84A" },
  { label: "AI reader A", sub: "Independent LLM call", color: "#4FA3FF" },
  { label: "AI reader B", sub: "Independent LLM call", color: "#F2665A" },
];

const ON_CHAIN: Box[] = [
  { label: "commit()", sub: "hash stored per signer" },
  { label: "reveal()", sub: "hash re-verified, vote tallied" },
  { label: "ConsensusVoting.sol", sub: "2-of-3 threshold, resolves outcome" },
];

const EXECUTION: Box[] = [
  { label: "Executor", sub: "reads finalized outcome" },
  { label: "DreamDEX", sub: "order placed" },
  { label: "recordExecution()", sub: "tx hash written back on-chain" },
];

export function SystemLayers() {
  return (
    <div className="rounded-card border border-line/70 bg-surface/70 p-5 shadow-card sm:p-7">
      <Layer title="Off-chain computation" note="Each signal service runs independently, off-chain" boxes={OFF_CHAIN} />
      <LayerArrow label="commit hash · reveal vote" />
      <Layer title="On-chain verification & consensus" note="ConsensusVoting.sol — the trust boundary" boxes={ON_CHAIN} accent />
      <LayerArrow label="finalized outcome (Up / Down / NoConsensus)" />
      <Layer title="Trade execution" note="Only runs once the contract has already decided" boxes={EXECUTION} />
    </div>
  );
}

function Layer({ title, note, boxes, accent }: { title: string; note: string; boxes: Box[]; accent?: boolean }) {
  return (
    <div className={`rounded-lg border p-4 ${accent ? "border-accent/30 bg-accent/[0.04]" : "border-line/60 bg-surface2/40"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-ink">{title}</h4>
        <span className="text-2xs text-ink-faint">{note}</span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        {boxes.map((b) => (
          <div key={b.label} className="rounded-lg border border-line/70 bg-surface p-2.5">
            <div className="text-2xs font-semibold" style={{ color: b.color ?? "rgb(var(--color-ink))" }}>
              {b.label}
            </div>
            {b.sub && <div className="mt-0.5 text-2xs text-ink-faint">{b.sub}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function LayerArrow({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-2 pl-4">
      <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true">
        <path d="M8 2.5V12M8 12L4.5 8.5M8 12l3.5-3.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="font-mono text-2xs text-ink-faint">{label}</span>
    </div>
  );
}
