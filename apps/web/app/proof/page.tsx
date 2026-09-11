"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowUpRightIcon } from "@/components/icons";
import { CONSENSUS_VOTING_ADDRESS } from "@/lib/config";
import { useChainAuditLog } from "@/lib/hooks/useChainAuditLog";
import { formatTxHash } from "@/lib/format";

const EXPLORER = "https://shannon-explorer.somnia.network";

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

export default function ProofPage() {
  const auditQuery = useChainAuditLog();

  const stats = useMemo(() => {
    const entries = auditQuery.data ?? [];
    const executed = entries.filter((e) => e.executed).length;
    return { total: entries.length, executed };
  }, [auditQuery.data]);

  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="text-[15px] font-semibold tracking-tight text-ink">
            Consensa
          </Link>
          <nav className="flex items-center gap-6">
            <Link href="/how-it-works" className="text-sm text-ink-muted hover:text-ink">
              How it works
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
        <span className="text-2xs font-medium uppercase tracking-wide text-accent">Proof, not a pitch</span>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Everything here ran for real.
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">
          On Somnia Shannon testnet — not a simulation, not a fixture. Nothing here depends on taking our word for
          it; every transaction is independently checkable on{" "}
          <a href={EXPLORER} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
            Shannon&apos;s own explorer
          </a>
          .
        </p>

        <div className="mt-8 grid gap-3 sm:grid-cols-3">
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
              className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-surface2/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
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

        <div className="mt-14 flex flex-wrap items-center gap-3">
          <Link
            href="/console"
            className="rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
          >
            Launch console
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

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="font-mono text-2xl font-medium tabular-nums text-ink">{value}</div>
      <div className="mt-1 text-xs text-ink-muted">{label}</div>
    </div>
  );
}
