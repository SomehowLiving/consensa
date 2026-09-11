import type { AuditLogEntry, SignalCardState, WindowView } from "../types";
import type { DemoWindowFixture } from "./types";

import currentLive from "./fixtures/current-live.json";
import currentConsensus from "./fixtures/current-consensus.json";
import currentDisagreement from "./fixtures/current-disagreement.json";
import auditLogFixtures from "./fixtures/audit-log.json";

/**
 * Demo mode data source. Activated by `?demo=1` (see app/page.tsx /
 * app/window/[windowId]/page.tsx), this loader stands in for live chain
 * reads entirely — no RPC calls happen in demo mode. See docs/frontend.md
 * "Data models" for the full fixture schema (lib/demo/types.ts) and why
 * timestamps are stored as offsets-from-now rather than fixed epoch values.
 *
 * Every value returned from here carries `isDemo: true` so the UI can (and
 * must) render a persistent "DEMO DATA" marker — fixture data must never be
 * presented as if it were the user's real, live data.
 */

export type DemoScenario = "live" | "consensus" | "disagreement";

const CURRENT_FIXTURES: Record<DemoScenario, DemoWindowFixture> = {
  live: currentLive as DemoWindowFixture,
  consensus: currentConsensus as DemoWindowFixture,
  disagreement: currentDisagreement as DemoWindowFixture,
};

const HISTORY_FIXTURES = auditLogFixtures as DemoWindowFixture[];

const ALL_FIXTURES: DemoWindowFixture[] = [...Object.values(CURRENT_FIXTURES), ...HISTORY_FIXTURES];

function materialize(fixture: DemoWindowFixture, nowMs: number): WindowView {
  const nowSec = Math.floor(nowMs / 1000);
  const firstCommitAt = nowSec + fixture.startOffsetSeconds;
  const commitDeadline = firstCommitAt + fixture.commitPeriodSeconds;
  const revealDeadline = commitDeadline + fixture.revealPeriodSeconds;

  const signals: SignalCardState[] = fixture.signals.map((s) => ({
    methodology: s.methodology,
    signerAddress: s.signerAddress,
    committed: s.committed,
    commitTxHash: s.commitTxHash,
    revealed: s.revealed,
    vote: s.vote,
    revealTxHash: s.revealTxHash,
    confidence: s.confidence,
    rationale: s.rationale,
  }));

  const upVotes = signals.filter((s) => s.revealed && s.vote === "Up").length;
  const downVotes = signals.filter((s) => s.revealed && s.vote === "Down").length;

  return {
    windowId: fixture.windowId,
    asset: fixture.asset,
    threshold: fixture.threshold,
    firstCommitAt,
    commitDeadline,
    revealDeadline,
    outcome: fixture.outcome,
    upVotes,
    downVotes,
    signals,
    execution: fixture.execution
      ? { dreamdexOrderId: BigInt(fixture.execution.dreamdexOrderId), dreamdexTxHash: fixture.execution.dreamdexTxHash }
      : null,
    settlement: fixture.settlement ? { status: fixture.settlement.status, payoutNote: fixture.settlement.payoutNote } : null,
    isDemo: true,
    demoLabel: fixture.demoLabel,
  };
}

export function getDemoCurrentWindow(scenario: DemoScenario, nowMs: number = Date.now()): WindowView {
  const fixture = CURRENT_FIXTURES[scenario] ?? CURRENT_FIXTURES.live;
  return materialize(fixture, nowMs);
}

export function getDemoAuditLog(nowMs: number = Date.now()): AuditLogEntry[] {
  const currentAsEntries = Object.values(CURRENT_FIXTURES).map((f) => materialize(f, nowMs));
  const historyAsEntries = HISTORY_FIXTURES.map((f) => materialize(f, nowMs));
  const all = [...currentAsEntries, ...historyAsEntries];

  return all
    .map(
      (w): AuditLogEntry => ({
        windowId: w.windowId,
        asset: w.asset,
        closedAt: w.revealDeadline,
        outcome: w.outcome,
        noConsensusReason:
          w.outcome === "NoConsensus" ? (w.upVotes + w.downVotes < w.threshold ? "insufficient-votes" : "split-votes") : undefined,
        upVotes: w.upVotes,
        downVotes: w.downVotes,
        executed: w.execution !== null,
        dreamdexTxHash: w.execution?.dreamdexTxHash,
        isDemo: true,
      })
    )
    .sort((a, b) => b.closedAt - a.closedAt);
}

export function getDemoWindowById(windowId: string, nowMs: number = Date.now()): WindowView | null {
  const fixture = ALL_FIXTURES.find((f) => f.windowId.toLowerCase() === windowId.toLowerCase());
  if (!fixture) return null;
  return materialize(fixture, nowMs);
}

export function isValidDemoScenario(value: string | null): value is DemoScenario {
  return value === "live" || value === "consensus" || value === "disagreement";
}
