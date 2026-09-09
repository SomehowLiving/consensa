"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowUpRightIcon } from "@/components/icons";
import { CONSENSUS_VOTING_ADDRESS } from "@/lib/config";
import { useChainAuditLog } from "@/lib/hooks/useChainAuditLog";
import { formatTxHash } from "@/lib/format";

const EXPLORER = "https://shannon-explorer.somnia.network";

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

const REAL_TX = [
  {
    label: "Genuine disagreement, correctly resolved",
    detail: "Quant read Up. Both AI readers independently read Down. 1-Up / 2-Down tallied to Down, and traded.",
    hash: "0x278467bb8874835cabd37a937d15aae484a0ac84e6dc5b2a2b256904c5f8fe53",
  },
  {
    label: "Recorded back on-chain",
    detail: "The trade above, permanently linked to the vote that caused it.",
    hash: "0x76dd6d1b7fdd849bf8fea61c6748b7bfe5a9451a3f7a9a986d5d28ea9e13fea5",
  },
  {
    label: "One signer showed up — correctly, no trade",
    detail: "Below threshold resolves to no trade on purpose. This is the fail-closed path, not an error.",
    hash: "0x7f57b9cc1cef9b821dd566bc9af3b299880459ef1f947791dd140b0915ce2878",
  },
];

export default function LandingPage() {
  const auditQuery = useChainAuditLog();

  const stats = useMemo(() => {
    const entries = auditQuery.data ?? [];
    const executed = entries.filter((e) => e.executed).length;
    const noConsensus = entries.filter((e) => e.outcome === "NoConsensus").length;
    return { total: entries.length, executed, noConsensus };
  }, [auditQuery.data]);

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <span className="text-[15px] font-semibold tracking-tight text-ink">Consensa</span>
          <nav className="flex items-center gap-6">
            <a href="#how-it-works" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
              How it works
            </a>
            <a href="#proof" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
              Proof
            </a>
            <Link
              href="/console"
              className="rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-surface transition-opacity hover:opacity-90"
            >
              Launch console
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-3xl px-6 pb-16 pt-20 text-center">
        <span className="text-2xs font-medium uppercase tracking-wide text-accent">
          Event consensus infrastructure for DreamDEX
        </span>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Three independent signals commit blind.
          <br />
          Two must agree before anything trades.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-ink-muted">
          Most autonomous trading agents are one AI model, asked once, trusted on its word. Consensa requires two of
          three independently-computed, cryptographically sealed opinions to agree — on-chain, checkable by
          anyone — before a single Event Contract trade fires.
        </p>
        <div className="mt-8 flex items-center justify-center gap-3">
          <Link
            href="/console"
            className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-surface transition-opacity hover:opacity-90"
          >
            Launch console
          </Link>
          <a
            href={`${EXPLORER}/address/${CONSENSUS_VOTING_ADDRESS}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:border-line-2 hover:text-ink"
          >
            View live contract
            <ArrowUpRightIcon />
          </a>
        </div>
      </section>

      {/* Why */}
      <section className="border-t border-line bg-surface2/40 px-6 py-16">
        <div className="mx-auto grid max-w-5xl gap-8 sm:grid-cols-2">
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
      </section>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-5xl px-6 py-16">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">How it works</h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-muted">
          Not three copies of one model — three genuinely different methods reading the same market, so agreement
          and disagreement both mean something.
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <div className="rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="text-2xs font-medium uppercase tracking-wide text-ink-faint">Quant</div>
            <p className="mt-2 text-sm text-ink">Strike/momentum formula. Deterministic — the same inputs always produce the same call.</p>
          </div>
          <div className="rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="text-2xs font-medium uppercase tracking-wide text-ink-faint">AI reader A</div>
            <p className="mt-2 text-sm text-ink">An independent model instructed to argue the momentum case — recent trend continues.</p>
          </div>
          <div className="rounded-card border border-line bg-surface p-5 shadow-card">
            <div className="text-2xs font-medium uppercase tracking-wide text-ink-faint">AI reader B</div>
            <p className="mt-2 text-sm text-ink">A different provider, instructed to argue mean-reversion — recent moves snap back.</p>
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-card border border-line bg-surface shadow-card">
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
      </section>

      {/* Proof */}
      <section id="proof" className="border-t border-line bg-surface2/40 px-6 py-16">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Proof, not a pitch</h2>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            Everything below ran for real on Somnia Shannon testnet. Nothing here depends on taking our word for
            it — every transaction is independently checkable on{" "}
            <a href={EXPLORER} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
              Shannon&apos;s own explorer
            </a>
            .
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <StatCard label="Windows resolved on-chain" value={auditQuery.isLoading ? "…" : String(stats.total)} />
            <StatCard label="Trades correctly executed" value={auditQuery.isLoading ? "…" : String(stats.executed)} />
            <StatCard label="Contract tests passing" value="14 / 14" />
          </div>

          <div className="mt-3 divide-y divide-line rounded-card border border-line bg-surface shadow-card">
            {REAL_TX.map((tx) => (
              <a
                key={tx.hash}
                href={`${EXPLORER}/tx/${tx.hash}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-surface2/60"
              >
                <div>
                  <div className="text-sm font-medium text-ink">{tx.label}</div>
                  <div className="mt-0.5 text-xs text-ink-muted">{tx.detail}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 font-mono text-xs text-ink-faint">
                  {formatTxHash(tx.hash)}
                  <ArrowUpRightIcon />
                </div>
              </a>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between rounded-card border border-line bg-surface px-5 py-3.5 text-sm shadow-card">
            <span className="text-ink-muted">Live contract</span>
            <a
              href={`${EXPLORER}/address/${CONSENSUS_VOTING_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-accent"
            >
              {CONSENSUS_VOTING_ADDRESS}
              <ArrowUpRightIcon />
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-line px-6 py-10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 text-sm text-ink-faint">
          <span>Consensa — event consensus infrastructure for DreamDEX Event Contracts.</span>
          <div className="flex gap-5">
            <Link href="/console" className="hover:text-ink">
              Console
            </Link>
            <a
              href={`${EXPLORER}/address/${CONSENSUS_VOTING_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              className="hover:text-ink"
            >
              Contract
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="font-mono text-2xl font-medium tabular-nums text-ink">{value}</div>
      <div className="mt-1 text-xs text-ink-muted">{label}</div>
    </div>
  );
}
