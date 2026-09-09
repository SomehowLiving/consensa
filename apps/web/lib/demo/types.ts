import type { AssetSymbol } from "../config";
import type { OutcomeName, SettlementStatus, SignalMethodology, VoteName } from "../types";

/**
 * Demo/fixture data model. This is the shape every JSON file under
 * `lib/demo/fixtures/` must follow. It is documented here as a first-class
 * data model per the task brief — see docs/frontend.md "Data models".
 *
 * Timestamps are stored as *offsets in seconds relative to load time*
 * (`startOffsetSeconds`), not fixed epoch values — the loader (`loader.ts`)
 * resolves them against `Date.now()` when the fixture is read, so a demo
 * recorded today still looks live (or convincingly "just closed") whenever
 * someone opens the dashboard, tomorrow or next month. This is what makes
 * `?demo=1` reliably screenshot/demo-able without redating fixtures by
 * hand before every run.
 */
export interface DemoSignalFixture {
  methodology: SignalMethodology;
  signerAddress: `0x${string}`;
  committed: boolean;
  commitTxHash?: `0x${string}`;
  revealed: boolean;
  vote?: VoteName;
  revealTxHash?: `0x${string}`;
  /** Illustrative only — never present in a live chain read (the contract
   * doesn't store it). See lib/types.ts `SignalCardState`. */
  confidence?: number;
  /** Illustrative only, same caveat. A short, deterministic-sounding
   * rationale string, per HACKATHON-STRATEGY.md's UI/UX section. */
  rationale?: string;
}

export interface DemoExecutionFixture {
  dreamdexOrderId: string; // decimal string, parsed to bigint by the loader
  dreamdexTxHash: `0x${string}`;
}

export interface DemoSettlementFixture {
  status: SettlementStatus;
  payoutNote?: string;
}

export interface DemoWindowFixture {
  windowId: `0x${string}`;
  asset: AssetSymbol;
  /** Which `?scenario=` value selects this fixture as the "current" window
   * on the main dashboard. History-only entries omit this. */
  scenario?: "live" | "consensus" | "disagreement";
  demoLabel: string;
  threshold: number;
  startOffsetSeconds: number;
  commitPeriodSeconds: number;
  revealPeriodSeconds: number;
  outcome: OutcomeName;
  signals: [DemoSignalFixture, DemoSignalFixture, DemoSignalFixture];
  execution: DemoExecutionFixture | null;
  settlement: DemoSettlementFixture | null;
}
