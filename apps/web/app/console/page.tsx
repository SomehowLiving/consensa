"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { AssetSelector } from "@/components/AssetSelector";
import { AuditLog } from "@/components/AuditLog";
import { ConsensusBadge } from "@/components/ConsensusBadge";
import { CountdownTimer } from "@/components/CountdownTimer";
import { DemoBanner } from "@/components/DemoBanner";
import { NetworkStatus } from "@/components/NetworkStatus";
import { OutcomeHistory } from "@/components/OutcomeHistory";
import { PositionTicket } from "@/components/PositionTicket";
import { SignalCard } from "@/components/SignalCard";
import { WalletConnectButton } from "@/components/WalletConnectButton";
import { ArrowUpRightIcon } from "@/components/icons";

import { DEFAULT_ASSET, isContractConfigured, type AssetSymbol } from "@/lib/config";
import { getDemoAuditLog, getDemoCurrentWindow, isValidDemoScenario, type DemoScenario } from "@/lib/demo/loader";
import { useChainAuditLog } from "@/lib/hooks/useChainAuditLog";
import { useChainWindow } from "@/lib/hooks/useChainWindow";
import { useLatestWindowId } from "@/lib/hooks/useLatestWindowId";
import type { WindowView } from "@/lib/types";

/**
 * The main dashboard — see HACKATHON-STRATEGY.md's "UI / UX" section for the
 * intended screen design this implements, and docs/frontend.md for the
 * architecture behind it.
 *
 * Two data sources, chosen by URL, never mixed silently:
 *   - `?demo=1` (optionally `&scenario=live|consensus|disagreement`): reads
 *     from lib/demo fixtures. No RPC calls happen at all in this mode.
 *   - no `?demo`: live chain reads via `useLatestWindowId` + `useChainWindow`,
 *     polling on a short interval (see docs/somnia.md §3 for why polling,
 *     not Reactivity/Data Streams, is the correct approach here).
 */
function Dashboard() {
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "1";
  const scenarioParam = searchParams.get("scenario");
  const scenario: DemoScenario = isValidDemoScenario(scenarioParam) ? scenarioParam : "live";

  const [asset, setAsset] = useState<AssetSymbol>(DEFAULT_ASSET);

  const latestWindowQuery = useLatestWindowId();
  const liveWindowQuery = useChainWindow(isDemo ? null : latestWindowQuery.data ?? null, asset);
  const liveAuditQuery = useChainAuditLog();

  const demoWindow = useMemo<WindowView | null>(() => (isDemo ? getDemoCurrentWindow(scenario) : null), [isDemo, scenario]);
  const demoAuditLog = useMemo(() => (isDemo ? getDemoAuditLog() : []), [isDemo]);

  const currentWindow: WindowView | null = isDemo ? demoWindow : liveWindowQuery.data ?? null;
  const auditEntries = isDemo ? demoAuditLog : liveAuditQuery.data ?? [];

  const stats = useMemo(() => {
    const executed = auditEntries.filter((e) => e.executed).length;
    const noConsensus = auditEntries.filter((e) => e.outcome === "NoConsensus").length;
    const total = auditEntries.length;
    return { total, executed, noConsensus, agreementRate: total > 0 ? Math.round((executed / total) * 100) : null };
  }, [auditEntries]);

  // Live event scans genuinely take several seconds (see lib/chunkedLogs.ts's
  // header — real, measured RPC latency, not a bug) — a real bug found while
  // verifying this live was showing "no window yet" during that wait, which
  // reads as a factual claim about chain state rather than "still fetching."
  const isLoadingLive = !isDemo && (latestWindowQuery.isLoading || (Boolean(latestWindowQuery.data) && liveWindowQuery.isLoading));

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-[15px] font-semibold tracking-tight text-ink">
              Consensa
            </Link>
            <span className="hidden text-2xs text-ink-faint sm:inline">Console</span>
          </div>
          <div className="flex items-center gap-2">
            <NetworkStatus />
            <AssetSelector value={asset} onChange={setAsset} />
            <WalletConnectButton />
          </div>
        </div>
      </header>

      {isDemo && <DemoBanner scenario={scenario} />}

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <span className="text-2xs font-medium uppercase tracking-wide text-accent">Live consensus</span>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink">
            {currentWindow ? currentWindow.asset : asset}-USD directional consensus
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-ink-muted">
            A deterministic quant formula and two independently-run AI reads commit and reveal on-chain. A trade
            fires only once two of the three genuinely agree.
          </p>
        </div>

        {!isDemo && !isContractConfigured && (
          <div className="mb-8 rounded-card border border-live/20 bg-live/[0.06] p-4 text-sm text-live">
            No <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-2xs">NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS</code>{" "}
            is configured — there&apos;s nothing to read from chain. Deploy{" "}
            <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-2xs">contracts/script/Deploy.s.sol</code>{" "}
            first, or open{" "}
            <Link href="/console?demo=1&scenario=consensus" className="font-medium underline underline-offset-2">
              this dashboard in demo mode
            </Link>
            .
          </div>
        )}

        {currentWindow ? (
          <>
            <section className="mb-6 grid gap-3 sm:grid-cols-4">
              <div className="rounded-card border border-line bg-surface p-4 shadow-card">
                <CountdownTimer targetUnixSeconds={currentWindow.commitDeadline} label="Commit closes" />
              </div>
              <div className="rounded-card border border-line bg-surface p-4 shadow-card">
                <CountdownTimer targetUnixSeconds={currentWindow.revealDeadline} label="Reveal closes" />
              </div>
              <div className="sm:col-span-2">
                <ConsensusBadge
                  outcome={currentWindow.outcome}
                  upVotes={currentWindow.upVotes}
                  downVotes={currentWindow.downVotes}
                  threshold={currentWindow.threshold}
                />
              </div>
            </section>

            <section className="mb-6 grid gap-3 sm:grid-cols-3">
              {currentWindow.signals.map((signal) => (
                <SignalCard key={signal.methodology} signal={signal} />
              ))}
            </section>

            {currentWindow.execution && (
              <section className="mb-10">
                <PositionTicket
                  windowId={currentWindow.windowId}
                  outcome={currentWindow.outcome}
                  execution={currentWindow.execution}
                  settlement={currentWindow.settlement}
                  isDemo={currentWindow.isDemo}
                />
              </section>
            )}
          </>
        ) : isLoadingLive ? (
          <section className="mb-10 space-y-3">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="h-[74px] animate-pulse rounded-card border border-line bg-surface2 sm:col-span-1" />
              <div className="h-[74px] animate-pulse rounded-card border border-line bg-surface2 sm:col-span-1" />
              <div className="h-[74px] animate-pulse rounded-card border border-line bg-surface2 sm:col-span-2" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="h-32 animate-pulse rounded-card border border-line bg-surface2" />
              <div className="h-32 animate-pulse rounded-card border border-line bg-surface2" />
              <div className="h-32 animate-pulse rounded-card border border-line bg-surface2" />
            </div>
            <p className="pt-1 text-center text-xs text-ink-faint">Reading live chain state…</p>
          </section>
        ) : (
          <section className="mb-10 rounded-card border border-dashed border-line-2 px-6 py-14 text-center">
            <p className="text-sm text-ink-muted">
              {isDemo
                ? "Loading demo fixture…"
                : isContractConfigured
                  ? "No window has been committed to yet — waiting for a signal service to open one."
                  : "Nothing to show until a contract is configured (see notice above)."}
            </p>
          </section>
        )}

        <section className="mb-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-card border border-line bg-surface p-5 shadow-card sm:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Consensus history</h2>
              <span className="text-2xs text-ink-faint">last {Math.min(stats.total, 40)} windows</span>
            </div>
            <OutcomeHistory entries={auditEntries} />
          </div>
          <div className="flex flex-col gap-3">
            <StatTile label="Windows resolved" value={String(stats.total)} accent="accent" />
            <StatTile
              label="Agreement rate"
              value={stats.agreementRate === null ? "—" : `${stats.agreementRate}%`}
              accent="up"
            />
          </div>
        </section>

        <section className="mb-6">
          <h2 className="mb-3 text-sm font-semibold text-ink">Audit log</h2>
          {!isDemo && liveAuditQuery.isLoading ? (
            <div className="h-40 animate-pulse rounded-card border border-line bg-surface2" />
          ) : (
            <AuditLog entries={auditEntries} isDemo={isDemo} />
          )}
        </section>

        <section className="overflow-hidden rounded-card border border-accent/20 bg-gradient-to-br from-accent/15 via-surface to-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-ink">See exactly how a decision was made</h2>
              <p className="mt-1 max-w-md text-sm text-ink-muted">
                Every commit, reveal, and trade is a permanent chain event — read the mechanism, or check any window
                yourself on Shannon&apos;s own explorer.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                href="/how-it-works"
                className="inline-flex items-center gap-1.5 rounded-pill bg-accent px-4 py-2 text-sm font-medium text-canvas transition-opacity hover:opacity-90"
              >
                How it works
              </Link>
              <a
                href="https://shannon-explorer.somnia.network/address/0x70E06FCf44dF8fFD22e010Cf6629dc116Df12969"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-pill border border-line-2 px-4 py-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
              >
                View contract
                <ArrowUpRightIcon />
              </a>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function StatTile({ label, value, accent }: { label: string; value: string; accent?: "up" | "accent" }) {
  const toneClasses = {
    up: "border-up/25 bg-up/[0.08] text-up",
    accent: "border-accent/25 bg-accent/[0.08] text-accent",
    none: "border-line bg-surface text-ink",
  }[accent ?? "none"];

  return (
    <div className={`flex-1 rounded-card border p-5 shadow-card ${toneClasses}`}>
      <div className="font-mono text-2xl font-medium tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-ink-muted">{label}</div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<div className="p-10 text-sm text-ink-muted">Loading…</div>}>
      <Dashboard />
    </Suspense>
  );
}
