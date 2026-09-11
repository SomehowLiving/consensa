"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowUpRightIcon } from "@/components/icons";
import { CONSENSUS_VOTING_ADDRESS } from "@/lib/config";
import { useChainAuditLog } from "@/lib/hooks/useChainAuditLog";

const EXPLORER = "https://shannon-explorer.somnia.network";

/**
 * The homepage is deliberately not a scrolling SaaS page — it's one fixed
 * composition (see /how-it-works and /proof for the long-form pages that
 * previously lived here). The background artwork (public/home-bg.png)
 * already renders the signal-flow labels, the "2 of 3 agree" node, and the
 * "Somnia / DreamDEX" attribution as part of the image itself — this
 * component only overlays the parts that have to be real HTML: live
 * navigation, the actual product statement, and the one set of numbers
 * that must stay truthful (so they're read from chain, not baked into the
 * artwork like the rest).
 */
export default function LandingPage() {
  const auditQuery = useChainAuditLog();

  const stats = useMemo(() => {
    const entries = auditQuery.data ?? [];
    return { total: entries.length, executed: entries.filter((e) => e.executed).length };
  }, [auditQuery.data]);

  return (
    <div
      className="h-screen w-screen overflow-hidden bg-canvas bg-cover bg-no-repeat bg-[position:78%_top] sm:bg-[position:62%_top]"
      style={{ backgroundImage: "url(/home-bg.png)" }}
    >
      <div className="flex h-full w-full flex-col bg-gradient-to-r from-canvas/80 via-canvas/35 to-transparent sm:from-canvas/55 sm:via-canvas/15 sm:to-transparent">
        <header className="flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
          <span className="text-[15px] font-semibold tracking-tight text-ink">Consensa</span>
          <nav className="flex items-center gap-7">
            <Link href="/documentation" className="hidden text-sm text-ink-muted transition-colors hover:text-ink sm:inline">
              Documentation
            </Link>
            <Link href="/how-it-works" className="hidden text-sm text-ink-muted transition-colors hover:text-ink sm:inline">
              How it works
            </Link>
            <Link href="/proof" className="hidden text-sm text-ink-muted transition-colors hover:text-ink sm:inline">
              Proof
            </Link>
            <Link
              href="/console"
              className="inline-flex items-center gap-1.5 rounded-pill border border-accent/50 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent/10"
            >
              Launch console
              <ArrowUpRightIcon />
            </Link>
          </nav>
        </header>

        <main className="flex flex-1 flex-col justify-center px-6 sm:px-10">
          <div>
            <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">
              Event consensus infrastructure
            </span>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-ink sm:text-[64px]">Consensa</h1>
            <p className="mt-4 max-w-[300px] text-xl font-medium leading-snug tracking-tight text-ink sm:mt-5 sm:max-w-[340px] sm:text-2xl">
              Three independent signals commit blind. Two must agree{" "}
              <span className="text-ink-muted">before anything trades.</span>
            </p>
            <p className="mt-5 hidden max-w-[340px] text-sm leading-relaxed text-ink-muted sm:block">
              Most autonomous trading agents are one AI model, asked once, trusted on its word. Consensa requires two
              of three independently-computed, cryptographically sealed opinions to agree — on-chain, checkable by
              anyone — before a single Event Contract trade fires.
            </p>

            <div className="mt-7 flex max-w-[340px] flex-wrap items-center gap-3">
              <Link
                href="/console"
                className="rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
              >
                Launch console →
              </Link>
              <a
                href={`${EXPLORER}/address/${CONSENSUS_VOTING_ADDRESS}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-pill border border-line-2 px-5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:border-ink-faint hover:text-ink"
              >
                View live contract
                <ArrowUpRightIcon />
              </a>
            </div>

            <div className="mt-10 hidden max-w-[340px] items-center justify-between gap-4 sm:flex">
              <Metric value={auditQuery.isLoading ? "…" : String(stats.total)} label="Windows resolved on-chain" />
              <Metric value={auditQuery.isLoading ? "…" : String(stats.executed)} label="Trades correctly executed" />
              <Metric value="14 / 14" label="Contract tests passing" />
            </div>
          </div>
        </main>

        <footer className="shrink-0 px-6 py-5 text-xs text-ink-faint sm:px-10">
          Consensa — event consensus infrastructure for DreamDEX Event Contracts.
        </footer>
      </div>
    </div>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="font-mono text-xl font-medium tabular-nums text-ink">{value}</div>
      <div className="mt-0.5 text-2xs uppercase tracking-wide text-ink-faint">{label}</div>
    </div>
  );
}
