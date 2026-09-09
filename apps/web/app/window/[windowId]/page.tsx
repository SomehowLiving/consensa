"use client";

import { use, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ConsensusBadge } from "@/components/ConsensusBadge";
import { PositionTicket } from "@/components/PositionTicket";
import { SignalCard } from "@/components/SignalCard";

import { isContractConfigured } from "@/lib/config";
import { getDemoWindowById } from "@/lib/demo/loader";
import { useChainWindow } from "@/lib/hooks/useChainWindow";
import { downloadCsv, windowToCsv } from "@/lib/export/csv";
import { downloadWindowPdf } from "@/lib/export/pdf";
import { formatTxHash } from "@/lib/format";
import type { WindowView } from "@/lib/types";

/**
 * Audit trail detail page — one decision per page, per HACKATHON-STRATEGY.md's
 * "UI / UX" section: raw signal outputs, vote tally, contract call, settlement
 * result, one-click export. See docs/frontend.md "Data models".
 *
 * `?demo=1` reads the matching fixture by windowId instead of chain state —
 * every demo fixture's windowId is stable, so a link from the demo audit log
 * into this page works exactly like the live version would.
 */
export default function WindowDetailPage({ params }: { params: Promise<{ windowId: string }> }) {
  const { windowId } = use(params);
  const searchParams = useSearchParams();
  const isDemo = searchParams.get("demo") === "1";

  const demoWindow = useMemo(() => (isDemo ? getDemoWindowById(windowId) : null), [isDemo, windowId]);
  const liveWindowQuery = useChainWindow(isDemo ? null : (windowId as `0x${string}`), "BTC");

  const w: WindowView | null = isDemo ? demoWindow : liveWindowQuery.data ?? null;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <Link href={isDemo ? "/?demo=1" : "/"} className="text-sm text-teal-400 underline underline-offset-2">
        ← Back to dashboard
      </Link>

      <h1 className="mt-4 font-display text-2xl font-semibold text-ink-50">Audit trail</h1>
      <p className="mt-1 break-all font-mono text-xs text-ink-500">{windowId}</p>

      {!w ? (
        <div className="mt-8 rounded-lg border border-ink-800 bg-ink-900 p-8 text-center text-sm text-ink-400">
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
          <section className="mt-6 flex justify-center">
            <ConsensusBadge outcome={w.outcome} upVotes={w.upVotes} downVotes={w.downVotes} threshold={w.threshold} />
          </section>

          <section className="mt-6 grid gap-4 sm:grid-cols-3">
            {w.signals.map((signal) => (
              <SignalCard key={signal.methodology} signal={signal} />
            ))}
          </section>

          <section className="mt-6">
            <PositionTicket windowId={w.windowId} outcome={w.outcome} execution={w.execution} settlement={w.settlement} isDemo={w.isDemo} />
          </section>

          {w.execution && (
            <section className="mt-6 rounded-lg border border-ink-800 bg-ink-900 p-4 text-sm">
              <h2 className="mb-2 font-display text-base font-medium text-ink-100">On-chain record</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-xs">
                <dt className="text-ink-500">DreamDEX order id</dt>
                <dd className="text-ink-200">{w.execution.dreamdexOrderId.toString()}</dd>
                <dt className="text-ink-500">Tx hash</dt>
                <dd className="text-ink-200">{formatTxHash(w.execution.dreamdexTxHash)}</dd>
              </dl>
            </section>
          )}

          <section className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={() => downloadCsv(`consensa-${w.windowId.slice(0, 10)}.csv`, windowToCsv(w))}
              className="rounded-md border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs font-medium text-ink-200 hover:bg-ink-800"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={() => downloadWindowPdf(w)}
              className="rounded-md border border-ink-700 bg-ink-900 px-3 py-1.5 text-xs font-medium text-ink-200 hover:bg-ink-800"
            >
              Export compliance report
            </button>
          </section>
        </>
      )}
    </main>
  );
}
