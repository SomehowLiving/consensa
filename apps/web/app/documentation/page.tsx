import Link from "next/link";
import { SequenceDiagram, type SeqRow } from "@/components/diagrams/SequenceDiagram";
import { DecisionFlow } from "@/components/diagrams/DecisionFlow";
import { SystemLayers } from "@/components/diagrams/SystemLayers";
import { VerificationStats } from "@/components/VerificationStats";
import { CONSENSUS_VOTING_ADDRESS } from "@/lib/config";

const EXPLORER = "https://shannon-explorer.somnia.network";

const SIGNAL = { quant: "#F2B84A", aiA: "#4FA3FF", aiB: "#F2665A" };

const SIDEBAR = [
  { id: "architecture", label: "Architecture" },
  { id: "consensus-algorithm", label: "Consensus algorithm" },
  { id: "signal-philosophy", label: "Signal philosophy" },
  { id: "commit-reveal", label: "Commit → reveal" },
  { id: "smart-contract", label: "Smart contract" },
  { id: "execution", label: "Execution" },
  { id: "failure-modes", label: "Failure modes" },
  { id: "security-model", label: "Security model" },
  { id: "verification", label: "Verification" },
];

const PRIMARY_SEQUENCE: SeqRow[] = [
  { kind: "message", from: "market", to: "quant", label: "market window", color: SIGNAL.quant },
  { kind: "message", from: "market", to: "aiA", label: "market window", color: SIGNAL.aiA },
  { kind: "message", from: "market", to: "aiB", label: "market window", color: SIGNAL.aiB },
  { kind: "message", from: "quant", to: "contract", label: "commit(windowId, hash)", sub: "hash = keccak256(windowId, signer, vote, salt)", color: SIGNAL.quant },
  { kind: "message", from: "aiA", to: "contract", label: "commit(windowId, hash)", color: SIGNAL.aiA },
  { kind: "message", from: "aiB", to: "contract", label: "commit(windowId, hash)", color: SIGNAL.aiB },
  { kind: "altStart", label: "ALL 3 COMMITTED, OR COMMIT DEADLINE PASSED" },
  { kind: "message", from: "quant", to: "contract", label: "reveal(vote, salt)", color: SIGNAL.quant },
  { kind: "message", from: "aiA", to: "contract", label: "reveal(vote, salt)", color: SIGNAL.aiA },
  { kind: "message", from: "aiB", to: "contract", label: "reveal(vote, salt)", color: SIGNAL.aiB },
  { kind: "note", text: "CONTRACT VERIFIES EACH HASH, THEN TALLIES", sub: "a signer who never reveals counts as an abstention, not a guessed vote" },
  { kind: "altStart", label: "UP ≥ 2 OR DOWN ≥ 2" },
  { kind: "message", from: "contract", to: "executor", label: "Resolved(outcome, upVotes, downVotes)" },
  { kind: "message", from: "executor", to: "dreamdex", label: "placeLimit(market, outcome)" },
  { kind: "message", from: "dreamdex", to: "executor", label: "fill result", dashed: true },
  { kind: "message", from: "executor", to: "contract", label: "recordExecution(orderId, txHash)" },
  { kind: "altElse", label: "NEITHER SIDE REACHES 2" },
  { kind: "message", from: "contract", to: "executor", label: "Resolved(NoConsensus)" },
  { kind: "note", text: "NO TRADE", sub: "recorded on-chain as a valid outcome, not an error" },
  { kind: "altEnd" },
  { kind: "altEnd" },
];

const COMMIT_REVEAL_SEQUENCE: SeqRow[] = [
  { kind: "message", from: "a", to: "contract", label: "commit(windowId, hash(A))" },
  { kind: "message", from: "b", to: "contract", label: "commit(windowId, hash(B))" },
  { kind: "message", from: "c", to: "contract", label: "commit(windowId, hash(C))" },
  { kind: "note", text: "ALL SIGNALS ARE SEALED", sub: "no signal can see another's vote before committing" },
  { kind: "message", from: "a", to: "contract", label: "reveal(vote, salt)" },
  { kind: "message", from: "b", to: "contract", label: "reveal(vote, salt)" },
  { kind: "message", from: "c", to: "contract", label: "reveal(vote, salt)" },
  { kind: "note", text: "RECOMPUTE HASH · COMPARE TO COMMITMENT" },
  { kind: "altStart", label: "HASH MATCHES" },
  { kind: "note", text: "VALID — vote counted in tally" },
  { kind: "altElse", label: "HASH DOES NOT MATCH" },
  { kind: "note", text: "REVERTS — CommitmentMismatch", sub: "cannot be forced into the tally" },
  { kind: "altEnd" },
];

const TRUTH_TABLE: { quant: string; aiA: string; aiB: string; result: string }[] = [
  { quant: "Up", aiA: "Up", aiB: "Down", result: "Up" },
  { quant: "Up", aiA: "Down", aiB: "Down", result: "Down" },
  { quant: "Down", aiA: "Up", aiB: "Down", result: "Down" },
  { quant: "Down", aiA: "Up", aiB: "Up", result: "Up" },
  { quant: "Up", aiA: "Down", aiB: "Up", result: "Up" },
  { quant: "Down", aiA: "Down", aiB: "Up", result: "Down" },
];

const TRUST_TABLE = [
  { component: "Quant", responsibility: "Deterministic signal", trust: "Same inputs always produce the same result" },
  { component: "AI reader A / B", responsibility: "Independent readings", trust: "Neither sees the other's reading before committing" },
  { component: "ConsensusVoting.sol", responsibility: "Consensus enforcement", trust: "2-of-3 threshold enforced on-chain, not by any service's word" },
  { component: "Executor", responsibility: "Places the finalized trade", trust: "Cannot choose or override the consensus result — reads it from the contract" },
];

const SECURITY_TABLE = [
  {
    assumption: "Signal independence",
    why: "If all three signals share the same failure mode, agreement stops meaning anything",
    mitigation: "One deterministic formula, two LLM calls with opposite trading stances and different providers",
  },
  {
    assumption: "Blind commitment",
    why: "A signal that can see the others before committing can just copy them",
    mitigation: "Commit-reveal — only a hash is on-chain until every signer has committed",
  },
  {
    assumption: "Contract correctness",
    why: "Consensus has to be enforced by code, not by a service's self-report",
    mitigation: "14/14 tests on ConsensusVoting.sol, verified live on Shannon testnet",
  },
  {
    assumption: "Executor integrity",
    why: "The executor must only act on a consensus the contract already finalized",
    mitigation: "recordExecution() reverts (WindowNotResolved) if the window hasn't resolved yet",
  },
  {
    assumption: "Signer independence",
    why: "Three cryptographically distinct signers are required to commit and reveal",
    mitigation: "Three separate addresses / keys, enforced by the contract's isSigner mapping",
  },
];

const FAILURE_CASES = [
  {
    n: "01",
    title: "One signal never commits",
    body: "Only 2 of 3 possible votes exist at all.",
    result: "Below threshold → no trade",
  },
  {
    n: "02",
    title: "A signal commits but fails to reveal",
    body: "The commit deadline passed, or the signer never called reveal(). It counts as an abstention.",
    result: "Threshold may not be reached → no trade",
  },
  {
    n: "03",
    title: "Signals disagree",
    body: "Quant: Up · AI A: Down · AI B: Down → 1 Up / 2 Down.",
    result: "Down consensus → trade",
  },
  {
    n: "04",
    title: "Only one valid vote exists",
    body: "The other two never committed or failed reveal verification.",
    result: "Below threshold → no trade",
  },
  {
    n: "05",
    title: "Malformed AI response",
    body: "An LLM call returns something that isn't a clean Up/Down. The service does not guess.",
    result: "Treated as no vote → fails closed",
  },
];

export default function DocumentationPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 sm:px-10">
          <Link href="/" className="text-[15px] font-semibold tracking-tight text-ink">
            Consensa
          </Link>
          <nav className="flex items-center gap-6">
            <span className="hidden border-b border-accent pb-0.5 text-sm font-medium text-ink sm:inline">
              Documentation
            </span>
            <Link href="/how-it-works" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
              How it works
            </Link>
            <Link href="/proof" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
              Proof
            </Link>
            <Link
              href="/console"
              className="rounded-pill border border-accent/50 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent/10"
            >
              Launch console →
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-10 sm:px-10 lg:grid-cols-[200px_1fr]">
        {/* Sidebar */}
        <aside className="hidden lg:block">
          <nav className="sticky top-24 space-y-0.5">
            <div className="mb-2 text-2xs font-semibold uppercase tracking-[0.15em] text-ink-faint">Overview</div>
            {SIDEBAR.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="block rounded-md px-2.5 py-1.5 text-sm text-ink-muted transition-colors hover:bg-surface2/60 hover:text-ink"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* Content */}
        <main className="min-w-0 space-y-20">
          {/* 1. Header */}
          <section>
            <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">
              Consensa / Technical documentation
            </span>
            <h1 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              How Consensa reaches a decision.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">
              Three independent signals read the same market. Each commits blindly. The contract reveals and tallies
              them. Two of three must agree before a trade can execute.
            </p>
          </section>

          {/* 2 + 9. Architecture (system overview + full interaction diagram) */}
          <Section id="architecture" eyebrow="The system" title="One market, three independent readings.">
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              Consensa does not ask one model for an answer and trust it. For every market window, three independent
              methods each produce their own Up/Down read. Each one commits a hash of its vote before it can see what
              the other two picked. The contract — not any off-chain service's word — reveals, verifies, and tallies
              them.
            </p>

            <p className="mt-6 text-xs font-semibold uppercase tracking-wide text-ink-faint">
              Full execution sequence
            </p>
            <div className="mt-3">
              <SequenceDiagram
                participants={[
                  { id: "market", label: "Market data" },
                  { id: "quant", label: "Quant", color: SIGNAL.quant },
                  { id: "aiA", label: "AI reader A", color: SIGNAL.aiA },
                  { id: "aiB", label: "AI reader B", color: SIGNAL.aiB },
                  { id: "contract", label: "Consensus contract" },
                  { id: "executor", label: "Executor" },
                  { id: "dreamdex", label: "DreamDEX" },
                ]}
                rows={PRIMARY_SEQUENCE}
              />
            </div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-faint">Traditional</p>
                <ol className="mt-3 space-y-2 text-sm text-ink-muted">
                  <li>1. Market</li>
                  <li>2. One model</li>
                  <li>3. Answer</li>
                  <li>4. Trade</li>
                </ol>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-accent">Consensa</p>
                <ol className="mt-3 space-y-2 text-sm text-ink-muted">
                  <li>1. Market</li>
                  <li>2. Quant, AI A, AI B compute separately</li>
                  <li>3. Each commits blind, then reveals</li>
                  <li>4. Contract tallies 2-of-3</li>
                  <li>5. Trade, or recorded no-trade</li>
                </ol>
              </div>
            </div>

            <p className="mt-10 text-xs font-semibold uppercase tracking-wide text-ink-faint">
              Full system interaction
            </p>
            <div className="mt-3">
              <SystemLayers />
            </div>
          </Section>

          {/* 5. Consensus algorithm */}
          <Section id="consensus-algorithm" eyebrow="The 2-of-3 rule" title="The consensus algorithm.">
            <ol className="max-w-2xl list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ink-muted">
              <li>Generate three independent signals for the window.</li>
              <li>Each signal produces an Up / Down result.</li>
              <li>Each signal commits a hash of its vote before seeing the others.</li>
              <li>Signals reveal their original vote and salt.</li>
              <li>ConsensusVoting.sol recomputes the hash and verifies it matches the commitment.</li>
              <li>The contract counts the votes.</li>
              <li>Up ≥ 2 → Up consensus. Down ≥ 2 → Down consensus. Otherwise → no consensus.</li>
            </ol>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted">
              The system does not require unanimity. It requires a majority — two of the three have to land on the
              same side.
            </p>

            <p className="mt-8 text-xs font-semibold uppercase tracking-wide text-ink-faint">Example outcomes</p>
            <div className="mt-3">
              <DecisionFlow />
            </div>

            <p className="mt-10 text-xs font-semibold uppercase tracking-wide text-ink-faint">Truth table</p>
            <div className="mt-3 overflow-x-auto rounded-card border border-line/70 bg-surface/70 shadow-card">
              <table className="w-full min-w-[420px] border-collapse text-left text-sm">
                <thead className="bg-surface2/60 text-2xs font-medium uppercase tracking-wide text-ink-faint">
                  <tr>
                    <th className="px-4 py-2.5">Quant</th>
                    <th className="px-4 py-2.5">AI A</th>
                    <th className="px-4 py-2.5">AI B</th>
                    <th className="px-4 py-2.5">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {TRUTH_TABLE.map((row, i) => (
                    <tr key={i}>
                      <td className="px-4 py-2.5 text-ink-muted">{row.quant}</td>
                      <td className="px-4 py-2.5 text-ink-muted">{row.aiA}</td>
                      <td className="px-4 py-2.5 text-ink-muted">{row.aiB}</td>
                      <td className="px-4 py-2.5 font-medium text-ink">{row.result}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          {/* 4 + 13. Signal philosophy */}
          <Section id="signal-philosophy" eyebrow="Why three different signals?" title="Not three copies of one model.">
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              Agreement is only useful if the participants could genuinely disagree. Running the same model three
              times and calling it consensus proves nothing — it would always agree with itself. The Quant signal is
              deterministic math, not an AI model; the two LLM readers are told to argue opposite trading stances.
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <SignalCard color={SIGNAL.quant} name="Quant" tag="Deterministic" points={["Strike / momentum formula", "Same input → same output", "Cannot hallucinate"]} />
              <SignalCard color={SIGNAL.aiA} name="AI reader A" tag="Momentum" points={["Independent LLM call", "Argues for continuation", "Different provider/setup"]} />
              <SignalCard color={SIGNAL.aiB} name="AI reader B" tag="Mean-reversion" points={["Independent LLM call", "Argues for reversal", "Different provider/setup"]} />
            </div>

            <div className="mt-8 rounded-card border border-line/70 bg-surface/70 p-5 text-center shadow-card">
              <p className="text-sm text-ink-muted">
                Same market → three different methods → possible agreement + possible disagreement → consensus
              </p>
            </div>

            <p className="mt-8 text-xs font-semibold uppercase tracking-wide text-ink-faint">
              The philosophy behind it
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-3">
              <PrincipleCard n="01" title="Independence" body="Different methods should have different failure modes." />
              <PrincipleCard n="02" title="Blindness" body="A signal commits before learning what the others believe." />
              <PrincipleCard n="03" title="Fail closed" body="When consensus doesn't exist, the system doesn't manufacture one." />
            </div>
            <p className="mt-6 max-w-xl text-sm leading-relaxed text-ink-muted">
              Consensa isn't trying to make one model more confident. It's trying to make a decision independently
              verifiable.
            </p>
          </Section>

          {/* 6 + 7. Commit -> reveal */}
          <Section id="commit-reveal" eyebrow="Why commit before reveal?" title="Blind commitment.">
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              Without commit-reveal, a later signal could see an earlier answer and simply copy it — agreement would
              stop meaning anything. With commit-reveal, only a hash is on-chain until every signer has committed;
              the actual vote stays hidden until reveal.
            </p>

            <div className="mt-6">
              <SequenceDiagram
                participants={[
                  { id: "a", label: "Signal A" },
                  { id: "b", label: "Signal B" },
                  { id: "c", label: "Signal C" },
                  { id: "contract", label: "Contract" },
                ]}
                rows={COMMIT_REVEAL_SEQUENCE}
              />
            </div>

            <p className="mt-10 text-xs font-semibold uppercase tracking-wide text-ink-faint">
              What is actually hashed
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
              The real implementation, from{" "}
              <code className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-2xs text-ink">
                ConsensusVoting.sol
              </code>
              :
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-card border border-line/70 bg-surface/70 p-5 shadow-card">
                <div className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">Commit</div>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-surface2/60 p-3 font-mono text-2xs leading-relaxed text-ink-muted">
{`hash = keccak256(abi.encode(
  windowId,
  signer,   // msg.sender
  vote,     // Up | Down
  salt      // random 32 bytes
))`}
                </pre>
              </div>
              <div className="rounded-card border border-line/70 bg-surface/70 p-5 shadow-card">
                <div className="text-2xs font-semibold uppercase tracking-wide text-ink-faint">Reveal</div>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-surface2/60 p-3 font-mono text-2xs leading-relaxed text-ink-muted">
{`recomputed = hashVote(
  windowId, signer, vote, salt
)
require(recomputed == commitment)
// else: CommitmentMismatch — reverts`}
                </pre>
              </div>
            </div>
            <p className="mt-3 max-w-2xl text-xs leading-relaxed text-ink-faint">
              Binding the signer's own address into the hash is what stops a commitment from being replayed against a
              different window or claimed by a different signer.
            </p>
          </Section>

          {/* 8. Smart contract trust boundary */}
          <Section id="smart-contract" eyebrow="Where trust ends" title="ConsensusVoting.sol is the trust boundary.">
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              The contract holds no funds and never touches DreamDEX directly. Its only job is deciding whether the
              signers agreed, and emitting that decision as an event. Everything downstream — the executor, the
              trade, the audit trail — reads from what the contract already finalized.
            </p>

            <div className="mt-6 overflow-x-auto rounded-card border border-line/70 bg-surface/70 shadow-card">
              <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                <thead className="bg-surface2/60 text-2xs font-medium uppercase tracking-wide text-ink-faint">
                  <tr>
                    <th className="px-4 py-2.5">Component</th>
                    <th className="px-4 py-2.5">Responsibility</th>
                    <th className="px-4 py-2.5">Trust property</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {TRUST_TABLE.map((row) => (
                    <tr key={row.component}>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">{row.component}</td>
                      <td className="px-4 py-3 text-ink-muted">{row.responsibility}</td>
                      <td className="px-4 py-3 text-ink-muted">{row.trust}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          {/* 9. Execution */}
          <Section id="execution" eyebrow="From consensus to execution" title="The executor does not decide the outcome.">
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              It executes a consensus the contract has already finalized. <code className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-2xs text-ink">recordExecution()</code> reverts
              with <code className="rounded bg-surface2 px-1.5 py-0.5 font-mono text-2xs text-ink">WindowNotResolved</code> if called before the window resolves — there is no
              path for the executor to act on its own opinion.
            </p>
            <ol className="mt-5 max-w-xl list-decimal space-y-1.5 pl-5 text-sm text-ink-muted">
              <li>Finalized consensus (Resolved event)</li>
              <li>Executor checks the resolved outcome and the DreamDEX market's remaining headroom</li>
              <li>Executor submits the trade to DreamDEX</li>
              <li>DreamDEX executes; the fill is logged</li>
              <li>Executor calls recordExecution() — permanent audit trail</li>
            </ol>
          </Section>

          {/* 10. Failure modes */}
          <Section id="failure-modes" eyebrow="What happens when something goes wrong?" title="Fail closed, always.">
            <div className="grid gap-3 sm:grid-cols-2">
              {FAILURE_CASES.map((c) => (
                <div key={c.n} className="rounded-card border border-line/70 bg-surface/70 p-5 shadow-card">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-2xs text-ink-faint">{c.n}</span>
                    <h3 className="text-sm font-semibold text-ink">{c.title}</h3>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted">{c.body}</p>
                  <p className="mt-2 text-xs font-medium text-ink">{c.result}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-card border border-accent/25 bg-accent/[0.05] p-5 text-center">
              <p className="text-sm font-semibold text-ink">No consensus = no trade.</p>
              <p className="mt-1 text-xs text-ink-muted">A no-trade result is a valid system outcome, not an error.</p>
            </div>
          </Section>

          {/* 12. Security model */}
          <Section id="security-model" eyebrow="Security model" title="The actual trust assumptions.">
            <div className="overflow-x-auto rounded-card border border-line/70 bg-surface/70 shadow-card">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="bg-surface2/60 text-2xs font-medium uppercase tracking-wide text-ink-faint">
                  <tr>
                    <th className="px-4 py-2.5">Assumption</th>
                    <th className="px-4 py-2.5">Why it matters</th>
                    <th className="px-4 py-2.5">Mitigation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {SECURITY_TABLE.map((row) => (
                    <tr key={row.assumption}>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">{row.assumption}</td>
                      <td className="px-4 py-3 text-ink-muted">{row.why}</td>
                      <td className="px-4 py-3 text-ink-muted">{row.mitigation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 rounded-card border border-live/25 bg-live/[0.06] p-5">
              <p className="text-sm text-ink">
                The three signers are currently operated by one team. The protocol guarantees cryptographic
                separation of the addresses — three distinct keys must independently commit and reveal — not
                organizational independence of the people operating them.
              </p>
            </div>
          </Section>

          {/* 11 + 14. Verification */}
          <Section id="verification" eyebrow="Everything is checkable" title="Verify it yourself.">
            <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
              A real, unstaged disagreement: Quant read Up, both AI readers independently read Down.
            </p>
            <div className="mt-4 grid max-w-md grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-line/70 bg-surface2/50 p-2.5">
                <div className="text-2xs text-ink-faint">Quant</div>
                <div className="mt-0.5 text-sm font-semibold" style={{ color: SIGNAL.quant }}>
                  Up
                </div>
              </div>
              <div className="rounded-lg border border-line/70 bg-surface2/50 p-2.5">
                <div className="text-2xs text-ink-faint">AI A</div>
                <div className="mt-0.5 text-sm font-semibold" style={{ color: SIGNAL.aiA }}>
                  Down
                </div>
              </div>
              <div className="rounded-lg border border-line/70 bg-surface2/50 p-2.5">
                <div className="text-2xs text-ink-faint">AI B</div>
                <div className="mt-0.5 text-sm font-semibold" style={{ color: SIGNAL.aiB }}>
                  Down
                </div>
              </div>
            </div>
            <p className="mt-3 text-sm text-ink-muted">1 Up / 2 Down → consensus: <span className="font-medium text-ink">Down</span> → trade executed and logged.</p>

            <div className="mt-4 divide-y divide-line/60 rounded-card border border-line/70 bg-surface/70 shadow-card">
              <a
                href={`${EXPLORER}/tx/0x278467bb8874835cabd37a937d15aae484a0ac84e6dc5b2a2b256904c5f8fe53`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors hover:bg-surface2/50"
              >
                <span className="text-ink-muted">Consensus resolved (Down)</span>
                <span className="font-medium text-accent">VERIFY ON-CHAIN →</span>
              </a>
              <a
                href={`${EXPLORER}/tx/0x76dd6d1b7fdd849bf8fea61c6748b7bfe5a9451a3f7a9a986d5d28ea9e13fea5`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm transition-colors hover:bg-surface2/50"
              >
                <span className="text-ink-muted">Trade recorded on-chain</span>
                <span className="font-medium text-accent">VERIFY ON-CHAIN →</span>
              </a>
            </div>

            <p className="mt-10 text-xs font-semibold uppercase tracking-wide text-ink-faint">Live right now</p>
            <div className="mt-3">
              <VerificationStats />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-card border border-line/70 bg-surface/70 px-5 py-3.5 text-sm shadow-card">
              <span className="text-ink-muted">Live contract</span>
              <a
                href={`${EXPLORER}/address/${CONSENSUS_VOTING_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-accent"
              >
                {CONSENSUS_VOTING_ADDRESS} →
              </a>
            </div>
          </Section>

          {/* Final */}
          <section className="border-t border-line/60 pt-14 text-center">
            <p className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              Three signals. One consensus. Everything verifiable.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/console"
                className="rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
              >
                Launch console →
              </Link>
              <Link
                href="/proof"
                className="rounded-pill border border-line-2 px-5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:border-ink-faint hover:text-ink"
              >
                View proof →
              </Link>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}

function Section({
  id,
  eyebrow,
  title,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-line/60 pt-14">
      <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">{eyebrow}</span>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h2>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function SignalCard({ color, name, tag, points }: { color: string; name: string; tag: string; points: string[] }) {
  return (
    <div className="rounded-card border border-line/70 bg-surface/70 p-5 shadow-card">
      <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      <h3 className="mt-3 text-sm font-semibold text-ink">{name}</h3>
      <p className="mt-0.5 text-xs italic text-ink-muted">{tag}</p>
      <ul className="mt-3 space-y-1.5 border-t border-line/60 pt-3">
        {points.map((p) => (
          <li key={p} className="text-xs leading-relaxed text-ink-muted">
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PrincipleCard({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <div className="rounded-card border border-line/70 bg-surface/70 p-5 shadow-card">
      <span className="font-mono text-2xs text-ink-faint">{n}</span>
      <h3 className="mt-1.5 text-sm font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-xs leading-relaxed text-ink-muted">{body}</p>
    </div>
  );
}
