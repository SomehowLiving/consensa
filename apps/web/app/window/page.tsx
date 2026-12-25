"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ConsensusBadge } from "@/components/ConsensusBadge";
import { PositionTicket } from "@/components/PositionTicket";
import { SignalCard } from "@/components/SignalCard";
import { DownloadIcon } from "@/components/icons";

import { isContractConfigured } from "@/lib/config";
import { getDemoWindowById } from "@/lib/demo/loader";
import { useChainWindow } from "@/lib/hooks/useChainWindow";
import { downloadCsv, windowToCsv } from "@/lib/export/csv";
import { downloadWindowPdf } from "@/lib/export/pdf";
import { formatTxHash } from "@/lib/format";
import type { WindowView } from "@/lib/types";

/**
 * Audit trail detail page — one decision per page: raw signal outputs, vote
 * tally, contract call, settlement result, one-click export. See
 * docs/frontend.md "Data models".
 */
function WindowDetail() {
  const searchParams = useSearchParams();
  const windowId = searchParams.get("id") ?? "";
  const isDemo = searchParams.get("demo") === "1";

  const demoWindow = useMemo(() => (isDemo ? getDemoWindowById(windowId) : null), [isDemo, windowId]);
  const liveWindowQuery = useChainWindow(isDemo ? null : (windowId as `0x${string}`), "BTC");

  const w: WindowView | null = isDemo ? demoWindow : liveWindowQuery.data ?? null;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center gap-4 px-6 py-3.5">
          <Link href={isDemo ? "/console?demo=1" : "/console"} className="text-sm font-medium text-ink-muted hover:text-ink">
            ← Console
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        <span className="text-2xs font-medium uppercase tracking-wide text-accent">Audit trail</span>
        <h1 className="mt-1.5 break-all font-mono text-sm text-ink-muted">{windowId}</h1>

        {!w ? (
          <div className="mt-8 rounded-card border border-dashed border-line-2 px-6 py-14 text-center text-sm text-ink-muted">
            {isDemo
              ? "No demo fixture matches this windowId."
              : !isContractConfigured
                ? "No contract configured — nothing to read."
                : liveWindowQuery.isLoading
                  ? "Reading chain state…"
                  : "This window has no on-chain state yet (no commitment found)."}
          </div>
        ) : (
          <>
            <section className="mt-6">
              <ConsensusBadge outcome={w.outcome} upVotes={w.upVotes} downVotes={w.downVotes} threshold={w.threshold} />
            </section>

            <section className="mt-6 grid gap-3 sm:grid-cols-3">
              {w.signals.map((signal) => (
                <SignalCard key={signal.methodology} signal={signal} />
              ))}
            </section>

            <section className="mt-6">
              <PositionTicket
                windowId={w.windowId}
                outcome={w.outcome}
                execution={w.execution}
                settlement={w.settlement}
                isDemo={w.isDemo}
              />
            </section>

            {w.execution && (
              <section className="mt-6 rounded-card border border-line bg-surface p-4 shadow-card">
                <h2 className="mb-3 text-sm font-semibold text-ink">On-chain record</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 font-mono text-xs">
                  <dt className="text-ink-faint">DreamDEX order id</dt>
                  <dd className="text-ink">{w.execution.dreamdexOrderId.toString()}</dd>
                  <dt className="text-ink-faint">Tx hash</dt>
                  <dd className="text-ink">{formatTxHash(w.execution.dreamdexTxHash)}</dd>
                </dl>
              </section>
            )}

            <section className="mt-6 flex gap-2">
              <button
                type="button"
                onClick={() => downloadCsv(`consensa-${w.windowId.slice(0, 10)}.csv`, windowToCsv(w))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-2 hover:text-ink"
              >
                <DownloadIcon />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => downloadWindowPdf(w)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-line-2 hover:text-ink"
              >
                <DownloadIcon />
                Export compliance report
              </button>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

// The id is in the query string because the site is exported as static files.
export default function WindowDetailPage() {
  return (
    <Suspense fallback={<div className="p-10 text-sm text-ink-muted">Loading…</div>}>
      <WindowDetail />
    </Suspense>
  );
}
