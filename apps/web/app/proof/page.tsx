"use client";

import Link from "next/link";
import { useMemo } from "react";
import { AmbientBackdrop } from "@/components/AmbientBackdrop";
import { CONSENSUS_VOTING_ADDRESS } from "@/lib/config";
import { useChainAuditLog } from "@/lib/hooks/useChainAuditLog";
import { formatTxHash } from "@/lib/format";

const EXPLORER = "https://shannon-explorer.somnia.network";

const REAL_TX = [
  {
    label: "Genuine disagreement, correctly resolved",
    detail: "Quant read Up. Both AI readers independently read Down. 1-Up / 2-Down tallied to Down, and traded.",
    hash: "0x278467bb8874835cabd37a937d15aae484a0ac84e6dc5b2a2b256904c5f8fe53",
    tone: "up" as const,
  },
  {
    label: "Recorded back on-chain",
    detail: "The trade above, permanently linked to the vote that caused it.",
    hash: "0x76dd6d1b7fdd849bf8fea61c6748b7bfe5a9451a3f7a9a986d5d28ea9e13fea5",
    tone: "accent" as const,
  },
  {
    label: "One signer showed up — correctly, no trade",
    detail: "Below threshold resolves to no trade on purpose. This is the fail-closed path, not an error.",
    hash: "0x7f57b9cc1cef9b821dd566bc9af3b299880459ef1f947791dd140b0915ce2878",
    tone: "neutral" as const,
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
    <div className="relative">
      <AmbientBackdrop />

      <header className="border-b border-line/60">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4 sm:px-10">
          <Link href="/" className="text-[15px] font-semibold tracking-tight text-ink">
            Consensa
          </Link>
          <nav className="flex items-center gap-6">
            <Link href="/documentation" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
              Documentation
            </Link>
            <Link href="/how-it-works" className="hidden text-sm text-ink-muted hover:text-ink sm:inline">
              How it works
            </Link>
            <span className="hidden border-b border-accent pb-0.5 text-sm font-medium text-ink sm:inline">
              Proof
            </span>
            <Link
              href="/console"
              className="inline-flex items-center gap-1.5 rounded-pill border border-accent/50 px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-accent/10"
            >
              Launch console →
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-6 pb-20 pt-20 sm:px-10">
        <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">Proof, not a pitch</span>
        <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight text-ink sm:text-5xl">
          Everything here ran for real.
        </h1>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-ink-muted">
          On Somnia Shannon testnet — not a simulation, not a fixture. Every transaction below is independently
          checkable on{" "}
          <a href={EXPLORER} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
            Shannon&apos;s own explorer
          </a>
          .
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <StatCard
            value={auditQuery.isLoading ? "…" : String(stats.total)}
            label="Windows resolved on-chain"
            tone="accent"
          />
          <StatCard
            value={auditQuery.isLoading ? "…" : String(stats.executed)}
            label="Trades correctly executed"
            tone="up"
          />
          <StatCard value="14 / 14" label="Contract tests passing" tone="neutral" />
        </div>
      </section>

      {/* Records */}
      <section className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
        <div className="text-center">
          <span className="text-2xs font-medium uppercase tracking-[0.2em] text-accent">On-chain record</span>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Three windows, three outcomes.
          </h2>
          <p className="mt-2 text-sm text-ink-muted">Each one checkable by its own transaction hash.</p>
        </div>

        <div className="mt-14 space-y-3">
          {REAL_TX.map((tx) => (
            <a
              key={tx.hash}
              href={`${EXPLORER}/tx/${tx.hash}`}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col gap-3 rounded-card border border-line/70 bg-surface/70 p-5 shadow-card backdrop-blur-sm transition-colors hover:border-line-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <div className="flex items-start gap-3.5">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${TONE_BADGE[tx.tone]}`}
                >
                  <RecordIcon tone={tx.tone} />
                </span>
                <div>
                  <div className="text-sm font-medium text-ink">{tx.label}</div>
                  <div className="mt-0.5 text-xs leading-relaxed text-ink-muted">{tx.detail}</div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 pl-11 font-mono text-xs text-ink-faint transition-colors group-hover:text-ink-muted sm:pl-0">
                {formatTxHash(tx.hash)}
                <ArrowUpRightIcon />
              </div>
            </a>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between rounded-card border border-line/70 bg-surface/70 px-5 py-4 text-sm shadow-card backdrop-blur-sm">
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
      </section>

      {/* Final section */}
      <section className="mx-auto max-w-6xl px-6 py-28 text-center sm:px-10">
        <h2 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          Checkable, not claimed.
        </h2>
        <p className="mt-3 text-xs uppercase tracking-wide text-ink-faint">
          Blind inputs. On-chain consensus. Real outcomes.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/how-it-works"
            className="rounded-pill border border-line-2 px-5 py-2.5 text-sm font-medium text-ink-muted transition-colors hover:border-ink-faint hover:text-ink"
          >
            How it works →
          </Link>
          <Link
            href="/console"
            className="rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
          >
            Launch console →
          </Link>
        </div>
      </section>

      <footer className="border-t border-line/60 px-6 py-10 sm:px-10">
        <div className="mx-auto max-w-6xl text-sm text-ink-faint">
          Consensa — event consensus infrastructure for DreamDEX Event Contracts.
        </div>
      </footer>
    </div>
  );
}

const TONE_BADGE = {
  up: "bg-up/15 text-up",
  accent: "bg-accent/15 text-accent",
  neutral: "bg-surface2 text-ink-muted",
};

function RecordIcon({ tone }: { tone: "up" | "accent" | "neutral" }) {
  if (tone === "up") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
        <path d="M5.5 8.2L7.2 9.9L10.5 6.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (tone === "accent") {
    return (
      <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
        <rect x="3" y="7" width="10" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
        <path d="M5 7V4.8a3 3 0 0 1 6 0V7" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 5.5V8.3M8 10.5v.1" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function ArrowUpRightIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" className="h-3.5 w-3.5" aria-hidden="true">
      <path d="M5 11L11 5M11 5H6.5M11 5V9.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function StatCard({ value, label, tone }: { value: string; label: string; tone: "up" | "accent" | "neutral" }) {
  const toneClasses = {
    up: "border-up/25 bg-up/[0.06] text-up",
    accent: "border-accent/25 bg-accent/[0.06] text-accent",
    neutral: "border-line/70 bg-surface/70 text-ink",
  }[tone];

  return (
    <div className={`rounded-card border p-5 shadow-card backdrop-blur-sm ${toneClasses}`}>
      <div className="font-mono text-2xl font-medium tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-ink-muted">{label}</div>
    </div>
  );
}
