import Link from "next/link";

const TRUST_ROWS = [
  {
    layer: "Quant signal",
    what: "A pricing formula, not AI — reused, tested strike/momentum math",
    canLie: "No — deterministic",
    contains: "Same inputs always produce the same answer",
  },
  {
    layer: "AI reader A / B",
    what: "Two independent LLM calls, opposite trading stances, different providers",
    canLie: "Yes",
    contains: "Neither sees the other's answer before committing; a bad response is treated as no vote, never guessed",
  },
  {
    layer: "ConsensusVoting.sol",
    what: "The tally and the trust boundary — plain Solidity, 14/14 tests",
    canLie: "No",
    contains: "Enforces the 2-of-3 threshold and seal-before-reveal ordering on-chain",
  },
  {
    layer: "Executor",
    what: "The one account allowed to trade a finalized consensus",
    canLie: "Its actions are, not what it acts on",
    contains: "Can only trade what the contract already finalized; confirms every fill by log, not by assumption",
  },
];

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="text-[15px] font-semibold tracking-tight text-ink">
            Consensa
          </Link>
          <nav className="flex items-center gap-6">
            <Link href="/proof" className="text-sm text-ink-muted hover:text-ink">
              Proof
            </Link>
            <Link
              href="/console"
              className="rounded-pill bg-accent px-3.5 py-1.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
            >
              Launch console
            </Link>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-16">
        <span className="text-2xs font-medium uppercase tracking-wide text-accent">How it works</span>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Different signals. One decision.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">
          Not three copies of one model — three genuinely different methods reading the same market, so agreement
          and disagreement both mean something.
        </p>

        <div className="mt-10 grid gap-8 sm:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-faint">The usual shape</h2>
            <div className="mt-4 space-y-2">
              {["Market data", "One AI model, asked once", "Whatever it says, goes", "Trade fires", "Trust the operator"].map(
                (step, i) => (
                  <div key={step} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line-2 text-2xs text-ink-faint">
                      {i + 1}
                    </span>
                    <span className={`text-sm ${i === 4 ? "text-down" : "text-ink-muted"}`}>{step}</span>
                  </div>
                ),
              )}
            </div>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-accent">Consensa&apos;s shape</h2>
            <div className="mt-4 space-y-2">
              {[
                "Market data",
                "3 independent signals compute separately",
                "Each seals a hash — no one sees the others",
                "All reveal, contract tallies",
                "2-of-3 agree → trade. Else → no trade, recorded either way",
              ].map((step, i) => (
                <div key={step} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-accent/30 bg-accent/5 text-2xs text-accent">
                    {i + 1}
                  </span>
                  <span className={`text-sm ${i === 4 ? "text-up" : "text-ink-muted"}`}>{step}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-14 grid gap-3 sm:grid-cols-3">
          <div className="rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="text-2xs font-medium uppercase tracking-wide text-ink-faint">Quant</div>
            <p className="mt-2 text-sm text-ink">
              Strike/momentum formula. Deterministic — the same inputs always produce the same call.
            </p>
          </div>
          <div className="rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="text-2xs font-medium uppercase tracking-wide text-ink-faint">AI reader A</div>
            <p className="mt-2 text-sm text-ink">
              An independent model instructed to argue the momentum case — recent trend continues.
            </p>
          </div>
          <div className="rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="text-2xs font-medium uppercase tracking-wide text-ink-faint">AI reader B</div>
            <p className="mt-2 text-sm text-ink">
              A different provider, instructed to argue mean-reversion — recent moves snap back.
            </p>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto rounded-card border border-line bg-surface shadow-card">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead className="bg-surface2 text-2xs font-medium uppercase tracking-wide text-ink-faint">
              <tr>
                <th className="px-4 py-2.5">Layer</th>
                <th className="px-4 py-2.5">What it is</th>
                <th className="px-4 py-2.5">Can it lie?</th>
                <th className="px-4 py-2.5">What stops it</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {TRUST_ROWS.map((row) => (
                <tr key={row.layer}>
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">{row.layer}</td>
                  <td className="px-4 py-3 text-ink-muted">{row.what}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-ink-muted">{row.canLie}</td>
                  <td className="px-4 py-3 text-ink-muted">{row.contains}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-14 flex flex-wrap items-center gap-3">
          <Link
            href="/proof"
            className="rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
          >
            See the proof
          </Link>
          <Link
            href="/"
            className="rounded-pill border border-line-2 px-5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:border-ink-faint hover:text-ink"
          >
            Back home
          </Link>
        </div>
      </section>

      <footer className="border-t border-line px-6 py-10">
        <div className="mx-auto max-w-5xl text-sm text-ink-faint">
          Consensa — event consensus infrastructure for DreamDEX Event Contracts.
        </div>
      </footer>
    </div>
  );
}
