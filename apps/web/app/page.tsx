"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { AssetSelector } from "@/components/AssetSelector";
import { AuditLog } from "@/components/AuditLog";
import { ConsensusBadge } from "@/components/ConsensusBadge";
import { CountdownTimer } from "@/components/CountdownTimer";
import { DemoBanner } from "@/components/DemoBanner";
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
 *
 * Demo mode exists specifically so this dashboard is fully navigable before
 * any contract is deployed, and so a live demo never depends on a genuine
 * disagreement occurring naturally in the room (see phases.md Phase 3).
 */
function Dashboard() {
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "1";
  const scenarioParam = searchParams.get("scenario");
  const scenario: DemoScenario = isValidDemoScenario(scenarioParam) ? scenarioParam : "live";

  const [asset, setAsset] = useState<AssetSymbol>(DEFAULT_ASSET);

  // Live mode: first find which window ConsensusVoting is actually tracking,
  // then read its full state. Both are no-ops (and surface a clear "not
  // configured" state below) until a contract address is set.
  const latestWindowQuery = useLatestWindowId();
  const liveWindowQuery = useChainWindow(isDemo ? null : latestWindowQuery.data ?? null, asset);
  const liveAuditQuery = useChainAuditLog();

  const demoWindow = useMemo<WindowView | null>(() => (isDemo ? getDemoCurrentWindow(scenario) : null), [isDemo, scenario]);
  const demoAuditLog = useMemo(() => (isDemo ? getDemoAuditLog() : []), [isDemo]);

  const currentWindow: WindowView | null = isDemo ? demoWindow : liveWindowQuery.data ?? null;
  const auditEntries = isDemo ? demoAuditLog : liveAuditQuery.data ?? [];

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-ink-800 pb-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-50">Consensa</h1>
          <p className="mt-1 text-sm text-ink-400">
            Three methodologically distinct signals, committed and revealed on-chain, must agree before a trade fires.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <AssetSelector value={asset} onChange={setAsset} />
          <WalletConnectButton />
        </div>
      </header>

      {isDemo && <DemoBanner scenario={scenario} />}

      {!isDemo && !isContractConfigured && (
        <div className="mb-8 rounded-lg border border-amber-800/50 bg-amber-950/30 p-4 text-sm text-amber-300">
          No <code className="rounded bg-black/30 px-1">NEXT_PUBLIC_CONSENSUS_VOTING_ADDRESS</code> is configured yet —
          there&apos;s nothing to read from chain. Deploy <code className="rounded bg-black/30 px-1">contracts/script/Deploy.s.sol</code>{" "}
          first, or open{" "}
          <Link href="/?demo=1&scenario=consensus" className="underline underline-offset-2">
            this dashboard in demo mode
          </Link>{" "}
          to see it fully populated with fixture data.
        </div>
      )}

      {currentWindow ? (
        <>
          <section className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-ink-800 bg-ink-900 p-4">
              <CountdownTimer targetUnixSeconds={currentWindow.commitDeadline} label="Commit closes" />
            </div>
            <div className="rounded-lg border border-ink-800 bg-ink-900 p-4">
              <CountdownTimer targetUnixSeconds={currentWindow.revealDeadline} label="Reveal closes" />
            </div>
            <div className="col-span-2 flex items-center justify-center rounded-lg border border-ink-800 bg-ink-900 p-4">
              <ConsensusBadge
                outcome={currentWindow.outcome}
                upVotes={currentWindow.upVotes}
                downVotes={currentWindow.downVotes}
                threshold={currentWindow.threshold}
              />
            </div>
          </section>

          <section className="mb-8 grid gap-4 sm:grid-cols-3">
            {currentWindow.signals.map((signal) => (
              <SignalCard key={signal.methodology} signal={signal} />
            ))}
          </section>

          <section className="mb-8">
            <PositionTicket
              windowId={currentWindow.windowId}
              outcome={currentWindow.outcome}
              execution={currentWindow.execution}
              settlement={currentWindow.settlement}
              isDemo={currentWindow.isDemo}
            />
          </section>
        </>
      ) : (
        <section className="mb-8 rounded-lg border border-ink-800 bg-ink-900 p-8 text-center text-sm text-ink-400">
          {isDemo
            ? "Loading demo fixture…"
            : isContractConfigured
              ? "No window has been committed to yet — waiting for a signal service to open one."
              : "Nothing to show until a contract is configured (see notice above)."}
        </section>
      )}

      <section>
        <h2 className="mb-3 font-display text-lg font-medium text-ink-100">Audit log</h2>
        <AuditLog entries={auditEntries} isDemo={isDemo} />
      </section>
    </main>
  );
}

export default function Page() {
  // useSearchParams requires a Suspense boundary in the App Router.
  return (
    <Suspense fallback={<main className="p-10 text-ink-400">Loading…</main>}>
      <Dashboard />
    </Suspense>
  );
}
