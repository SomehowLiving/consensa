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
import { PositionTicket } from "@/components/PositionTicket";
import { SignalCard } from "@/components/SignalCard";
import { WalletConnectButton } from "@/components/WalletConnectButton";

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
          <div className="flex items-center gap-2.5">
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

        <section>
          <h2 className="mb-3 text-sm font-semibold text-ink">Audit log</h2>
          {!isDemo && liveAuditQuery.isLoading ? (
            <div className="h-40 animate-pulse rounded-card border border-line bg-surface2" />
          ) : (
            <AuditLog entries={auditEntries} isDemo={isDemo} />
          )}
        </section>
      </main>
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
